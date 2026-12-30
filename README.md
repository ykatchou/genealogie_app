# yFamilyTree

Des sites de généalogie, un par famille : fiches, arbres, carte, photos. **Le code est dans ce dépôt, public ; les données n'y sont pas et ne doivent jamais y être.** Licence MIT ([LICENSE](LICENSE)).

```
src/                     le site (JavaScript sans dépendance)
scripts/                 lancer, valider, contrôler, sauvegarder, exporter
Dockerfile, compose.yaml, .github/   image du code, mise en ligne, livraison automatique
infra/                   préparation du serveur (Terraform) et déploiement

donnees/<famille>/       hors du dépôt du code (variable DONNEES pour un autre emplacement)
  personnes/<id>/        un dossier par personne : fiche.json, photos/, documents/ (actes scannés)
  commun/                ce qui relie plusieurs personnes
    relations.json       couples (mariage, divorce, témoins) et filiation
    evenements.json      annonces de l'ancien site (la page « Évènements » se calcule d'après les fiches)
    lieux.json           position GPS de chaque libellé de lieu
    arbres.json  albums.json  souvenirs.json  questions.json  sources.json     albums/<id>/  souvenirs/<id>/
    journal.jsonl        une ligne par version, à ne jamais modifier à la main
  migration/             pièces de la reprise d'un ancien site, s'il y en a
  INCOHERENCES.md        ce qui reste à vérifier ou à trancher
  exports/               arbres en images (hors sauvegardes)
  reglages/              hors sauvegardes : site.json (titre, textes, couleurs des familles, mesure d’audience), .env, comptes.json, acces.jsonl, suggestions/
```

Une photo ou un acte partagé est copié chez chaque personne, sous le même nom : `just check` signale deux exemplaires différents. Seul `scripts/lib/rangement.mjs` connaît les dossiers.

## Format des données

Fiches, relations, évènements et lieux suivent [GEDCOM X](https://github.com/FamilySearch/gedcomx/blob/master/specifications/json-format-specification.md), le standard JSON de la généalogie. Seul `src/gedcomx.js` le lit et l'écrit ; le reste du code utilise un modèle en français, plus court. Les albums, souvenirs et questions, sans équivalent dans le standard, ont leur propre format.

**Une date n'est écrite qu'à un endroit :**

- naissance, baptême, décès et sépulture : dans la fiche de la personne ;
- mariage et divorce : dans la relation du couple (`relations.json`), jamais dans les deux fiches ;
- témoins, parrain, marraine et officiant : ils sont rattachés à cet évènement, sans recopier sa date ;
- une annonce qui parle d'un de ces évènements y renvoie (`fact`) au lieu de répéter la date ;
- une position GPS : dans `lieux.json`.

Ajouts au standard, qui les permet : `couple` sur une filiation (de quelle union vient l'enfant), `fact` sur un évènement, `usage`, `provenance` et `label` sur les coordonnées, `precision` et `commune` sur les lieux. Une union dont un seul parent est connu a pour second conjoint `#_<union>`.

## Commandes

Pour des données rangées ailleurs que dans `donnees/`, créer `.env` à la racine : `DONNEES=/chemin/des/donnees`, et au besoin `CACHE=/chemin/du/cache`.

Node 26 (`.nvmrc`), rien d'autre à installer.

| Commande | Effet |
|---|---|
| `just serve` | lance le site sur http://localhost:4321 : on se connecte, et les modifications sont écrites dans les JSON |
| `just preview` | construit le site chiffré et l'affiche comme en ligne, avec mot de passe |
| `just check` | contrôle les données et met à jour `INCOHERENCES.md` |
| `just sauvegarder [dossier]` | sauvegarde complète en zip, sans comptes ni réglages (dans `donnees/sauvegardes/` par défaut) |
| `just restaurer fichier.zip <famille>` | remet une sauvegarde en place, dans une famille qui n'existe pas encore |
| `just config [dossier]` | la configuration en zip : comptes, titre, couleurs, suggestions en attente |
| `just importer-config fichier.zip <famille>` | remet cette configuration en place, une fois les données restaurées |
| `just separer` | une seule fois : reprend l'ancien dossier `sites/` |
| `just build` | crée `dist/<famille>/`, à publier |
| `just export` | dessine tous les arbres en SVG et PNG dans `exports/` (demande Chrome) |
| `just apply modifications.json` | applique un fichier envoyé par un proche depuis le site |
| `just compte prenom.nom "Prénom Nom"` | crée un administrateur, ou réinitialise son mot de passe |
| `just journal` | affiche qui a modifié quoi et quand, et vérifie que le journal est intact |
| `just infra`, `just deploy` | prépare le serveur, puis met une version en ligne (voir [infra/README.md](infra/README.md)) |
| `just test` | lance les tests |

S'il y a plusieurs familles : `just site=<famille> serve`. Sans `just`, les mêmes scripts se lancent avec `node scripts/….mjs`.

Dans les arbres, la pastille « − » au bout d’un nom (ou Espace) masque sa branche ; « +12 » indique combien de personnes sont masquées et les réaffiche. Le choix est gardé dans le navigateur. L’image SVG montre l’arbre tel qu’affiché, l’Excel contient toujours tout le monde. Les raccourcis clavier sont rappelés sous chaque arbre.

Au-dessus de chaque arbre, « Afficher les conjoints » (cercle et lignes) montre chaque couple en deux boîtes collées, chacune ouvrant sa fiche ; « Afficher les emplois » ajoute les métiers. Le choix est gardé dans le navigateur et vaut pour l’image SVG.

La page « Télécharger » (menu « Bonus », avec « À préciser », « En attente », « Journal » et « Utilisateurs » selon le compte) propose la sauvegarde complète, un zip avec Excel et photos, un fichier GEDCOM (`.ged`, pour Geneanet, Heredis, Gramps…, sans coordonnées) et un fichier GEDCOM X (`.json`). Chaque arbre se télécharge en SVG ou en Excel depuis sa page, et le répertoire affiché en Excel. Rien de cela n’est chiffré.

Dans un arbre : flèches pour passer d'une personne à l'autre, Entrée pour ouvrir sa fiche à droite, Échap pour la fermer, `/` pour chercher quelqu'un, Maj + flèches pour déplacer la vue, + et − pour zoomer.

« Toute la famille » (page Arbres) réunit toutes les fiches sur un seul arbre, de haut en bas : une ligne par génération, avec l’année de naissance médiane à gauche (`src/disposition.js`). On filtre par année de naissance (deux curseurs sur une frise), vivants et décédés ; « Masquer les autres » retire les personnes écartées et resserre la carte ; une année manquante est estimée d’après les proches. Les téléchargements suivent le filtre. `reglages/site.json` règle l'habillage : `familles` donne sa pierre à chaque nom, `pierre` est la personne au centre de l'accueil. `esthetique` est la phrase grise de l'accueil. La page « Époques et métiers » se calcule d'après les fiches ; les métiers sont regroupés par les règles en tête de `src/chiffres.js`, complétées par `metiers` dans `reglages/site.json`. Les couleurs et caractères sont en tête de `src/style.css`.

Un pictogramme devant chaque nom indique le sexe. Il est plein quand le sexe est noté sur la fiche, pâle quand il est déduit du prénom d’après les autres fiches (`src/sexe.js`), et absent quand on ne peut pas trancher. La déduction n’est jamais écrite dans les données : pour la confirmer ou la corriger, modifier la fiche.

Un clic sur une pierre de la légende ne garde que cette famille ; on peut en choisir plusieurs.

## Carte et coordonnées GPS

La page « Carte » (menu « Visualisation », avec « Époques » et « Métiers ») montre d’où viennent les familles, chacune dans sa couleur : lieux de naissance, adresses, mariages, décès, ou tout à la fois, avec un filtre par période et par famille. Elle s’ouvre sur tous les lieux, avec un point par ville ; « Dégrouper » montre chaque adresse ou lieu-dit. Depuis une fiche, « Sur la carte » montre les lieux exacts de cette personne.

Le champ « Autour de… » de la carte prend une ville ou une personne (son adresse actuelle) et une distance, de 5 à 200 km à vol d’oiseau : la carte trace le cercle et la liste donne les personnes, de la plus proche à la plus lointaine. Elle montre d’abord les adresses actuelles ; le menu des lieux (naissances, mariages, décès…), la période et les familles s’y appliquent aussi. Un lieu dont seul le pays est connu est écarté.

Le même menu propose « Prénoms » (nuage), « Âges » (âge au décès ; `src/demographie.js`), tous deux filtrés par période et par famille.

« Parenté » (menu principal ; `src/lien.js`), le lien entre deux personnes, montre le chemin le plus court, son nom en français et son dessin. Le bouton « Lien avec… » d’une fiche ouvre cette page avec la personne déjà choisie ; le pied de la page d’accueil fait de même pour le responsable du site, si son nom (`responsable` dans `site.json`) est celui d’une seule fiche. Si le chemin le plus court passe par un mariage et qu’il existe aussi un ancêtre commun, les deux sont montrés.

Le site situe lui-même les lieux nouveaux, quelques secondes après chaque enregistrement et au démarrage ; `just geocoder` ne sert plus qu’à revoir les introuvables (`--revoir`).

La table `commun/lieux.json` donne la position de chaque libellé de lieu ou d’adresse : latitude, longitude, `precision` (`adresse`, `rue`, `lieu-dit`, `commune` ou `pays`) et `commune`. Sans position, le lieu est introuvable. Pour corriger une position, modifier cette table, seule à la contenir. `just geocoder --essai` n’écrit rien.

Pendant la saisie, le formulaire propose les communes et les rues, puis vérifie le lieu avec le calcul même de la carte : adresse exacte, rue seulement, centre de la commune, ou introuvable. La position vérifiée sert dès l’enregistrement. Écritures comprises : « 12 rue des Lilas, 35000 Rennes », « 12 rue des Lilas, Rennes », « Rennes (35) », « Londres, Angleterre ». Le site publié (`dist/`) n’a pas cette aide. Les adresses d’une personne décédée ne sont pas montrées sur la carte.

Aucune adresse ne part en ligne : les bases publiques sont téléchargées en entier dans `.cache/geo/` (environ 500 Mo, hors des sauvegardes) et la recherche se fait sur l’ordinateur. Sources : Base Adresse Nationale et geo.api.gouv.fr (Licence Ouverte), GeoNames (CC BY 4.0). Fond de carte en SVG (`src/fondcarte.js`, refait par `scripts/fondcarte.mjs <dossier>`) : pays, fleuves et lacs Natural Earth (domaine public), contours Etalab d’après IGN Admin Express (Licence Ouverte 2.0).

## Mise à jour par la famille

Sur le site publié, chacun peut modifier une fiche puis télécharger un fichier `modifications-….json` à envoyer
au responsable. `just apply` refuse le fichier si une fiche a changé entre-temps ; `--ecraser` force.
Pour automatiser : appliquer, valider, construire, publier.

Supprimer une fiche : opération `{ "type": "personne-supprimer", "id": "…", "avant": <la fiche> }`, réservée aux administrateurs. Elle est refusée tant que la fiche est liée à une union, un évènement, un arbre, un souvenir ou une question : la détacher d’abord, dans le même fichier. La fiche, ses photos et ses documents disparaissent du site, ainsi que son identification dans les albums ; le journal garde le contenu de la fiche, et les sauvegardes déjà faites gardent tout.

Dans un formulaire, une date s’écrit « 28/09/1908 », « 28 septembre 1908 », « 09/1908 » ou « 1908 ». Ctrl + Entrée enregistre ; fermer avec des modifications en cours demande confirmation. Les champs sont dans `src/champs.js`, les formulaires dans `src/edition.js`.

## À préciser

La page « À préciser » réunit les questions de `commun/questions.json`, les points « à vérifier » des fiches et les contrôles automatiques (dates impossibles, doublons, personnes sans lien). Chacun peut y apporter une précision : elle devient une note sur la fiche, après validation si elle vient de la famille. Un éditeur retire un point avec « Réglé » ; les contrôles automatiques disparaissent quand la fiche est corrigée. `INCOHERENCES.md` garde en plus le détail technique de l’ancien site.

## Versions et journal

Chaque enregistrement crée une version, notée dans `commun/journal.jsonl` : numéro, date, auteur, personne qui a validé, et contenu avant et après. L’auteur est le compte connecté, ou, pour une commande, la variable `AUTEUR` (à mettre dans `.env`), à défaut le nom de session de l’ordinateur ; pour un fichier envoyé par un proche, c’est le nom qu’il a saisi : il est déclaré, pas vérifié. Les positions calculées pour la carte y sont aussi. Un fichier JSON modifié à la main (fiches, relations, évènements, albums, souvenirs, lieux) est repéré et noté avec l’avant et l’après, grâce à `commun/.etat.json.gz`, copie du dernier état connu ; les photos remplacées à la main ne le sont pas. Les lignes sont chaînées par une empreinte : `just journal` signale une ligne retouchée ou retirée du milieu. La page « Journal » est réservée aux éditeurs et aux administrateurs ; le site publié ne contient que le numéro et la date de la version.

Le journal ne protège pas contre quelqu’un qui a la main sur le serveur : il peut le réécrire en entier. Chaque sauvegarde gardée ailleurs contient le journal du moment, et permet de le vérifier : ses lignes doivent être, à l’identique, les premières du journal actuel. L’appli n’utilise pas git.

## Sauvegarder et restaurer

La sauvegarde (page « Télécharger » ou `just sauvegarder`) contient tout, actes, souvenirs et journal compris, sauf `reglages/`, `exports/` et les fichiers cachés. Tous les utilisateurs connectés peuvent la télécharger, pour que les données existent en plusieurs endroits ; les lecteurs ne reçoivent pas `migration/`, les pièces brutes de l’ancien site. Pour la remettre en place : `just restaurer fichier.zip <famille>`, puis `just compte …`. Les fichiers sont contrôlés avant d’être acceptés.

La configuration a son propre zip (`just config`), à garder et à transmettre à part : il contient les comptes et de quoi essayer leurs mots de passe. Il laisse de côté `acces.jsonl` et `MOT_DE_PASSE`, qui ne sert qu’à construire `dist/`. L’import refuse une famille qui a déjà des comptes.

**Remplir un serveur Docker neuf.** Copier les deux zips dans le dossier `DONNEES` du serveur, qui appartient à l’utilisateur indiqué dans `.env`, puis, à côté de `compose.yaml` :

```
docker compose run --rm --no-deps site node scripts/restaurer.mjs /donnees/<données>.zip <famille>
docker compose run --rm --no-deps site node scripts/configuration.mjs --importer /donnees/<config>.zip <famille>
rm donnees/<données>.zip donnees/<config>.zip
docker compose up -d
```

Le site ne démarre pas avant ces deux imports : il n’a ni famille ni compte.

`reglages/` se copie à part : sans `.env`, les mots de passe sont à refaire. Les suggestions en attente y sont aussi, donc absentes des sauvegardes.

## Comptes et accès

`just serve` (`scripts/serveur.mjs`) ne sert que la page de connexion tant qu’on n’est pas connecté. Deux façons d’entrer :

- **le mot de passe de la famille**, commun et fixe : lecture, export et suggestions ;
- **un compte personnel** : lecteur, éditeur (modifie, voit le journal) ou administrateur (gère aussi les comptes, page « Utilisateurs »).

Un lecteur ne modifie rien directement : sa suggestion va dans `reglages/suggestions/` et apparaît à tous comme « en attente de validation », sur la page « En attente » et sur la fiche. La cloche du menu indique aux éditeurs et aux administrateurs combien attendent. Un éditeur l’accepte (elle est appliquée et notée au journal avec les deux noms) ou la refuse avec une raison ; « Valider tout » et « Refuser tout » traitent d’un coup toutes celles affichées. Deux suggestions successives sur une même fiche s’ajoutent ; si elles changent la même information, la seconde reste en attente, à reprendre à la main. Avec le mot de passe commun, le nom de l’auteur est déclaré, pas vérifié.

Mots de passe dans `reglages/comptes.json` : scrypt, un sel par compte, et un poivre à part (`POIVRE` dans `.env`). Sauvegarder les deux, séparément : sans le poivre, tous les mots de passe sont à refaire. `acces.jsonl` note les connexions, les exports et les changements de comptes. Aucun de ces fichiers, ni les suggestions, n’est dans une sauvegarde : les garder à part.

Mise en ligne, réglages du serveur et audit : [SECURITE.md](SECURITE.md). Le serveur refuse de démarrer sur une adresse publique sans https, et en ligne il refuse les mots de passe de moins de 12 caractères.

## Publication

`dist/<famille>/` se dépose tel quel sur un hébergement statique en **https**. Pour changer de mot de passe :
modifier `reglages/.env`, reconstruire, republier. Les anciennes copies restent lisibles avec l'ancien mot de passe.

`exports/` n'est pas chiffré : à garder chez soi, pas en ligne.

**Les données et leurs sauvegardes sont en clair : elles restent dans la famille.** Seul `dist/` est chiffré.

## Ajouter une famille

1. Créer les dossiers `donnees/<famille>/commun/` et `donnees/<famille>/personnes/`, vides. Titre et textes, facultatifs : `reglages/site.json`.
2. Créer un administrateur : `just site=<famille> compte prenom.nom "Prénom Nom"`, puis `just site=<famille> serve`.
