# Written by blitz.cloud for this project. It is yours now: blitz.cloud
# builds from it as it is, and you can change it like any other file.
FROM node:22-bookworm-slim

ENV PORT=8080
ENV HOME=/home/node

WORKDIR /app

# Ensure /app itself (not just its contents) is owned by the node user (uid 1000)
RUN chown node:node /app

COPY --chown=node:node . .

RUN mkdir -p /app/session /app/database && chown -R node:node /app/session /app/database

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

USER node

# Install with devDependencies available so the patch-package postinstall step works
RUN npm install --no-audit

# Only switch to production mode after install/postinstall has run
ENV NODE_ENV=production

CMD ["npm", "start"]
