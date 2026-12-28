# Le code du site, et lui seul : les données sont montées dans /donnees (voir compose.yaml), .dockerignore les tient à l'écart.
FROM node:26-alpine
RUN apk add --no-cache git
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
ENV DONNEES=/donnees CACHE=/donnees/.cache
USER node
CMD ["node", "scripts/serveur.mjs"]
