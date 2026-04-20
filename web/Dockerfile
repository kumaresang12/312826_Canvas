# ═══════════════════════════════════════════════════════════════════════════
# Canvas Web - React/TypeScript Frontend
# ═══════════════════════════════════════════════════════════════════════════

FROM node:22-alpine AS base

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# ═══════════════════════════════════════════════════════════════════════════
# Dependencies stage
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS dependencies

COPY package.json pnpm-workspace.yaml ./
COPY web/package.json ./web/
COPY web/library/package.json ./web/library/


# After you commit pnpm-lock.yaml at the repo root, add:
#   COPY pnpm-lock.yaml ./
# and switch this line to: pnpm install --frozen-lockfile
RUN pnpm install --no-frozen-lockfile

# ═══════════════════════════════════════════════════════════════════════════
# Build stage
# ═══════════════════════════════════════════════════════════════════════════

FROM dependencies AS build

ARG VITE_BASE_PATH=/riai/canvas-web
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
RUN echo "VITE_BASE_PATH=${VITE_BASE_PATH}"

COPY web/library ./web/library
COPY web ./web
COPY tsconfig.base.json ./

WORKDIR /app/web/library
RUN pnpm run build

WORKDIR /app/web
RUN rm -rf public/vs && cp -R node_modules/monaco-editor/min/vs public/vs
RUN pnpm run build

# ═══════════════════════════════════════════════════════════════════════════
# Production stage - Nginx
# ═══════════════════════════════════════════════════════════════════════════

FROM nginx:alpine AS production

COPY web/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/web/dist /usr/share/nginx/html

# Add non-root user
RUN adduser -D -g '' appuser && \
    chown -R appuser:appuser /usr/share/nginx/html && \
    chown -R appuser:appuser /var/cache/nginx && \
    chown -R appuser:appuser /var/log/nginx && \
    touch /var/run/nginx.pid && \
    chown -R appuser:appuser /var/run/nginx.pid

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
