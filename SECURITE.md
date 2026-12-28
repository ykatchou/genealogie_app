# Sécurité et mise en ligne

## Avant la mise en ligne

1. **Changer les mots de passe.** En ligne, le serveur refuse tout mot de passe de moins de 12 caractères : choisir quatre mots sans rapport avec la famille. Page « Utilisateurs », ou `node scripts/compte.mjs <identifiant> --mdp`.
2. **Ne pas publier `dist/`** en plus du serveur : c’est une seconde porte, dont on peut essayer les mots de passe hors ligne, sans limite. S’il le faut, `MOT_DE_PASSE` doit être une longue phrase, différente de celle du serveur.
3. **Installer Docker** sur le serveur, et suivre ses mises à jour. Node est dans l’image, refaite à chaque livraison.
4. **Décider de ce que voit la famille.** Le mot de passe commun donne tout : adresses, téléphones et dates de naissance des vivants, enfants compris, et l’export complet. Demander l’accord des personnes concernées et retirer celles qui le souhaitent.
5. **Activer la double authentification sur GitHub** : le dépôt des données, s’il y est envoyé, est en clair.

## Installation

Un petit serveur (2 Go de mémoire : chaque connexion en demande 128 Mo, quatre à la fois au plus), un nom de domaine, Docker. Le serveur n’a pas besoin du dépôt du code. `/srv/genealogie` contient :

```
compose.yaml   copié du dépôt
.env           d’après docker/exemple.env : domaine, propriétaire des données
donnees/       les données et leurs réglages, copiés de l’ordinateur
```

1. Copier les données, réglages compris, par SSH : `rsync -a donnees/<famille> genealogie@famille.example:/srv/genealogie/donnees/`. Le dossier appartient à l’utilisateur indiqué dans `.env` (`chmod 700`).
2. L’image ne contient que le code. Si le dépôt est public, elle doit l’être aussi, et rien n’est à régler ; si `docker compose pull` est refusé, rendre le paquet public sur GitHub, ou créer un jeton (classic) limité à `read:packages` et lancer sur le serveur `docker login ghcr.io -u <compte GitHub>`.
3. `docker compose up -d`. Caddy obtient seul le certificat https.
4. Prévoir 2 Go de disque pour `donnees/.cache` : les bases d’adresses y sont téléchargées en entier, pour qu’aucune adresse de la famille ne parte sur le réseau.
5. Pare-feu : seuls 80, 443 et SSH par clé. Le port du site n’est pas publié.

Les scripts se lancent dans le conteneur : `docker compose exec site node scripts/compte.mjs prenom.nom "Prénom Nom"`. Derrière un autre intermédiaire que Caddy (Cloudflare…), le serveur ne verrait que l’adresse de celui-ci : à éviter, ou à régler dans Caddy (`trusted_proxies`).

## Livraison automatique du code

À chaque envoi sur `main`, GitHub fabrique l’image, y lance les tests et, s’ils passent, la publie (`.github/workflows/livrer.yml`). Le serveur vient la chercher : GitHub n’a aucun accès au serveur. Avec `crontab -e` de l’utilisateur qui lance Docker :

```
*/5 * * * * cd /srv/genealogie && docker compose pull -q site && docker compose up -d --quiet-pull site
```

Le site ne redémarre que si l’image a changé ; tout le monde doit alors se reconnecter. Pour revenir en arrière : `VERSION=<identifiant du commit>` dans `.env`. Un changement de `compose.yaml` se copie à la main.

## Synchroniser et sauvegarder les données

En ligne, chaque modification fait un commit dans `donnees/<famille>`, **sur le serveur**. L’ordinateur échange avec lui par SSH, sans passer par GitHub. Une fois sur le serveur : `git -C /srv/genealogie/donnees/<famille> config receive.denyCurrentBranch updateInstead`. Une fois sur l’ordinateur : `git -C donnees/<famille> remote add serveur genealogie@famille.example:/srv/genealogie/donnees/<famille>`. Ensuite, `just synchro`. L’utilisateur SSH doit être le propriétaire des données.

- **Ne modifier les fiches qu’en ligne.** Deux journaux qui avancent chacun de leur côté se contredisent, et la synchronisation s’arrête sur un conflit.
- **Ni git ni les sauvegardes ne contiennent `reglages/`** (comptes, mots de passe, thème, suggestions en attente) : le copier à part, ailleurs que chez l’hébergeur.

## Vérifier, puis surveiller

- Sans connexion, `https://famille.example/api/donnees` doit répondre 401 et `http://` renvoyer vers `https://`.
- `acces.jsonl` : connexions, refus (avec l’adresse), exports, changements de comptes.
- Sauvegarder chaque semaine, hors du serveur : les données (`just synchro`, ou le zip de la page « Télécharger »), et séparément `reglages/`. Essayer une fois de tout remettre en place.
- En cas de doute : changer le mot de passe de la famille, ce qui ferme toutes ses sessions, puis lire `just journal` et `acces.jsonl`.

## Limite connue

Quelqu’un qui dispose de nombreuses adresses peut bloquer les connexions d’un compte pendant un quart d’heure. Les sessions ouvertes ne sont pas touchées.
