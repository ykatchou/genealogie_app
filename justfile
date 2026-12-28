# Site de généalogie. « just » seul affiche la liste des commandes.
# Nom de la famille, à préciser seulement s'il y en a plusieurs dans le dossier des données (DONNEES, par défaut donnees/)
site := ""
port := "4321"

# Affiche les commandes disponibles
_default:
    @just --list

# Lance le site : on se connecte avec son compte, ou avec le mot de passe de la famille
serve:
    PORT={{port}} node scripts/serveur.mjs {{site}}

# Construit le site chiffré et l'affiche comme en ligne, avec mot de passe
preview: build
    @echo "Aperçu : http://localhost:{{port}}  (Ctrl+C pour arrêter)"
    python3 -m http.server {{port}} --bind 127.0.0.1 --directory "dist/{{ if site == "" { "$(ls dist | head -1)" } else { site } }}"

# Crée dist/<site>, à publier
build:
    node scripts/construire.mjs {{site}}

# Contrôle les fiches, le graphe et les photos, puis met à jour INCOHERENCES.md
check:
    node scripts/valider.mjs {{site}}
    node scripts/controler.mjs {{site}}

# Exporte tous les arbres en PNG et SVG dans le dossier de la famille, exports/
export:
    node scripts/exporter.mjs {{site}}

# Applique un fichier de modifications envoyé par un proche
apply fichier:
    node scripts/appliquer.mjs "{{fichier}}"

# Crée un administrateur, ou réinitialise son mot de passe
compte identifiant nom="":
    node scripts/compte.mjs "{{identifiant}}" "{{nom}}" {{site}}

# Situe les nouveaux lieux des fiches (coordonnées GPS), sans rien envoyer en ligne
geocoder *options:
    node scripts/geocoder.mjs {{site}} {{options}}

# Une seule fois : sort les données de sites/ vers le dossier des données, au format GEDCOM X
separer:
    node scripts/separer.mjs {{site}}

# Sauvegarde complète en zip (sans comptes ni réglages), dans donnees/sauvegardes ou le dossier indiqué
sauvegarder dossier="":
    node scripts/sauvegarder.mjs "{{site}}" "{{dossier}}"

# La configuration en zip, à part des données : comptes, titre, couleurs, suggestions en attente
config dossier="":
    node scripts/configuration.mjs "{{site}}" "{{dossier}}"

# Remet une configuration en place, une fois les données restaurées
importer-config fichier famille:
    node scripts/configuration.mjs --importer "{{fichier}}" "{{famille}}"

# Remet une sauvegarde en place, dans une famille qui n'existe pas encore
restaurer fichier famille:
    node scripts/restaurer.mjs "{{fichier}}" "{{famille}}"

# Commite les fiches modifiées dans le dépôt des données, puis les envoie sur son dépôt distant
sauver:
    node scripts/sauver.mjs {{site}}

# Échange les données avec le serveur en ligne (dépôt distant « serveur » des données), dans les deux sens
synchro:
    node scripts/synchro.mjs {{site}}

# Affiche le journal des modifications et vérifie qu'il est intact
journal:
    node scripts/journal.mjs {{site}}

# Lance les tests
test:
    node --test tests/*.test.mjs
