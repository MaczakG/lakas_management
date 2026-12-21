#!/usr/bin/env bash
# A sybell VPS előkészítése (4.2): swap, Docker + Compose, certbot, tűzfal, fail2ban, automatikus frissítések,
# a mappák. Root-ként, egyszer (többször is futtatható, nem rontja el a meglévőt).
#   sudo bash setup-vps.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Root-ként futtasd (sudo)."; exit 1; }

APP=/home/ubuntu/lakaskezelo
BACKUPS=/var/backups/lakaskezelo

echo "== swap (2 GB, a szerveren futó .NET-fordításhoz)"
if ! swapon --show | grep -q /swapfile; then
  [ -f /swapfile ] || fallocate -l 2G /swapfile
  chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
sysctl -q vm.swappiness=10 && echo 'vm.swappiness=10' > /etc/sysctl.d/90-lakaskezelo.conf

echo "== csomagok"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q docker.io docker-compose-v2 certbot unattended-upgrades fail2ban ufw curl openssl gzip
systemctl enable --now docker

echo "== a kitételt végző felhasználó: ubuntu (docker csoport)"
id ubuntu >/dev/null 2>&1 || useradd -m -s /bin/bash ubuntu
usermod -aG docker ubuntu
install -d -o ubuntu -g ubuntu -m 755 "$APP" "$APP/certbot-webroot" "$APP/staging" "$APP/design"
install -d -o root -g root -m 700 "$BACKUPS" /etc/lakaskezelo

echo "== tűzfal: 80, 443, 8443, 8444 nyitva; SSH korlátozva"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 8443/tcp >/dev/null
ufw allow 8444/tcp >/dev/null
ufw limit 22/tcp >/dev/null
ufw --force enable >/dev/null
ufw status | sed -n '1,12p'

echo "== fail2ban (sshd)"
cat > /etc/fail2ban/jail.d/sshd.local <<'J'
[sshd]
enabled = true
maxretry = 5
findtime = 10m
bantime = 1h
J
systemctl enable --now fail2ban
systemctl restart fail2ban

echo "== automatikus biztonsági frissítések, szükség esetén újraindítás 03:30-kor"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'A'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
A
cat > /etc/apt/apt.conf.d/52-unattended <<'A'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:30";
A

echo "== Docker-napló korlát (a compose is korlátoz, ez a többi konténerre)"
if [ ! -f /etc/docker/daemon.json ]; then
  echo '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"5"}}' > /etc/docker/daemon.json
  systemctl restart docker
fi

echo "== időzóna (a naplók és a mentések neve miatt)"
timedatectl set-timezone Europe/Budapest || true

echo
echo "Kész. Ellenőrzés: docker --version; docker compose version; free -h; ufw status"
echo "SSH-kulcs beállítása után a jelszavas belépés kikapcsolható: sudo bash harden-ssh.sh"
