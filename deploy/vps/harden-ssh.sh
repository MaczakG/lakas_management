#!/usr/bin/env bash
# SSH-szigorítás (4.2) — CSAK azután futtasd, hogy a kulcsos belépés már működik (különben kizárod magad):
# jelszavas belépés tiltva, root csak kulccsal.
#   sudo bash harden-ssh.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Root-ként futtasd (sudo)."; exit 1; }
if ! ls /root/.ssh/authorized_keys /home/ubuntu/.ssh/authorized_keys 2>/dev/null | xargs -r grep -qs '^ssh-\|^ecdsa-'; then
  echo "Nincs beállított SSH-kulcs (authorized_keys). Előbb a kulcsot állítsd be, és próbáld ki a belépést."; exit 1
fi
cat > /etc/ssh/sshd_config.d/90-hardening.conf <<'C'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
C
sshd -t && systemctl reload ssh
echo "Kész. Egy MÁSIK terminálból próbáld ki a kulcsos belépést, mielőtt ezt a munkamenetet bezárod."
