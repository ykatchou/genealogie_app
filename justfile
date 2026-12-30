# yFamilyTree : sites de généalogie. « just » seul affiche la liste des commandes.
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

# Affiche le journal des modifications et vérifie qu'il est intact
journal:
    node scripts/journal.mjs {{site}}

# Lance les tests
test:
    node --test tests/*.test.mjs

# Montre ce que « just infra » changerait sur le serveur
infra-plan:
    terraform -chdir=infra init -input=false >/dev/null
    terraform -chdir=infra plan

# Prépare le serveur (voir infra/README.md) ; demande confirmation
infra:
    terraform -chdir=infra init -input=false >/dev/null
    terraform -chdir=infra apply

# Fait mener le domaine au serveur, si le DNS est chez OVH ; demande confirmation
infra-dns:
    terraform -chdir=infra/dns init -input=false >/dev/null
    terraform -chdir=infra/dns apply

# Met en ligne l'image publiée par GitHub : la dernière, ou celle d'un commit
deploy version="latest":
    infra/deployer.sh version "{{version}}"

# Une seule fois : envoie les données d'une famille sur le serveur, comptes compris ; n'écrase jamais
deploy-donnees famille:
    infra/deployer.sh donnees "{{famille}}"

# Rapporte une sauvegarde du site en ligne : données et configuration, dans ~/genealogie_backups (ou BACKUPS, dans .env)
backup:
    infra/deployer.sh backup "{{site}}"

# Ouvre une copie jetable d'une sauvegarde, la dernière par défaut : journal, contrôles, puis site local
revue sauvegarde="":
    PORT={{port}} infra/sauvegardes.sh revue "{{sauvegarde}}"

# Applique un lot de modifications au site en ligne : sauvegarde, essai sur une copie, avant / après, puis confirmation
apply-prod fichier:
    infra/deployer.sh appliquer "{{fichier}}" "{{site}}"

# Suit les journaux du site en ligne
deploy-journaux:
    infra/deployer.sh journaux
