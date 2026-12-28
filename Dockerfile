# Le code du site, et lui seul : les données sont montées dans /donnees (voir compose.yaml), .dockerignore les tient à l'écart.
# L'image finale part de rien : node, ses bibliothèques et le code. Ni shell, ni git, ni npm, ni gestionnaire de paquets.
FROM node:26-alpine AS outils
RUN set -eu; \
  { echo /usr/local/bin/node; ldd /usr/local/bin/node | grep -o '/[^ ]*'; } | sort -u > /liste; \
  while read -r f; do mkdir -p "/image$(dirname "$f")"; cp -L "$f" "/image$f"; done < /liste; \
  mkdir -p /image/etc /image/donnees; mkdir -m 1777 /image/tmp; \
  echo 'node:x:1000:1000::/tmp:/sbin/nologin' > /image/etc/passwd; echo 'node:x:1000:' > /image/etc/group; \
  chroot /image /usr/local/bin/node --version

FROM scratch
COPY --from=outils /image /
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
ENV PATH=/usr/local/bin DONNEES=/donnees CACHE=/donnees/.cache
USER 1000:1000
# le serveur ne lit que le code et les données, n'écrit que les données, ne lance aucun programme, et n'exécute pas de code fabriqué à partir d'un texte
CMD ["node", "--disable-proto=delete", "--disallow-code-generation-from-strings", "--permission", "--allow-fs-read=/app", "--allow-fs-read=/donnees", "--allow-fs-write=/donnees", "--allow-worker", "--allow-net", "scripts/serveur.mjs"]
