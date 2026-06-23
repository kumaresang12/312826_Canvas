# ═══════════════════════════════════════════════════════════════════════════
# Construct UI - React/TypeScript Frontend (Canvas Shell + Plugins)
#
# Docker context: repo root (312826_Canvas/) — both riai-framework/ source
# and the legacy web/ source are resolved at Vite build time via path aliases,
# so they must be present in the build context alongside construct-ui/.
# ═══════════════════════════════════════════════════════════════════════════

FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ═══════════════════════════════════════════════════════════════════════════
# Dependencies stage
#
# construct-ui is NOT a member of the root pnpm workspace (pnpm-workspace.yaml
# lists web, web/library, vscode-fork only). It has its own pnpm-lock.yaml.
# We install root workspace deps first (needed for web/ resolution), then
# install construct-ui's deps separately so its node_modules exist at build time.
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS dependencies

# Root workspace manifests
COPY package.json pnpm-workspace.yaml ./
COPY web/package.json ./web/
COPY web/library/package.json ./web/library/

RUN pnpm install --no-frozen-lockfile

# construct-ui — install its own dependencies.
# pnpm traverses up from construct-ui/ and uses the root workspace lock file,
# so the root pnpm-lock.yaml (updated separately) covers these packages.
COPY construct-ui/package.json ./construct-ui/
COPY construct-ui/packages/legacy/package.json ./construct-ui/packages/legacy/

WORKDIR /app/construct-ui
RUN pnpm install --no-frozen-lockfile

WORKDIR /app

# ═══════════════════════════════════════════════════════════════════════════
# Build stage
# ═══════════════════════════════════════════════════════════════════════════

FROM dependencies AS build

ARG VITE_BASE_PATH=/riai/construct-ui
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
# Legacy web/ source pulled in via Vite path aliases adds significant module graph size.
# Without this, Node's default ~2GB V8 heap is exhausted during Rollup bundling.
ENV NODE_OPTIONS=--max-old-space-size=4096
RUN echo "VITE_BASE_PATH=${VITE_BASE_PATH}"

# riai-framework sources — resolved via Vite path aliases at build time
COPY riai-framework ./riai-framework
# Legacy web/ sources — needed for @/ and @reinvention-ai/canvas-core aliases
COPY web ./web
# Root tsconfig.base.json referenced by construct-ui/tsconfig.json
COPY tsconfig.base.json ./

COPY construct-ui ./construct-ui

WORKDIR /app/construct-ui
RUN pnpm run build

# ═══════════════════════════════════════════════════════════════════════════
# Production stage - Nginx
# ═══════════════════════════════════════════════════════════════════════════

FROM nginx:alpine AS production

COPY construct-ui/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/construct-ui/dist /usr/share/nginx/html

# Add non-root user
RUN adduser -D -g '' appuser && \
    chown -R appuser:appuser /usr/share/nginx/html && \
    chown -R appuser:appuser /var/cache/nginx && \
    chown -R appuser:appuser /var/log/nginx && \
    touch /var/run/nginx.pid && \
    chown -R appuser:appuser /var/run/nginx.pid

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
