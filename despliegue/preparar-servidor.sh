#!/bin/bash
# Prepara un Ubuntu nuevo: Docker, cortafuegos, actualizaciones de seguridad, memoria de intercambio y respaldo diario.
# Se puede ejecutar más de una vez. Uso: bash despliegue/preparar-servidor.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
raiz=$(cd "$(dirname "$0")/.." && pwd)

apt-get update -q
apt-get install -yq ca-certificates curl ufw fail2ban unattended-upgrades cron
if ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker fail2ban cron

if ! swapon --show | grep -q .; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable

printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades

# 08:00 UTC = 2:00 a. m. en El Salvador.
echo "0 8 * * * root /bin/bash $raiz/despliegue/respaldo.sh >> /var/log/colegio-respaldo.log 2>&1" > /etc/cron.d/colegio-respaldo
chmod 644 /etc/cron.d/colegio-respaldo
echo SERVIDOR_LISTO
