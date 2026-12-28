#!/usr/bin/env bash
# Lance une commande sur le serveur. Par clé seulement, et seulement si son empreinte est déjà connue (~/.ssh/known_hosts).
set -euo pipefail
options=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -p "${SSH_PORT:-22}")
if [ -n "${SSH_CLE:-}" ]; then options+=(-o IdentitiesOnly=yes -i "${SSH_CLE/#\~/$HOME}"); fi
exec ssh "${options[@]}" "$SSH_UTILISATEUR@$SSH_HOTE" "$@"
