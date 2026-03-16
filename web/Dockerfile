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

# Copy workspace configuration
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/canvas/web/package.json ./packages/canvas/web/
COPY packages/canvas/web/library/package.json ./packages/canvas/web/library/

# Install dependencies
# TODO: Commit and push pnpm.lock files!!!
RUN pnpm install --no-frozen-lockfile

# ═══════════════════════════════════════════════════════════════════════════
# Build stage
# ═══════════════════════════════════════════════════════════════════════════

FROM dependencies AS build

# Build-time configuration for base path (used by Vite)
ARG VITE_BASE_PATH=/riai/canvas-web
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
RUN echo "VITE_BASE_PATH=${VITE_BASE_PATH}"

# Copy source code
COPY packages/canvas/web/library ./packages/canvas/web/library
COPY packages/canvas/web ./packages/canvas/web
COPY tsconfig.base.json ./

# Build the shared canvas-core first
WORKDIR /app/packages/canvas/web/library
RUN pnpm run build

# Build the web application
WORKDIR /app/packages/canvas/web
RUN pnpm run build

# ═══════════════════════════════════════════════════════════════════════════
# Production stage - Nginx
# ═══════════════════════════════════════════════════════════════════════════

FROM nginx:alpine AS production

# Copy custom nginx configuration
COPY packages/canvas/web/nginx.conf /etc/nginx/conf.d/default.conf

# Copy built assets from build stage
COPY --from=build /app/packages/canvas/web/dist /usr/share/nginx/html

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

