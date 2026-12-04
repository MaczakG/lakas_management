#!/usr/bin/env bash
# A RÉGI (AWS EC2) gépen fut, SSM-mel (4.5, 1–2. lépés). Három mód:
#
#   bash export-old.sh probe
#       Csak olvas: a táblák sorszáma, az adatbázisok és a .env mérete. Semmit nem állít le.
#
#   bash export-old.sh final <VPS_PUBKEY_B64>          (CSAK a tulajdonos kifejezett jóváhagyása után!)
#       Leállítja az api és api-staging konténert (a felület ezután nem működik), mindkét adatbázisról
#       pg_dump-ot készít, mellé teszi a .env-et, a docker-compose.yml-t, az nginx.conf-ot és a sorszámokat.
#       Az egészet a VPS nyilvános RSA-kulcsára titkosítja (AES-256 + RSA-OAEP), és a certbot-webroot alá teszi
#       véletlen névvel, hogy a VPS a 80-as porton letölthesse (import-vps.sh fetch). Ezután minden konténert leállít,
#       és egy ideiglenes nginx csak ezt a fájlt szolgálja ki a 80-as porton. A helyi másolat: /home/ubuntu/migracio/.
#
#   bash export-old.sh cleanup
#       A letöltés után: törli a titkosított fájlt és az ideiglenes kiszolgálót (a régi gép ezután teljesen áll;
#       visszaút: docker compose up -d).
set -euo pipefail
APP=/home/ubuntu/lakaskezelo
OUT=/home/ubuntu/migracio
DROP="$APP/certbot-webroot/.well-known/acme-challenge"
cd "$APP"
dc() { docker compose "$@"; }
# Minden tábla pontos sorszáma (ugyanaz, mint a rowcounts.sql — itt beágyazva, mert SSM-mel egyetlen fájl fut).
COUNT_SQL="SELECT table_name, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
counts() { # $1: szolgáltatás, $2: adatbázis
  dc exec -T "$1" psql -U lakaskezelo -d "$2" -tA -F '|' -c "$COUNT_SQL"
}

case "${1:-}" in
probe)
  echo "== éles (lakaskezelo)"; counts postgres lakaskezelo
  echo "== teszt (lakaskezelo_staging)"; counts postgres-staging lakaskezelo_staging
  echo "== méretek"; du -sh "$APP/.env" 2>/dev/null | sed 's|\t.*| .env|'; docker system df | sed -n '1,5p'
  ;;
final)
  PUB_B64="${2:?Add meg a VPS nyilvános kulcsát (import-vps.sh key kimenete).}"
  install -d -m 700 "$OUT"
  echo "== api és api-staging leállítása"
  dc stop api api-staging
  echo "== mentések"
  TS=$(date +%Y%m%d-%H%M%S)
  WORK=$(mktemp -d); chmod 700 "$WORK"
  dc exec -T postgres pg_dump -U lakaskezelo -d lakaskezelo > "$WORK/eles.sql"
  dc exec -T postgres-staging pg_dump -U lakaskezelo -d lakaskezelo_staging > "$WORK/teszt.sql"
  dc exec -T postgres pg_dumpall -U lakaskezelo > "$OUT/eles-dumpall-$TS.sql"   # tartalék, csak itt marad
  counts postgres lakaskezelo > "$WORK/counts-eles.txt"
  counts postgres-staging lakaskezelo_staging > "$WORK/counts-teszt.txt"
  cp .env docker-compose.yml nginx.conf "$WORK/"
  ( cd "$WORK" && sha256sum eles.sql teszt.sql .env docker-compose.yml nginx.conf counts-eles.txt counts-teszt.txt > SHA256SUMS )
  tar czf "$OUT/migracio-$TS.tgz" -C "$WORK" .
  chmod 600 "$OUT"/*
  echo "== titkosítás a VPS kulcsára"
  echo "$PUB_B64" | base64 -d > "$WORK/vps.pub"
  openssl rand -out "$WORK/aes.key" 32
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$OUT/migracio-$TS.tgz" -out "$WORK/payload.enc" -pass "file:$WORK/aes.key"
  openssl pkeyutl -encrypt -pubin -inkey "$WORK/vps.pub" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 \
    -in "$WORK/aes.key" -out "$WORK/key.enc"
  NAME=$(openssl rand -hex 24)
  tar cf "$WORK/$NAME.bin" -C "$WORK" payload.enc key.enc
  install -d "$DROP"
  install -m 644 "$WORK/$NAME.bin" "$DROP/$NAME.bin"
  SUM=$(sha256sum "$DROP/$NAME.bin" | cut -d' ' -f1)
  rm -rf "$WORK"
  echo "== minden konténer leállítása; a letöltéshez egy ideiglenes nginx csak ezt a mappát szolgálja ki a 80-as porton"
  # (A compose nginx-e az álló api miatt újraindításkor nem indulna el — ezért külön, egyszerű kiszolgáló.)
  dc stop
  docker rm -f lakaskezelo-migracio-web >/dev/null 2>&1 || true
  docker run -d --name lakaskezelo-migracio-web -p 80:80 \
    -v "$DROP:/usr/share/nginx/html/.well-known/acme-challenge:ro" nginx:stable-alpine >/dev/null
  echo
  echo "VPS-en futtatandó:  bash import-vps.sh fetch $NAME $SUM"
  echo "Sorszámok: $OUT/migracio-$TS.tgz (titkosítatlan, 600, csak itt marad)"
  ;;
cleanup)
  rm -f "$DROP"/*.bin
  docker rm -f lakaskezelo-migracio-web >/dev/null 2>&1 || true
  dc stop
  echo "A régi gép leállítva (konténerek). Visszaút: cd $APP && docker compose up -d"
  ;;
*) echo "Használat: $0 probe | final <VPS_PUBKEY_B64> | cleanup"; exit 2;;
esac
