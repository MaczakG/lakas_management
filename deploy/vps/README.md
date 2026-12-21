# Költözés AWS EC2-ről saját sybell VPS-re — futtatható menet

A terv: `LAKASKEZELO-KOLTOZES-VPS.md` (a tulajdonos leírása). Ez a mappa a hozzá tartozó, kipróbált szkripteket
adja; a cím nem változik (**https://lakaskezelo.alts.hu**, teszt: **:8443**, design: **:8444**). A teljes menetet (export → titkosított
átvitel a 80-as porton → visszatöltés → sorszám-összevetés → mentés → mentés-visszaállítási próba → kitétel
`--no-start`-tal) Dockerrel, a valódi compose-zal és postgres:18-cal végigpróbáltuk.

| Fájl | Hol fut | Mit csinál |
|---|---|---|
| `setup-vps.sh` | VPS, root | swap 2 GB, Docker + Compose, certbot, ufw (80/443/8443/8444, SSH korlátozva), fail2ban, automatikus frissítés (03:30), mappák |
| `harden-ssh.sh` | VPS, root | jelszavas SSH tiltása — csak ha a kulcsos belépés már működik |
| `export-old.sh` | **régi gép**, SSM | `probe`: sorszámok (csak olvas) · `final <kulcs>`: leállítás, mentés, titkosítás, kiszolgálás a 80-as porton · `cleanup` |
| `import-vps.sh` | VPS, root | `key` · `fetch <név> <sha256>` · `restore` (csak üres adatbázisba, sorszám-összevetéssel) · `wipe` |
| `cert.sh` | VPS, root | Let's Encrypt (standalone), utána megújítás webrooton + nginx-újraindítás |
| `deploy.sh` | VPS, ubuntu | kitétel: `prod <commit>` (mentéssel) / `staging <commit>` / `design <commit>`; `--no-start` csak a fájlokat teszi a helyére |
| `backup.sh` + `systemd/` | VPS, root, időzítő | éjszakai mentés 14 napig; titkosított gépen kívüli példány, ha van címzett-kulcs |
| `restore-test.sh` | VPS, root | a legutóbbi mentés betöltése ideiglenes adatbázisba, majd törlése |
| `verify.sh` | VPS, root | a 4.8 ellenőrzései (HTTPS, verzió, tanúsítvány, napló, mentés) |
| `rowcounts.sql` | bármelyik | minden tábla pontos sorszáma (a szkriptekbe be is van ágyazva) |
| `iam-s3-policy.json` | AWS-konzol | a csak erre a tárolóra szóló IAM-felhasználó szabálya (4.3 A) |

**Jóváhagyás kell** (a tulajdonostól, kifejezetten): az IAM-felhasználó létrehozása (4.3), az `export-old.sh final`
(ettől áll le az éles rendszer), a DNS-váltás, a régi gép leállítása/megszüntetése.

## 0. Előfeltétel a kódban (a költözés előtt élesíteni kell)

A VPS-en nincs gépszerepkör, ezért az S3-tárolót kulccsal kell elérni. Ehhez a kódban és a compose-ban van egy új,
**üresen semmit nem változtató** lehetőség (`S3__AccessKeyId`, `S3__SecretAccessKey` ← `.env`: `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY`). Ennek a változásnak a `main`-en kell lennie, mielőtt a VPS-re a `main` commitja kerül
(különben a VPS-en nem működik a számla-PDF). Menete a szokásos: PR → `staging` → teszt → `main` → élesítés.

## 1. Megrendelés, DNS-előkészítés (4.1) — tulajdonos

- sybell EPIC Titan **VPS2**, `ubuntu-24.04-x86_64`, a hosztnév-mezőbe teljes név (`lakaskezelo.alts.hu`).
- sybell DNS: a `lakaskezelo.alts.hu` A rekord **TTL → 300**, legalább 4 órával a váltás előtt.

## 2. A VPS előkészítése (4.2)

```sh
# a VPS-en, root-ként; a repó deploy/vps mappájából (pl. a codeload-tarballból)
sudo bash setup-vps.sh
# SSH-kulcs beállítása (~/.ssh/authorized_keys), kipróbálása egy másik ablakban, majd:
sudo bash harden-ssh.sh
```

## 3. S3-kulcs (4.3 A) — jóváhagyással

AWS-konzol → IAM → új felhasználó (pl. `lakaskezelo-vps-s3`), csak programozott hozzáférés, inline szabály:
`iam-s3-policy.json`. A kulcspárt a tulajdonos közvetlenül a VPS `.env`-jébe írja (a chatbe nem kerül):

```sh
sudo -u ubuntu tee -a /home/ubuntu/lakaskezelo/.env >/dev/null <<'E'
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
E
```

(A `.env` a régi gépről jön, 5. lépés; ezt a két sort utána kell hozzáadni.)

## 4. Kód a helyére (4.4)

```sh
# ubuntu felhasználóként, a VPS-en
cd /home/ubuntu/lakaskezelo
bash deploy.sh prod <main-commit> --no-start
bash deploy.sh staging <staging-commit> --no-start
bash deploy.sh design <design-commit> --no-start
```

A design-környezet adatbázisa nem költözik: az első `bash deploy.sh design <commit>` (indítással, a 6. lépés után)
a teszt adatbázisának másolatával tölti fel. A `.env`-ben legyen `DESIGN_DB_PASSWORD` és `DESIGN_JWT_SIGNING_KEY`
(a régi gépről jön; ha hiányzik: `openssl rand -hex 24` / `openssl rand -hex 48`).

## 5. Adatköltözés, DNS, indítás (4.5) — jóváhagyás után

1. **VPS:** `sudo bash import-vps.sh key` → kiírja a nyilvános kulcsot (egy sor, nem titok).
2. **Régi gép (SSM, a chat futtatja):** `bash export-old.sh probe` (csak olvas), majd jóváhagyás után
   `bash export-old.sh final <kulcs>`. Ettől **áll az éles rendszer**. A kimenet utolsó sora a VPS-parancs.
   A mentés a VPS kulcsára titkosítva, véletlen névvel kerül ki a 80-as portra (ideiglenes nginx; az API és a
   compose nginx-e ekkor már áll — az nginx az álló „api” miatt újraindításkor el sem indulna, ezért külön kiszolgáló).
   Helyi tartalékmásolat: `/home/ubuntu/migracio/` (600).
3. **VPS:** `sudo bash import-vps.sh fetch <név> <sha256>` → letöltés, ellenőrzőösszeg, visszafejtés, belső ellenőrzés.
4. **Régi gép:** `bash export-old.sh cleanup` (törli a fájlt és az ideiglenes kiszolgálót; minden áll).
5. **VPS:** `sudo bash import-vps.sh restore` → `.env` a helyére (600), a két adatbázis visszatöltése, a táblák
   sorszáma összevetve a régi gépével (eltérésnél megáll). Utána a 3. pont S3-sorai a `.env`-be.
6. **sybell DNS:** A → az új IP. Várni, amíg `dig +short lakaskezelo.alts.hu @ns1.sybell.hu` az új címet adja.
7. **VPS:** `sudo bash cert.sh` (ellenőrzi, hogy a DNS már ide mutat).
8. **VPS:** `cd /home/ubuntu/lakaskezelo && docker compose up -d --build && docker compose restart nginx`
   (fordítás: pár perc), majd `sudo certbot renew --dry-run` és `sudo bash verify.sh`.
9. `sudo bash import-vps.sh wipe` (a visszafejtett mentés és a kulcs törlése), ha minden rendben.

**Visszaút:** DNS vissza `63.188.91.152`-re, a régi gépen `cd /home/ubuntu/lakaskezelo && docker compose up -d`.

## 6. Mentés (4.6)

```sh
sudo install -m 700 backup.sh /usr/local/sbin/lakaskezelo-backup.sh
sudo install -m 644 systemd/lakaskezelo-backup.service systemd/lakaskezelo-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now lakaskezelo-backup.timer
sudo /usr/local/sbin/lakaskezelo-backup.sh && sudo bash restore-test.sh
```

Gépen kívüli, titkosított példány: a tulajdonos a saját gépén kulcspárt készít
(`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out lakaskezelo-mentes.key` — ez a privát kulcs,
**a VPS-re nem kerül**), a nyilvános felét (`openssl pkey -in lakaskezelo-mentes.key -pubout`) a VPS
`/etc/lakaskezelo/backup-recipient.pem` fájljába teszi. Ettől a mentés az `offsite/` mappába titkosítva is elkészül;
a feltöltést egy `/etc/lakaskezelo/backup-upload.sh` végzi (a cél — pl. EU-s tároló — a tulajdonos döntése).
Visszafejtés: `tar xf …enc.tar` → `openssl pkeyutl -decrypt -inkey lakaskezelo-mentes.key -pkeyopt rsa_padding_mode:oaep
-pkeyopt rsa_oaep_md:sha256 -in key.enc -out k` → `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in data.enc
-out mentes.tar -pass file:k`.

## 7. Kitétel ezután (4.7)

SSH-val, a VPS-en: `bash deploy.sh staging <commit>` (teszt), `bash deploy.sh design <commit>` (design),
`bash deploy.sh prod <commit>` (éles, mentéssel).
A felhős Claude-munkamenetből SSH nem megy ki: a parancsot a tulajdonos futtatja, vagy a laptopon futó Claude
(Remote Control). A `deploy/README.md` „Éles környezet” részét a költözés után az új gépre kell átírni.

## 8. Lezárás (4.8)

`sudo bash verify.sh` hibátlan; egy számla-PDF megnyitása (S3) és egy új PDF feltöltése; belépés e-mailes kóddal.
A régi gép néhány napig leállítva marad; megszüntetése (gép, Elastic IP, DLM `policy-0d566d1f269fa680f`) külön
jóváhagyással.
