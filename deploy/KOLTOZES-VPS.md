# A Lakáskezelő költöztetése AWS EC2-ről saját sybell VPS-re

Ez a leírás egy másik chatnek (ügynöknek) és a tulajdonosnak szól; lépésenként követhető. A cím nem
változik: **https://lakaskezelo.alts.hu** (éles) és **https://lakaskezelo.alts.hu:8443** (teszt).
A Lakáskezelő **külön VPS-en** fut, a többi rendszertől (Eszközfelügyelet, management.bographic.com) függetlenül.

## 1. Kiinduló helyzet

| | Most (AWS) | Cél (sybell VPS) |
|---|---|---|
| Gép | EC2 `i-0f4ed5f6f5afb59f0`, **t3.micro** (1 GB RAM + 2 GB swap), 19 GB KMS-titkosított EBS, `eu-central-1`, Elastic IP `63.188.91.152` | sybell **EPIC Titan VPS2** (javasolt): 1 vCPU, 2 GB RAM, 40 GB NVMe, **Ubuntu 24.04 x86_64**, fix IPv4 — IP: `<ÚJ_VPS_IP>` (a rendelés után) |
| Futás | Docker Compose a `/home/ubuntu/lakaskezelo` mappában: `postgres` (18), `api` (.NET 10), `postgres-staging`, `api-staging`, `nginx` (80/443/8443, TLS) | ugyanez, ugyanabban a mappában |
| TLS | Let's Encrypt a gazdagépen (`/etc/letsencrypt`), az nginx-konténer csak olvassa; HTTP-01 a `certbot-webroot/` mappán át | ugyanez |
| Számla-PDF-ek | S3 `lakaskezelo-szamlak-549394392675`, a gép IAM-szerepkörével (`lakaskezelo-ec2-s3`) | S3 marad, **de kulccsal** (lásd 4.3) |
| Mentés | AWS DLM: napi pillanatkép 7 napig + heti 4 hétig; élesítés előtt `pg_dumpall` | **saját mentés** (lásd 4.6) |
| Hozzáférés, kitétel | AWS SSM (Run Command / Session Manager), `.claude/settings.json` ezt engedi | **SSH** (lásd 2. és 4.7) |
| DNS | `lakaskezelo.alts.hu` A → `63.188.91.152`, **TTL 14 400 s**, a sybell névszerverein | A → `<ÚJ_VPS_IP>` |

Mért terhelés (2026-12-04, futó éles gépen): a konténerek nyugalmi memóriája összesen kb. 120 MB, de a gépen
609 MB foglalt és **768 MB swap használatban** — főleg a szerveren futó .NET-fordítás (`docker compose up --build`)
miatt. Lemez: 15 GB foglalt, ebből kb. 7,5 GB Docker-kép és fordítási gyorsítótár (felszabadítható); a valódi adat
kicsi (két adatbázis-kötet ~130 MB, S3-ban 23 számla, 0,9 MB). **Ezért legalább 2 GB RAM kell (VPS2); a VPS1 (1 GB) kevés.**

## 2. Fontos korlátok (olvasd el, mielőtt nekiállsz)

1. **A felhős Claude-munkamenetekből SSH nem megy ki** (csak HTTPS), és a VPS-hez nincs SSM. A VPS-en a
   parancsokat a tulajdonos futtatja (a chat megírja, ő bemásolja), vagy a tulajdonos laptopján futó Claude
   asztali app Remote Control-lal. A régi gépet a chat továbbra is eléri SSM-mel.
2. **A chatfelület kipontozza az `AKIA…` kezdetű szöveget** (AWS-kulcsazonosító). Presigned S3-linknél a
   kulcsazonosítót két darabban add meg (pl. `K="AKIA""X72T…"`), különben 403/InvalidAccessKeyId lesz.
   Hosszú parancsot rövid sorokra bontva adj meg. Titkot (jelszó, kulcs) ne írj ki a chatbe.
3. **A `.env` titkait (DB_PASSWORD, JWT_SIGNING_KEY, STAGING_DB_PASSWORD, STAGING_JWT_SIGNING_KEY,
   PLATFORM_ADMIN_EMAIL) változatlanul kell átvinni.** Új JWT-kulccsal minden belépés érvénytelen lesz; új DB-jelszó
   a visszatöltött adatbázissal nem egyezik.
4. Éles rendszer, valós bérlői és számlaadatokkal: a leállítás, az adatköltözés és a DNS-váltás előtt kérj
   **kifejezett jóváhagyást**, és előtte készíts mentést (deploy/README.md, „Élesítés” 1. pont).
5. A VPS lemeze **nem titkosított** (az AWS-en KMS-titkosított volt). A tulajdonos döntése, hogy ez elfogadható-e;
   a gépen kívüli mentés mindenképp legyen titkosított (lásd 4.6).

## 3. Ellenőrzőlista

- [ ] 4.1 VPS megrendelve (Ubuntu 24.04), IP ismert; DNS TTL → 300 (legalább 4 órával a váltás előtt)
- [ ] 4.2 VPS előkészítése: swap, Docker, tűzfal, fail2ban, automatikus frissítések
- [ ] 4.3 S3-hozzáférés kulccsal (jóváhagyás: IAM-módosítás)
- [ ] 4.4 Kód és konfiguráció a helyére, `.env` átvitele
- [ ] 4.5 Adatköltözés (jóváhagyás után), DNS-váltás, tanúsítvány, indítás
- [ ] 4.6 Mentés beállítása
- [ ] 4.7 Kitétel (élesítés / teszt-kirakás) SSH-val; `deploy/README.md` frissítése
- [ ] 4.8 Ellenőrzés; a régi gép leállítása, majd (külön jóváhagyással) megszüntetése

## 4. Lépések

### 4.1 Megrendelés és DNS-előkészítés

- sybell **EPIC Titan VPS2**, operációs rendszer: `ubuntu-24.04-x86_64`. A rendelőlap hosztnév-mezőjébe teljes
  név kell (pl. `lakaskezelo.alts.hu`), különben „A kiszolgálón lévő szerver érvénytelen” hibát ad.
- sybell DNS: a `lakaskezelo.alts.hu` A rekord **TTL-jét 300-ra** (most 4 óra). Az MX és más rekordokhoz ne nyúlj.

### 4.2 A VPS előkészítése (root)

```sh
# swap (a szerveren futó .NET-fordításhoz)
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Docker Engine + Compose (Ubuntu csomagokból)
apt-get update && apt-get install -y docker.io docker-compose-v2 certbot unattended-upgrades fail2ban ufw
systemctl enable --now docker

# a kitételt végző felhasználó (ma: ubuntu) — ugyanaz a mappa marad
id ubuntu >/dev/null 2>&1 || useradd -m -s /bin/bash ubuntu
usermod -aG docker ubuntu

# tűzfal: 80, 443, 8443 (teszt), SSH korlátozva
ufw default deny incoming && ufw default allow outgoing
ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 8443/tcp && ufw limit 22/tcp && ufw --force enable
```

Figyelem: a Docker a közzétett portokat (80/443/8443) az ufw-t megkerülve nyitja meg — ez itt rendben van, mert
pontosan ezeknek kell nyitva lenniük. A Postgres-portot a compose nem teszi közzé; ez így maradjon.

SSH: amíg nincs kulcs, a root jelszavas belépés marad (fail2ban `sshd` jail védi). Kulcs beállítása után:
`/etc/ssh/sshd_config.d/90-hardening.conf` → `PasswordAuthentication no`, `PermitRootLogin prohibit-password`.

Automatikus biztonsági frissítések éjszakai újraindítással (`/etc/apt/apt.conf.d/52-unattended`:
`Unattended-Upgrade::Automatic-Reboot "true"; Unattended-Upgrade::Automatic-Reboot-Time "03:30";`). A konténerek
`restart: unless-stopped` beállítással maguktól újraindulnak.

### 4.3 S3-hozzáférés a számla-PDF-ekhez

A `S3InvoiceStorage` az AWS SDK alapértelmezett hitelesítési láncát használja (`new AmazonS3Client(region)`);
a VPS-en nincs gépszerepkör. Két lehetőség:

- **A) (javasolt, kódváltozás nélkül)** Külön IAM-felhasználó, csak erre a tárolóra:
  `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` a `arn:aws:s3:::lakaskezelo-szamlak-549394392675/*`-ra és
  `s3:ListBucket` a tárolóra. A kulcsot a `.env`-be (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
  `AWS_REGION=eu-central-1`), és a `docker-compose.yml`-ben az `api` (és ha kell, az `api-staging`)
  `environment` részébe átadni. **IAM-módosítás: a tulajdonos jóváhagyása kell.**
- **B)** Kódváltozás: helyi tárolás a VPS lemezén (új `IInvoiceStorage`-megvalósítás + kötet), és a
  meglévő 23 objektum letöltése. Ez a `staging` ágon fejlesztendő, PR-ral.

A teszten az S3 a mai szabály szerint ki marad (deploy/README.md, „Teszt-környezet”).

### 4.4 Kód, konfiguráció, titkok

1. A `/home/ubuntu/lakaskezelo` mappa szerkezete a deploy/README.md szerint: `docker-compose.yml`, `nginx.conf`,
   `.env` (600), `backend/`, `frontend/`, `staging/{backend,frontend}`, `certbot-webroot/`.
2. A kód a `main` (éles) és a `staging` (teszt) ág adott commitjáról, a codeload-tarballból (README, „Élesítés” 2.).
3. A `.env` átvitele a régi gépről **SSM-mel** (2. korlát, 3. pont): a régi gépen egy presigned S3-feltöltésen át,
   1 órás linkkel, a VPS-en letöltve, majd azonnal törölve az S3-ból. Jogosultság: `chmod 600 .env`.
4. Ha a 4.3 A) változat: a `docker-compose.yml`-ben az `api`-hoz:
   ```yaml
         AWS_ACCESS_KEY_ID: ${AWS_ACCESS_KEY_ID}
         AWS_SECRET_ACCESS_KEY: ${AWS_SECRET_ACCESS_KEY}
         AWS_REGION: eu-central-1
   ```
   Ez a repóban (`deploy/docker-compose.yml`) is legyen így, a `staging` → `main` folyamaton át.

### 4.5 Adatköltözés, DNS-váltás, indítás (jóváhagyás után)

1. **Régi gép (SSM):** `cd /home/ubuntu/lakaskezelo && docker compose stop api api-staging` (az adatbázis még fut),
   majd `docker compose exec -T postgres pg_dumpall -U lakaskezelo > /home/ubuntu/migracio-eles.sql` és
   ugyanez a `postgres-staging`-re (`migracio-teszt.sql`). Utána `docker compose stop` (minden).
2. Átvitel: a két dump `gzip`-pel, privát S3-ba (pl. `lakaskezelo-szamlak-…/migracio/` helyett egy külön, ideiglenes
   tároló), presigned linken le a VPS-re; a VPS-en `sha256sum`-mal összevetve. Utána az S3-ból törölni.
3. **sybell DNS:** `lakaskezelo.alts.hu` A → `<ÚJ_VPS_IP>`. Megvárni, amíg a mérvadó névszerver az új címet adja:
   `dig +short lakaskezelo.alts.hu @ns1.sybell.hu`.
4. **Tanúsítvány a VPS-en** (az nginx-konténer még nem fut, a 80-as port szabad):
   ```sh
   certbot certonly --standalone -n --agree-tos --register-unsafely-without-email -d lakaskezelo.alts.hu
   ```
   Megújítás ezután a webrooton át, az nginx-konténer futása mellett:
   ```sh
   certbot reconfigure --cert-name lakaskezelo.alts.hu --webroot -w /home/ubuntu/lakaskezelo/certbot-webroot \
     --deploy-hook "cd /home/ubuntu/lakaskezelo && docker compose restart nginx"
   ```
   (Ha a `reconfigure` nem érhető el, a `/etc/letsencrypt/renewal/lakaskezelo.alts.hu.conf`-ban
   `authenticator = webroot`, `webroot_path = …/certbot-webroot`, és a deploy-hook a `renewal-hooks/deploy/` alá.)
   Próba: `certbot renew --dry-run`.
5. **Adatbázis betöltése:** `docker compose up -d postgres postgres-staging`, majd
   `gunzip -c migracio-eles.sql.gz | docker compose exec -T postgres psql -U lakaskezelo -d postgres` (és a teszt
   ugyanígy). Ellenőrzés: a fő táblák sorszáma egyezik a régivel (`SELECT count(*) …` a régi és az új gépen).
6. **Indítás:** `docker compose up -d --build` (a fordítás 2 GB RAM + swap mellett pár perc), majd
   `docker compose restart nginx`.

### 4.6 Mentés

A DLM-pillanatképek megszűnnek. Javaslat (systemd timer vagy cron, éjjel):

```sh
cd /home/ubuntu/lakaskezelo
docker compose exec -T postgres pg_dumpall -U lakaskezelo | gzip > /var/backups/lakaskezelo/eles-$(date +%F).sql.gz
tar czf /var/backups/lakaskezelo/konfig-$(date +%F).tgz .env docker-compose.yml nginx.conf
find /var/backups/lakaskezelo -type f -mtime +14 -delete
```

**Gépen kívüli, titkosított példány is kell** (pl. `age`/`gpg`-vel titkosítva egy privát S3-tárolóba, csak
`s3:PutObject` jogú kulccsal, vagy a sybell mentési szolgáltatásába). A cél EU-s legyen; a döntés a tulajdonosé.
Visszaállítás próbája: egy dump betöltése a teszt-adatbázisba, majd vissza a seed-re.

### 4.7 Kitétel SSH-val

A deploy/README.md élesítési és teszt-kirakási menete ugyanaz marad, csak SSM helyett SSH-n fut. A
`.claude/settings.json` ma az `aws ssm send-command`-ot engedi; az új módhoz igazítani kell. Ha GitHub Actions-ből
lesz kitétel: külön `deploy` kulcs (`authorized_keys`, csak a `ubuntu` felhasználóhoz), GitHub-titkok
`VPS_HOST`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` (a host-kulcs ujjlenyomatát a VPS-en ellenőrizve).
A `deploy/README.md` „Éles környezet” részét az új gépre frissíteni (IP, hozzáférés, mentés, titkosítás).

### 4.8 Ellenőrzés és lezárás

- `https://lakaskezelo.alts.hu` → 200, érvényes Let's Encrypt tanúsítvány; `/api/version` a várt verzió.
- `https://lakaskezelo.alts.hu:8443` → a teszt, a borostyán „TESZT KÖRNYEZET” sávval.
- Belépés jelszóval + e-mailes kóddal (a tulajdonos); egy számla-PDF megnyitása (S3 működik); egy új PDF feltöltése.
- 5 hibás jelszó → zárolás (az nginx és a backend IP-korlátozása a valódi kliens-IP-t látja — itt nincs újabb proxy
  az nginx előtt, így ez változatlan).
- `docker compose logs --tail=100 api` hibamentes, a migrációk lefutottak.
- `certbot renew --dry-run` sikeres.
- **Visszaút**, ha baj van: DNS vissza `63.188.91.152`-re, a régi gépen `docker compose up -d`.
- Lezárás: a régi gép leállítva marad néhány napig; utána **külön jóváhagyással** megszüntethető a gép, az Elastic IP,
  a DLM-szabály (`policy-0d566d1f269fa680f`) és — ha a B) változat lett — az IAM-szerepkör és az S3-tároló.

## 5. Költség

Most: t3.micro + nyilvános IPv4 + 20 GB gp3 + pillanatképek ≈ 15–17 USD/hó (jelenleg AWS-kredit fedezi).
Cél: sybell VPS2 2 990 Ft + ÁFA/hó (+ az S3 számlatároló, ha marad: ~0 USD).
