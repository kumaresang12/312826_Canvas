# Canvas Web - React/TypeScript Frontend
#
# Docker context: repo root (312826_Canvas/).
# @riai/canvas-federation is installed from AWS CodeArtifact.
# The reusable build workflow passes the resulting ~/.npmrc as a Docker
# secret (`secret-files: npmrc`) mounted during the install stage.

FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

FROM base AS dependencies

COPY .npmrc package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY web/package.json ./web/
COPY web/library/package.json ./web/library/

RUN --mount=type=secret,id=npmrc \
    if [ -f /run/secrets/npmrc ]; then cat /run/secrets/npmrc >> .npmrc; fi && \
    pnpm install --frozen-lockfile

FROM dependencies AS build

ARG VITE_BASE_PATH=/riai/canvas-web
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
ENV NODE_OPTIONS=--max-old-space-size=4096

COPY tsconfig.base.json ./
COPY web ./web

WORKDIR /app/web
RUN pnpm run build

FROM nginx:alpine AS production

COPY web/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/web/dist /usr/share/nginx/html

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
