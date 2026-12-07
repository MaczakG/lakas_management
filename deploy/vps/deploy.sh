#!/usr/bin/env bash
# Kitétel a VPS-en (4.7) — a deploy/README.md „Élesítés” és „Teszt-környezet” menete, SSM helyett SSH-n.
# Az ubuntu felhasználóként (docker csoport) fut, a /home/ubuntu/lakaskezelo mappában:
#
#   bash deploy.sh prod <commit> [--no-start]   éles: a main ág commitja; előtte adatbázis- és mappamentés
#   bash deploy.sh staging <commit> [--no-start] teszt: a staging ág commitja (csak a staging/ alá)
#
# --no-start: csak a fájlokat teszi a helyére (a költözéskor, az adatok visszatöltése előtt).
# Privát repónál a letöltéshez: GITHUB_TOKEN=<csak olvasási token> bash deploy.sh …
set -euo pipefail
ENVNAME="${1:?prod | staging}"; COMMIT="${2:?commit}"; NOSTART="${3:-}"
[[ "$COMMIT" =~ ^[0-9a-f]{7,40}$ ]] || { echo "Érvénytelen commit."; exit 1; }
APP=/home/ubuntu/lakaskezelo
REPO=MaczakG/lakas_management
DOMAIN=lakaskezelo.alts.hu
cd "$APP"
log() { echo "[$(date +%H:%M:%S)] $*"; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
log "kód letöltése: $COMMIT"
AUTH=(); [ -n "${GITHUB_TOKEN:-}" ] && AUTH=(-H "Authorization: Bearer $GITHUB_TOKEN")
curl -fsSL "${AUTH[@]}" "https://codeload.github.com/$REPO/tar.gz/$COMMIT" -o "$TMP/src.tgz"
tar xzf "$TMP/src.tgz" -C "$TMP"
SRC=$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -1)
[ -d "$SRC/backend" ] && [ -d "$SRC/frontend" ] || { echo "A letöltött csomagban nincs backend/frontend."; exit 1; }

version() { # $1: port
  curl -fsS --max-time 10 --resolve "$DOMAIN:$1:127.0.0.1" "https://$DOMAIN:$1/api/version" || echo "nem elérhető"
}

case "$ENVNAME" in
prod)
  if [ -z "$NOSTART" ] && docker compose ps -q postgres | grep -q .; then
    TS=$(date +%Y%m%d-%H%M%S)
    log "mentés: /home/ubuntu/db-backup-$TS.sql.gz és lakaskezelo-backup-$TS.tgz"
    docker compose exec -T postgres pg_dumpall -U lakaskezelo | gzip > "/home/ubuntu/db-backup-$TS.sql.gz"
    tar czf "/home/ubuntu/lakaskezelo-backup-$TS.tgz" -C /home/ubuntu --exclude=lakaskezelo/staging lakaskezelo
    chmod 600 "/home/ubuntu/db-backup-$TS.sql.gz" "/home/ubuntu/lakaskezelo-backup-$TS.tgz"
  fi
  log "nginx.conf ellenőrzése"
  if [ -d /etc/letsencrypt/live/$DOMAIN ]; then
    # Az „api” név csak a compose-hálózaton belül létezik: a próbához ideiglenesen a 127.0.0.1-re mutat.
    docker run --rm --add-host api:127.0.0.1 -v "$SRC/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
      -v /etc/letsencrypt:/etc/letsencrypt:ro nginx:stable-alpine nginx -t -q
  else
    log "   (még nincs tanúsítvány — az nginx -t a cert.sh után fut le)"
  fi
  log "fájlok cseréje"
  rm -rf backend frontend
  cp -a "$SRC/backend" "$SRC/frontend" .
  cp "$SRC/deploy/nginx.conf" nginx.conf
  cp "$SRC/deploy/docker-compose.yml" docker-compose.yml
  install -d certbot-webroot staging
  [ -f .env ] && docker compose config -q
  if [ -n "$NOSTART" ]; then log "kész (--no-start: nem indítottam el)"; exit 0; fi
  log "indítás (fordítás, pár perc)"
  docker compose pull -q nginx postgres
  docker compose up -d --build
  docker compose restart nginx
  sleep 8
  log "éles: $(version 443)"
  docker compose logs --since 3m api 2>&1 | grep -E "fail|error|Applying migration" | grep -v "Executed DbCommand" | tail -10 || true
  ;;
staging)
  log "fájlok cseréje: staging/"
  install -d staging
  rm -rf staging/backend staging/frontend
  cp -a "$SRC/backend" "$SRC/frontend" staging/
  [ -f .env ] && docker compose config -q
  if [ -n "$NOSTART" ]; then log "kész (--no-start: nem indítottam el)"; exit 0; fi
  log "indítás (fordítás, pár perc)"
  docker compose up -d --build api-staging
  docker compose restart nginx
  sleep 8
  log "teszt: $(version 8443)"
  ;;
*) echo "Használat: $0 prod|staging <commit> [--no-start]"; exit 2;;
esac
log "takarítás: régi Docker-képek és fordítási gyorsítótár"
docker image prune -f >/dev/null; docker builder prune -f --filter until=168h >/dev/null
log "kész"
