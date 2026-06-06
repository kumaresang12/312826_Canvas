# ═══════════════════════════════════════════════════════════════════════════
# Canvas Shell - React/TypeScript Frontend
# ═══════════════════════════════════════════════════════════════════════════

FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ═══════════════════════════════════════════════════════════════════════════
# Dependencies stage
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS dependencies

COPY package.json pnpm-workspace.yaml ./
COPY packages/shell-contracts/package.json ./packages/shell-contracts/
COPY packages/reusable-components/package.json ./packages/reusable-components/
COPY packages/canvas-webcore/package.json ./packages/canvas-webcore/
COPY packages/ump-brief/package.json ./packages/ump-brief/
COPY packages/canvas-core/package.json ./packages/canvas-core/
COPY packages/shell/package.json ./packages/shell/

RUN pnpm install --no-frozen-lockfile

# ═══════════════════════════════════════════════════════════════════════════
# Build stage
# ═══════════════════════════════════════════════════════════════════════════

FROM dependencies AS build

ARG VITE_BASE_PATH=/riai/canvas-web
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
RUN echo "VITE_BASE_PATH=${VITE_BASE_PATH}"

COPY packages ./packages
COPY tsconfig.base.json ./

WORKDIR /app/packages/shell-contracts
RUN pnpm run build

WORKDIR /app/packages/reusable-components
RUN pnpm run build

WORKDIR /app/packages/canvas-webcore
RUN pnpm run build

WORKDIR /app/packages/ump-brief
RUN pnpm run build

WORKDIR /app/packages/canvas-core
RUN pnpm run build

WORKDIR /app/packages/shell
RUN rm -rf public/vs && cp -R node_modules/monaco-editor/min/vs public/vs
RUN pnpm run build

# ═══════════════════════════════════════════════════════════════════════════
# Production stage - Nginx
# ═══════════════════════════════════════════════════════════════════════════

FROM nginx:alpine AS production

COPY packages/shell/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/packages/shell/dist /usr/share/nginx/html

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
