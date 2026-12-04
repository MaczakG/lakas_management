#!/usr/bin/env bash
# Az ÚJ (sybell VPS) gépen fut, root-ként (4.4–4.5). Lépések:
#
#   sudo bash import-vps.sh key
#       Egyszer használatos RSA-kulcspárt készít (/root/migracio/vps.key), és kiírja a NYILVÁNOS kulcsot egy sorban.
#       Ezt kell megadni a régi gépen: export-old.sh final <kulcs>. (A nyilvános kulcs nem titok.)
#
#   sudo bash import-vps.sh fetch <NÉV> <SHA256> [RÉGI_IP]
#       Letölti a titkosított csomagot a régi gép 80-as portjáról, ellenőrzi az ellenőrzőösszeget, visszafejti,
#       és ellenőrzi a benne lévő fájlokat (SHA256SUMS). Eredmény: /root/migracio/data/ (700).
#
#   sudo bash import-vps.sh restore
#       A .env-et a helyére teszi (ha még nincs ott), elindítja a két adatbázist, visszatölti az éles és a teszt
#       mentést (csak üres adatbázisba), és összeveti a táblák sorszámát a régi gépével.
#
#   sudo bash import-vps.sh wipe
#       A sikeres indítás és ellenőrzés után törli a /root/migracio mappát (kulcs, visszafejtett mentés).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Root-ként futtasd (sudo)."; exit 1; }
APP=/home/ubuntu/lakaskezelo
M=/root/migracio
OLD_IP_DEFAULT=63.188.91.152
COUNT_SQL="SELECT table_name, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
dc() { (cd "$APP" && sudo -u ubuntu docker compose "$@"); }
counts() { dc exec -T "$1" psql -U lakaskezelo -d "$2" -tA -F '|' -c "$COUNT_SQL"; }
wait_healthy() { # $1: szolgáltatás
  for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$(dc ps -q "$1")" 2>/dev/null)" = healthy ] && return 0
    sleep 2
  done
  echo "A(z) $1 nem lett egészséges."; exit 1
}

case "${1:-}" in
key)
  install -d -m 700 "$M"
  [ -f "$M/vps.key" ] || openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out "$M/vps.key" 2>/dev/null
  chmod 600 "$M/vps.key"
  openssl pkey -in "$M/vps.key" -pubout | base64 -w0; echo
  ;;
fetch)
  NAME="${2:?név}"; SUM="${3:?sha256}"; OLD_IP="${4:-$OLD_IP_DEFAULT}"
  [[ "$NAME" =~ ^[0-9a-f]{48}$ ]] || { echo "Érvénytelen név."; exit 1; }
  install -d -m 700 "$M" "$M/data"
  curl -fsS --max-time 120 -H 'Host: lakaskezelo.alts.hu' "http://$OLD_IP/.well-known/acme-challenge/$NAME.bin" -o "$M/pkg.bin"
  echo "$SUM  $M/pkg.bin" | sha256sum -c -
  tar xf "$M/pkg.bin" -C "$M"
  openssl pkeyutl -decrypt -inkey "$M/vps.key" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$M/key.enc" -out "$M/aes.key"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$M/payload.enc" -out "$M/payload.tgz" -pass "file:$M/aes.key"
  tar xzf "$M/payload.tgz" -C "$M/data"
  (cd "$M/data" && sha256sum -c SHA256SUMS)
  rm -f "$M/aes.key" "$M/key.enc" "$M/payload.enc" "$M/pkg.bin"
  chmod -R go-rwx "$M"
  echo "Rendben. Következő: a régi gépen export-old.sh cleanup, itt import-vps.sh restore."
  ;;
restore)
  D="$M/data"
  [ -f "$D/eles.sql" ] || { echo "Nincs letöltött mentés ($D)."; exit 1; }
  [ -f "$APP/docker-compose.yml" ] || { echo "Előbb a kódot tedd a helyére: deploy.sh prod <commit> --no-start"; exit 1; }
  if [ -f "$APP/.env" ]; then
    cmp -s "$D/.env" "$APP/.env" || { echo "A $APP/.env eltér a régi gépétől — nézd át kézzel."; exit 1; }
  else
    install -o ubuntu -g ubuntu -m 600 "$D/.env" "$APP/.env"
  fi
  # Ha a régi gépen a compose S3-kulcs nélküli volt, itt a .env-be kell az S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY
  # (ld. README 4.3) — ezt a lépés csak jelzi.
  grep -q '^S3_ACCESS_KEY_ID=.' "$APP/.env" || echo "FIGYELEM: a .env-ben nincs S3_ACCESS_KEY_ID — a számla-PDF-ek S3-elérése nem fog működni (README 4.3)."
  dc up -d postgres postgres-staging
  wait_healthy postgres; wait_healthy postgres-staging
  for pair in "postgres lakaskezelo eles" "postgres-staging lakaskezelo_staging teszt"; do
    set -- $pair
    n=$(dc exec -T "$1" psql -U lakaskezelo -d "$2" -tA -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")
    [ "$n" = 0 ] || { echo "A(z) $2 adatbázis nem üres ($n tábla) — nem töltöm felül."; exit 1; }
    echo "== $2 visszatöltése"
    dc exec -T "$1" psql -U lakaskezelo -d "$2" -v ON_ERROR_STOP=1 -q < "$D/$3.sql" >/dev/null
    counts "$1" "$2" > "$M/counts-$3-uj.txt"
    if diff -u "$D/counts-$3.txt" "$M/counts-$3-uj.txt"; then echo "   sorszámok egyeznek ($(wc -l < "$M/counts-$3-uj.txt") tábla)"
    else echo "   ELTÉRÉS a sorszámokban — ne indítsd el, nézd át!"; exit 1; fi
  done
  echo "Kész. Következő: tanúsítvány (cert.sh), majd: cd $APP && sudo -u ubuntu docker compose up -d --build && sudo -u ubuntu docker compose restart nginx"
  ;;
wipe)
  rm -rf "$M"; echo "A $M törölve."
  ;;
*) echo "Használat: $0 key | fetch <név> <sha256> [régi_ip] | restore | wipe"; exit 2;;
esac
