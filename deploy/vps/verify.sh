#!/usr/bin/env bash
# Ellenőrzés a költözés után (4.8) és bármikor később; a VPS-en, root-ként (a mentések mappája 700):  sudo bash verify.sh
set -uo pipefail
APP=/home/ubuntu/lakaskezelo
DOMAIN=lakaskezelo.alts.hu
cd "$APP"
ok() { echo "  OK    $*"; }; bad() { echo "  HIBA  $*"; FAIL=1; }
FAIL=0
echo "== konténerek"; docker compose ps --format 'table {{.Service}}\t{{.State}}\t{{.Status}}'
for port in 443 8443 8444; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "https://$DOMAIN:$port/")
  [ "$code" = 200 ] && ok "https://$DOMAIN:$port → 200" || bad "https://$DOMAIN:$port → $code"
  v=$(curl -fsS --max-time 10 "https://$DOMAIN:$port/api/version" 2>/dev/null) && ok "verzió ($port): $v" || bad "/api/version ($port) nem elérhető"
done
end=$(echo | openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$end" ]; then
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  [ "$days" -gt 14 ] && ok "tanúsítvány: még $days nap ($end)" || bad "tanúsítvány: csak $days nap van hátra"
else bad "a tanúsítvány nem olvasható"; fi
errs=$(docker compose logs --since 30m api 2>&1 | grep -E " fail:|crit:|Unhandled exception" | grep -cv "Executed DbCommand")
[ "$errs" = 0 ] && ok "api napló (30 perc): nincs hiba" || bad "api napló (30 perc): $errs hibasor — docker compose logs --tail=100 api"
last=$(ls -1t /var/backups/lakaskezelo/eles-*.sql.gz 2>/dev/null | head -1)
[ -n "$last" ] && [ "$(find "$last" -mmin -1500 | wc -l)" = 1 ] && ok "legutóbbi mentés: $(basename "$last")" || bad "nincs 25 órán belüli mentés (/var/backups/lakaskezelo)"
echo "== erőforrások"; free -h | sed -n '1,3p'; df -h / | tail -1
[ "$FAIL" = 0 ] && echo "Minden rendben." || { echo "Van javítandó (fent)."; exit 1; }
