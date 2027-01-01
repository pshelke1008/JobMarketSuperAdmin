# syntax=docker/dockerfile:1
#
# GreatKaam admin control panel — React + Vite SPA for the Nirantix platform.
# Built ONLY in CI (.github/workflows/build.yml); the server pulls, never builds.
#
# bookworm-slim, NOT alpine: Node on musl crashes with "Illegal instruction"
# (exit 132) under the QEMU arm64 emulation CI uses for the platform's
# aarch64-only images.

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------------------------------------------------------------------------
# deps — install node_modules from the lockfile only (best layer caching).
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

# ---------------------------------------------------------------------------
# builder — compile the Vite bundle.
#
# No VITE_* build args: the admin bundle calls the API at relative /api/v1/*
# paths on its own origin. Which backend answers is decided by Traefik routing
# (JobMarketBackend/deploy/compose.yaml), not by anything compiled in here.
# ---------------------------------------------------------------------------
FROM deps AS builder
WORKDIR /app
COPY . .
RUN npm run build

# ---------------------------------------------------------------------------
# runner — the built bundle plus the small Express static server (server.js).
# The Vite/TypeScript toolchain is devDependencies and stays in the builder.
# ---------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS runner
WORKDIR /app

ARG VERSION=dev
ARG GIT_SHA=unknown
ARG BUILD_DATE=unknown
LABEL org.opencontainers.image.title="GreatKaam admin" \
      org.opencontainers.image.description="GreatKaam admin control panel (React + Vite SPA)" \
      org.opencontainers.image.vendor="Nirantix" \
      org.opencontainers.image.licenses="Proprietary" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${GIT_SHA}" \
      org.opencontainers.image.created="${BUILD_DATE}" \
      com.nirantix.product="greatkaam" \
      com.nirantix.service="admin" \
      com.nirantix.team="platform"

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    APP_VERSION="${VERSION}" \
    APP_GIT_SHA="${GIT_SHA}"

COPY package.json package-lock.json ./
# --omit=dev drops the build tooling; only express and compression are needed
# to serve. --ignore-scripts because neither has a postinstall worth running.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts

COPY --chown=node:node server.js ./
COPY --from=builder --chown=node:node /app/dist ./dist

USER node
EXPOSE 3000

STOPSIGNAL SIGTERM

# Node 22 has global fetch, so no extra binary is needed in the image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
