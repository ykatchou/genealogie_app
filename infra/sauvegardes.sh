#!/usr/bin/env bash
# sauvegardes.sh revue [dossier] : ouvre une copie jetable d'une sauvegarde, la dernière par défaut
# sauvegardes.sh essai <fichier> : applique un lot à une copie jetable de la dernière sauvegarde, et montre ce qu'il change
# sauvegardes.sh ranger <dossier> | dossier : pour deployer.sh
set -euo pipefail
umask 077
racine=$(cd "$(dirname "$0")/.." && pwd)
base=${BACKUPS:-$(sed -nE "s/^BACKUPS=[\"']?([^\"']*)[\"']?$/\1/p" "$racine/.env" 2>/dev/null | tail -1)}
base=${base:-$HOME/genealogie_backups}; base=${base/#\~/$HOME}
derniere() { ls -1d "$base"/20* 2>/dev/null | tail -1 || true; }
# les deux zips d'une sauvegarde : <famille>_config_<date>.zip et <famille>_v<n>_<date>.zip
trouver() {
  config=$(ls "$1"/*_config_*.zip 2>/dev/null | head -1 || true); famille=$(basename "${config%%_config_*}")
  donnees=$(ls "$1/$famille"_v*.zip 2>/dev/null | head -1 || true)
  [ -n "$config" ] && [ -n "$donnees" ] || { echo "$1 : il faut un zip de données et un zip de configuration." >&2; exit 1; }
}

copier() {
  copie=$(mktemp -d "${TMPDIR:-/tmp}/genealogie-revue.XXXXXX"); trap 'rm -rf "$copie"; echo "Copie effacée."' EXIT
  export DONNEES="$copie"; cd "$racine"; node scripts/restaurer.mjs "$donnees" "$famille" | head -1
}

case "${1:-}" in
essai)
  choix=$(derniere); [ -n "$choix" ] || { echo "Aucune sauvegarde dans $base." >&2; exit 1; }
  trouver "$choix"; copier
  node scripts/appliquer.mjs "$2" >/dev/null
  node scripts/journal.mjs "$famille" --detail
  ;;
dossier) echo "$base" ;;
ranger)
  tmp=$2; trouver "$tmp"; unzip -tqq "$donnees" && unzip -tqq "$config"
  avant=$(derniere); vers="$base/$(date +%Y-%m-%d_%Hh%M%S)"; nom=$(basename "$donnees"); f=$famille; neuf=$donnees; etat=
  if [ -n "$avant" ]; then
    ancien=$(ls "$avant/$f"_v*.zip 2>/dev/null | head -1 || true)
    if [ -n "$ancien" ]; then
      unzip -p "$ancien" commun/journal.jsonl > "$tmp/ancien"; unzip -p "$neuf" commun/journal.jsonl > "$tmp/neuf"
      # on ne fait qu'ajouter des lignes : l'ancien journal doit être le début exact du nouveau
      if head -c "$(wc -c < "$tmp/ancien" | tr -d ' ')" "$tmp/neuf" | cmp -s - "$tmp/ancien"; then etat=intact; else etat=reecrit; fi
      ajout=$(($(wc -l < "$tmp/neuf") - $(wc -l < "$tmp/ancien"))); rm "$tmp/ancien" "$tmp/neuf"
    fi
  fi
  mkdir "$vers"; mv "$tmp"/*.zip "$vers/"; echo "Sauvegarde : $vers ($nom)"
  case $etat in
  intact) echo "Historique intact depuis $(basename "$avant") : $ajout version(s) de plus." ;;
  reecrit) echo "ATTENTION : le journal ne prolonge pas celui de $(basename "$avant"). L'historique a été réécrit, ou les données remplacées. Garder les deux." >&2; exit 1 ;;
  *) echo 'Première sauvegarde ici : pas encore de comparaison possible.' ;;
  esac
  ;;
revue)
  choix=${2:-$(derniere)}; [ -n "$choix" ] || { echo "Aucune sauvegarde dans $base : « just backup » d’abord." >&2; exit 1; }
  choix=${choix/#\~/$HOME}; [ -d "$choix" ] || choix="$base/$choix"; trouver "$choix"
  copier; trap : INT TERM
  node scripts/configuration.mjs --importer "$config" "$famille" >/dev/null
  echo; echo '— Dernières versions'; node scripts/journal.mjs "$famille" | tail -16
  echo; echo '— Contrôles'; node scripts/valider.mjs "$famille" || true; node scripts/controler.mjs "$famille" || true
  echo; echo "Copie jetable de $(basename "$choix") : ce qui y est modifié sera perdu. Mots de passe du site en ligne."
  node scripts/serveur.mjs "$famille" || true
  ;;
*) sed -n '2,4s/^# //p' "$0" >&2; exit 1 ;;
esac
