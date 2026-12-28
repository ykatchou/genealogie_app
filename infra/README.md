# Mise en production sur un VPS (OVH, IONOS…)

Terraform prépare le serveur et, si on veut, le DNS ; `just deploy` met en ligne une version. Le VPS est commandé à la main : rien ici ne peut le créer, le réinstaller ni le résilier. **Le dépôt est public** : `terraform.tfvars` et l'état de Terraform (adresse du serveur, domaine) restent sur cet ordinateur, à sauvegarder à part.

## Une seule fois

1. **VPS** : Debian 13 ou Ubuntu 24.04, 2 Go de mémoire ou plus, avec sa clé SSH publique choisie à la commande. S'il a été livré avec un mot de passe : se connecter une fois pour le changer, puis `ssh-copy-id debian@<adresse>`. Chez IONOS, le compte est `root` (`ssh_utilisateur = "root"`), et le pare-feu de l'espace client doit laisser passer 80 et 443.
2. **Première connexion à la main** : `ssh debian@<adresse>`, pour vérifier et enregistrer l'empreinte du serveur. Les scripts refusent un serveur inconnu.
3. **Réglages** : `cp infra/terraform.tfvars.example infra/terraform.tfvars`, puis le remplir.
4. `just infra-plan`, puis `just infra` : prépare le serveur, sans clé OVH.
5. **DNS** : créer un enregistrement A vers le serveur, à la main dans l'espace client, ou avec `just infra-dns` si la zone est chez OVH. Cette commande demande des clés OVH : les créer sur <https://api.ovh.com/createToken/> avec ces seuls droits, où `ZONE` est le domaine : `GET`, `POST`, `PUT` et `DELETE` sur `/domain/zone/ZONE/*`. Les mettre dans `~/.ovh.conf` (`chmod 600`) :

   ```ini
   [default]
   endpoint=ovh-eu
   [ovh-eu]
   application_key=…
   application_secret=…
   consumer_key=…
   ```

   Une zone OVH neuve contient souvent déjà un enregistrement A vers une page d'attente : le supprimer dans l'espace client, sinon un visiteur sur deux y arrivera.
6. `just deploy-donnees <famille>` : envoie les données et les comptes, sans `.git` ni `exports/`. Refuse si la famille est déjà sur le serveur.
7. `just deploy`. Le domaine doit déjà mener au serveur, pour que Caddy obtienne le certificat.

`just infra` installe Docker, n'ouvre que SSH, 80 et 443, coupe la connexion SSH par mot de passe, et active les mises à jour automatiques, **avec un redémarrage à 4 h 30 quand il le faut**. À éviter sur un serveur qui sert déjà à autre chose.

## Ensuite

| Commande | Effet |
|---|---|
| `just deploy` | met en ligne la dernière image publiée par GitHub, et le `compose.yaml` d'ici |
| `just deploy <commit>` | met en ligne la version d'un commit (identifiant complet), par exemple pour revenir en arrière |
| `just backup` | rapporte les données et la configuration dans `~/genealogie_backups/<date>/`, les contrôle, et vérifie que le journal prolonge celui de la sauvegarde précédente |
| `just revue [sauvegarde]` | ouvre une copie jetable de la dernière sauvegarde sur http://localhost:4321, avec les mots de passe du site en ligne |
| `just apply-prod <fichier.json>` | applique un lot de modifications en ligne : sauvegarde, essai sur une copie, avant / après, puis confirmation. Tout ou rien ; signé `AUTEUR` (`.env`) |
| `just deploy-journaux` | suit les journaux |
| `just infra` | après un changement dans `terraform.tfvars` ou `preparer.sh` ; puis `just infra-dns` ou `just deploy` selon le cas |

Si la nouvelle version ne démarre pas, la précédente est remise en ligne et la commande échoue. Seuls les changements **poussés sur `main`** et passés par GitHub sont dans l'image.

Rien ne se met à jour tout seul : l'image est refaite chaque lundi avec les correctifs de Node, mais elle n'arrive sur le serveur qu'avec `just deploy`. Pour l'automatiser, voir la tâche `cron` de [SECURITE.md](../SECURITE.md), à mettre alors dans la crontab de root.

Les sauvegardes ne sont **pas chiffrées** et contiennent les comptes : les garder sur un disque chiffré, et en copier ailleurs. Un autre dossier : `BACKUPS=/chemin` dans `.env`. Aucune n'est effacée automatiquement. Si `just backup` annonce un journal réécrit, garder les deux sauvegardes et chercher la cause avant toute autre modification. Dans une revue, les corrections sont perdues à la fermeture : les faire sur le site en ligne.

Une commande dans le conteneur : `ssh debian@<adresse>`, puis `cd /srv/genealogie && sudo docker compose exec site node scripts/compte.mjs prenom.nom "Prénom Nom"`.
