# ═══════════════════════════════════════════════════════════════════════════
# Construct UI - React/TypeScript Frontend (Canvas Shell + Plugins)
#
# Docker context: repo root (312826_Canvas/). @riai/canvas-* are installed from AWS
# CodeArtifact (see construct-ui/.npmrc); the legacy web/ source is still resolved at Vite
# build time via path aliases, so web/ must be present in the build context.
#
# ⚠️ CI: the `pnpm install` below needs CodeArtifact auth for @riai/canvas-*. The build must
# run `aws codeartifact login`/inject a token (e.g. a Docker build secret) before install —
# wire this in the reusable build workflow (312826_ci-cd). Without it, @riai/* fetch 401s.
# ═══════════════════════════════════════════════════════════════════════════

FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ═══════════════════════════════════════════════════════════════════════════
# Dependencies stage
#
# construct-ui is a member of the root pnpm workspace (pnpm-workspace.yaml lists
# "construct-ui", "construct-ui/packages/*"). A single pnpm install at the workspace root
# installs deps for all members; @riai/canvas-* come from CodeArtifact (needs auth — see above).
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS dependencies

COPY .npmrc package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY web/package.json ./web/
COPY web/library/package.json ./web/library/
COPY construct-ui/.npmrc construct-ui/package.json ./construct-ui/
COPY construct-ui/packages/legacy/package.json ./construct-ui/packages/legacy/

RUN pnpm install --frozen-lockfile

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
