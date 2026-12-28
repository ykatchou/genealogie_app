#!/usr/bin/env bash
# deployer.sh version [latest|<commit>] : met une version en ligne, et remet la précédente si elle ne démarre pas
# deployer.sh donnees <famille> : premier envoi des données, réglages compris ; refuse d'écraser
# deployer.sh backup [famille] : rapporte ici les données et la configuration en ligne, contrôlées
# deployer.sh appliquer <fichier> [famille] : sauvegarde, essaie un lot de modifications sur une copie, puis l'applique en ligne après accord
# deployer.sh journaux : suit les journaux des conteneurs
set -euo pipefail
ici=$(cd "$(dirname "$0")" && pwd); racine=$(dirname "$ici")
# sans état, « output -raw » rend un avertissement et un succès : l'état entier est lu d'abord
sorties=$(terraform -chdir="$ici" output -json 2>/dev/null) || sorties='{}'
[[ $sorties == *'"ssh_hote"'* ]] || { echo 'Serveur pas encore préparé : « just infra » d’abord.' >&2; exit 1; }
sortie() { terraform -chdir="$ici" output -raw "$1"; }
SSH_HOTE=$(sortie ssh_hote); SSH_PORT=$(sortie ssh_port); SSH_UTILISATEUR=$(sortie ssh_utilisateur); SSH_CLE=$(sortie ssh_cle)
export SSH_HOTE SSH_PORT SSH_UTILISATEUR SSH_CLE

case "${1:-}" in
version)
  version=${2:-latest}; [[ $version =~ ^(latest|[0-9a-f]{40})$ ]] || { echo 'Version : latest, ou identifiant complet d’un commit (40 caractères).' >&2; exit 1; }
  domaine=$(sortie domaine); image=$(sortie image)
  # l'image vient de GitHub, compose.yaml d'ici : les deux doivent aller ensemble
  git -C "$racine" diff --quiet origin/main -- compose.yaml || echo 'Attention : compose.yaml diffère de origin/main, d’où vient l’image.' >&2
  "$ici/ssh.sh" 'sudo tee /srv/genealogie/compose.nouveau.yaml >/dev/null' < "$racine/compose.yaml"
  "$ici/ssh.sh" "sudo DOMAINE=$domaine IMAGE=$image VERSION=$version bash -s" <<'F'
set -euo pipefail
export -n DOMAINE IMAGE VERSION # sinon Compose les préférerait à .env, et le retour en arrière relancerait la version en panne
cd /srv/genealogie
ls -d donnees/*/commun >/dev/null 2>&1 || { rm -f compose.nouveau.yaml; echo 'Aucune donnée sur le serveur : « just deploy-donnees <famille> » d’abord.' >&2; exit 1; }
printf 'DOMAINE=%s\nIMAGE=%s\nVERSION=%s\nDONNEES=./donnees\nUTILISATEUR=%s:%s\n' "$DOMAINE" "$IMAGE" "$VERSION" "$(id -u genealogie)" "$(id -g genealogie)" > env.nouveau
# rien ne change tant que l'image n'est pas arrivée
docker compose -f compose.nouveau.yaml --env-file env.nouveau pull -q || { rm -f compose.nouveau.yaml env.nouveau; echo 'Image introuvable : rien n’a changé.' >&2; exit 1; }
# « latest » change de contenu : c'est l'image elle-même qui est retenue pour le retour en arrière, si elle marche
avant=$(docker compose ps -q site 2>/dev/null | xargs -r docker inspect -f '{{if eq .State.Health.Status "healthy"}}{{.Image}}{{end}}' || true)
if [ -n "$avant" ]; then docker tag "$avant" "$IMAGE:precedente"; cp compose.yaml compose.precedent.yaml; cp .env env.precedent; fi
mv compose.nouveau.yaml compose.yaml; mv env.nouveau .env
if docker compose up -d --wait --wait-timeout 120 --remove-orphans; then
  docker image prune -f >/dev/null
  echo "En ligne : https://$DOMAINE ($(docker compose images -q site | head -1 | cut -c1-19))"; exit 0
fi
docker compose logs --tail 30 site >&2 || true
if [ ! -f env.precedent ]; then echo 'Le site ne démarre pas, et aucune version précédente n’est connue.' >&2; exit 1; fi
echo 'Le site ne démarre pas : retour à la version précédente.' >&2
cp compose.precedent.yaml compose.yaml; sed 's/^VERSION=.*/VERSION=precedente/' env.precedent > .env
docker compose up -d --wait --wait-timeout 120 --remove-orphans >&2 && echo 'Version précédente remise en ligne.' >&2
exit 1
F
  ;;
donnees)
  famille=${2:?indiquer la famille}
  # même règle que les scripts : DONNEES dans l'environnement, sinon dans .env, sinon donnees/
  base=${DONNEES:-$(sed -nE "s/^DONNEES=[\"']?([^\"']*)[\"']?$/\1/p" "$racine/.env" 2>/dev/null | tail -1)}; dossier=$(cd "$racine" && cd "${base:-donnees}" && pwd)/$famille
  [[ $famille =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "Nom de famille inattendu : $famille" >&2; exit 1; }
  [ -d "$dossier/commun" ] && [ -f "$dossier/reglages/comptes.json" ] || { echo "$dossier : il faut des données et au moins un compte (« just compte »)." >&2; exit 1; }
  "$ici/ssh.sh" "sudo test ! -e /srv/genealogie/donnees/$famille" || { echo "Serveur injoignable, ou $famille y est déjà : rien n’a été envoyé." >&2; exit 1; }
  # posées à côté, puis renommées : un envoi coupé ne laisse pas de données incomplètes
  COPYFILE_DISABLE=1 tar -C "$dossier" --exclude ./.git --exclude ./exports --exclude .DS_Store -czf - . | "$ici/ssh.sh" "sudo bash -c 'set -euo pipefail; cd /srv/genealogie; rm -rf envoi.tmp; mkdir -m 700 envoi.tmp; tar -C envoi.tmp --no-same-owner --warning=no-unknown-keyword -xzf -; chown -R genealogie:genealogie envoi.tmp; chmod -R go= envoi.tmp; mv -T envoi.tmp donnees/$famille'"
  echo "$famille est sur le serveur. Désormais, ne modifier les fiches qu’en ligne."
  ;;
backup)
  famille=${2:-}; [[ $famille =~ ^([a-z0-9][a-z0-9-]*)?$ ]] || { echo "Nom de famille inattendu : $famille" >&2; exit 1; }
  umask 077; base=$("$ici/sauvegardes.sh" dossier); mkdir -p "$base"; tmp=$(mktemp -d "$base/.en-cours.XXXXXX"); trap 'rm -rf "$tmp"' EXIT
  # les zips sont fabriqués par le site, rapportés, puis effacés du serveur ; seul le zip passe sur la sortie
  "$ici/ssh.sh" "sudo bash -s -- '$famille'" <<'F' | tar -C "$tmp" -xf -
set -euo pipefail
cd /srv/genealogie; d=sauvegardes/envoi-$$; trap 'rm -rf "donnees/$d"' EXIT
docker compose exec -T site node scripts/sauvegarder.mjs "${1:-}" "/donnees/$d" </dev/null >&2
docker compose exec -T site node scripts/configuration.mjs "${1:-}" "/donnees/$d" </dev/null >&2
tar -C "donnees/$d" -cf - .
F
  "$ici/sauvegardes.sh" ranger "$tmp"
  ;;
appliquer)
  fichier=$(cd "$(dirname "$2")" && pwd)/$(basename "$2"); [ -f "$fichier" ] || { echo "Fichier absent : $2" >&2; exit 1; }
  auteur=${AUTEUR:-$(sed -nE "s/^AUTEUR=[\"']?([^\"']*)[\"']?$/\1/p" "$racine/.env" 2>/dev/null | tail -1)}; auteur=${auteur:-$(id -un)}
  "$0" backup "${3:-}"
  # le fichier essayé est celui qui part, même s'il est modifié entre-temps
  umask 077; lot=$(mktemp "${TMPDIR:-/tmp}/genealogie-lot.XXXXXX"); trap 'rm -f "$lot"' EXIT; cp "$fichier" "$lot"
  "$ici/sauvegardes.sh" essai "$lot"
  printf '\nAppliquer ces modifications au site en ligne, au nom de « %s » ? Taper oui : ' "$auteur"; read -r accord || accord=
  [ "$accord" = oui ] || { echo 'Rien n’a été modifié en ligne.'; exit 1; }
  # une fiche changée entre-temps fait refuser tout le lot
  distant="lot-$(date +%s)-$$.json"
  "$ici/ssh.sh" "sudo bash -c 'umask 077; cd /srv/genealogie/donnees/sauvegardes && cat > $distant && chown --reference=. $distant'" < "$lot"
  "$ici/ssh.sh" "sudo bash -s -- $distant $(printf %q "$auteur")" <<'F'
set -euo pipefail
cd /srv/genealogie; trap 'rm -f "donnees/sauvegardes/$1"' EXIT
docker compose exec -T -e AUTEUR="$2" site node scripts/appliquer.mjs "/donnees/sauvegardes/$1" </dev/null
F
  echo 'Appliqué en ligne, et noté au journal.'
  ;;
journaux) "$ici/ssh.sh" 'cd /srv/genealogie && sudo docker compose logs --tail 100 -f' ;;
*) sed -n '2,6s/^# //p' "$0" >&2; exit 1 ;;
esac
