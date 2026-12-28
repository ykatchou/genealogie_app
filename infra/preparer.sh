#!/usr/bin/env bash
# Prépare un VPS Debian ou Ubuntu, en root. Lancé par Terraform ; peut être relancé sans dommage. Ne touche jamais aux données.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
. /etc/os-release
case "$ID" in debian | ubuntu) ;; *) echo "Système non prévu : $ID. Il faut Debian ou Ubuntu." >&2; exit 1 ;; esac
apt_() { apt-get -o DPkg::Lock::Timeout=300 -qq "$@"; }

echo '— Docker, depuis son dépôt officiel'
apt_ update
apt_ install -y ca-certificates curl sudo ufw unattended-upgrades >/dev/null
install -m 0755 -d /etc/apt/keyrings
curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" > /etc/apt/sources.list.d/docker.list
apt_ update
apt_ install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null
systemctl enable --now docker

echo '— Mises à jour automatiques, Docker compris ; redémarrage à 4 h 30 si nécessaire'
cat > /etc/apt/apt.conf.d/52genealogie <<'F'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Origins-Pattern { "origin=Docker"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
F

# la connexion en cours s'est faite par clé (BatchMode) : couper les mots de passe n'enferme personne dehors
echo '— SSH par clé seulement'
cat > /etc/ssh/sshd_config.d/00-genealogie.conf <<'F'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
F
sshd -t
systemctl reload ssh

echo '— Pare-feu : SSH, 80 et 443'
ufw allow "${SSH_PORT:-22}/tcp" >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443 >/dev/null
ufw default deny incoming >/dev/null
ufw --force enable >/dev/null

echo '— Dossier du site, et propriétaire des données (sans connexion possible)'
id genealogie >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin genealogie
install -d -m 0755 /srv/genealogie
install -d -m 0700 -o genealogie -g genealogie /srv/genealogie/donnees
echo 'Serveur prêt.'
