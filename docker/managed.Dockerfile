# syntax=docker/dockerfile:1.14
FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:managed

FROM base AS runtime
# Normalize metadata while copying, not in a later overlay layer. Symbolic X
# preserves required executable files without making ordinary code executable.
# Numeric ownership works with --link's independently reusable copy layers.
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/node_modules ./node_modules
COPY --link --from=build --chown=1000:1000 --chmod=u=rwX,go=rX /app/.next-managed ./.next-managed
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/public ./public
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/src ./src
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/scripts ./scripts
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/prisma ./prisma
COPY --link --from=build --chown=0:0 --chmod=u=rwX,go=rX /app/package.json /app/tsconfig.json /app/next.config.ts /app/prisma.managed.config.ts ./
RUN install -d -o 1000 -g 1000 -m 0700 /data/control
ENV NODE_ENV=production IT_ASSETS_CONTROL_DIR=/data/control IT_ASSETS_BIND=0.0.0.0
USER node
RUN node scripts/check-managed-image-permissions.mjs
EXPOSE 4050
CMD ["node","--import","tsx","scripts/managed-start.mjs"]
