#!/usr/bin/env bash
# Éjszakai mentés a VPS-en (4.6) — a systemd időzítő (lakaskezelo-backup.timer) futtatja, root-ként.
#  - az éles, a teszt és a design adatbázis (pg_dump, gzip) és a konfiguráció (.env, compose, nginx) a /var/backups/lakaskezelo
#    mappába (700), 14 napig;
#  - ha van /etc/lakaskezelo/backup-recipient.pem (egy NYILVÁNOS RSA-kulcs, a privát kulcs NEM a gépen van), az éles
#    mentés és a konfiguráció titkosított példánya is elkészül (offsite/), a feltöltéshez;
#  - ha van /etc/lakaskezelo/backup-upload.sh, azt meghívja a titkosított fájl útvonalával (pl. feltöltés egy EU-s
#    tárolóba). Mi legyen a gépen kívüli cél: a tulajdonos döntése.
set -euo pipefail
APP=/home/ubuntu/lakaskezelo
B=/var/backups/lakaskezelo
D=$(date +%F)
umask 077
install -d -m 700 "$B" "$B/offsite"
cd "$APP"
dc() { docker compose "$@"; }
dc exec -T postgres pg_dump -U lakaskezelo -d lakaskezelo | gzip > "$B/eles-$D.sql.gz"
dc exec -T postgres-staging pg_dump -U lakaskezelo -d lakaskezelo_staging | gzip > "$B/teszt-$D.sql.gz"
dc exec -T postgres-design pg_dump -U lakaskezelo -d lakaskezelo_design | gzip > "$B/design-$D.sql.gz" || true
tar czf "$B/konfig-$D.tgz" .env docker-compose.yml nginx.conf
# A mentés ne legyen üres / csonka.
[ "$(gzip -dc "$B/eles-$D.sql.gz" | grep -c '^COPY public\.')" -gt 10 ] || { echo "Gyanúsan kicsi az éles mentés!" >&2; exit 1; }

if [ -f /etc/lakaskezelo/backup-recipient.pem ]; then
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
  tar cf "$T/plain.tar" -C "$B" "eles-$D.sql.gz" "konfig-$D.tgz"
  openssl rand -out "$T/k" 32
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$T/plain.tar" -out "$T/data.enc" -pass "file:$T/k"
  openssl pkeyutl -encrypt -pubin -inkey /etc/lakaskezelo/backup-recipient.pem \
    -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$T/k" -out "$T/key.enc"
  tar cf "$B/offsite/lakaskezelo-$D.enc.tar" -C "$T" data.enc key.enc
  if [ -x /etc/lakaskezelo/backup-upload.sh ]; then /etc/lakaskezelo/backup-upload.sh "$B/offsite/lakaskezelo-$D.enc.tar"; fi
fi
find "$B" -type f -mtime +14 -delete
echo "Mentés kész: $(ls -1 "$B" | grep -c "$D") fájl, $(du -sh "$B" | cut -f1) összesen."
