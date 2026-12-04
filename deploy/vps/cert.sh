#!/usr/bin/env bash
# Let's Encrypt tanúsítvány az új gépen (4.5, 4. lépés), root-ként, a DNS-váltás UTÁN:
#   sudo bash cert.sh
# Az első kérés „standalone” módban megy (az nginx-konténer ekkor még nem fut, a 80-as port szabad); utána a
# megújítás a webrooton át történik, az nginx futása mellett, és a megújítás után az nginx újraindul.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Root-ként futtasd (sudo)."; exit 1; }
DOMAIN=lakaskezelo.alts.hu
APP=/home/ubuntu/lakaskezelo
MYIP=$(curl -fsS4 https://api.ipify.org || true)
DNSIP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')
echo "Ennek a gépnek az IP-je: ${MYIP:-?}  —  a $DOMAIN jelenleg: ${DNSIP:-?}"
[ -n "$MYIP" ] && [ "$MYIP" = "$DNSIP" ] || { echo "A DNS még nem erre a gépre mutat — várj, és próbáld újra."; exit 1; }
if (cd "$APP" && docker compose ps -q nginx 2>/dev/null | grep -q .); then
  echo "Fut az nginx-konténer: előbb állítsd le (docker compose stop nginx), vagy ha már van tanúsítvány, ez a lépés nem kell."; exit 1
fi
[ -d "/etc/letsencrypt/live/$DOMAIN" ] || certbot certonly --standalone -n --agree-tos --register-unsafely-without-email -d "$DOMAIN"
# Megújítás: webroot + nginx-újraindítás
CONF="/etc/letsencrypt/renewal/$DOMAIN.conf"
sed -i 's/^authenticator = .*/authenticator = webroot/' "$CONF"
grep -q '^webroot_path' "$CONF" || sed -i "/^\[renewalparams\]/a webroot_path = $APP/certbot-webroot," "$CONF"
grep -q "^\[\[webroot_map\]\]" "$CONF" || printf '[[webroot_map]]\n%s = %s/certbot-webroot\n' "$DOMAIN" "$APP" >> "$CONF"
install -d /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/restart-nginx.sh <<H
#!/bin/sh
cd $APP && docker compose restart nginx
H
chmod +x /etc/letsencrypt/renewal-hooks/deploy/restart-nginx.sh
echo "Kész. A megújítás próbája az nginx elindítása UTÁN: sudo certbot renew --dry-run"
