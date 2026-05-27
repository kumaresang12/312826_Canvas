FROM node:22-alpine AS base

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

FROM base AS dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY microsite/package.json ./microsite/

RUN pnpm install --frozen-lockfile

FROM dependencies AS build

ARG VITE_BASE_PATH=/riai/microsite
ENV VITE_BASE_PATH=${VITE_BASE_PATH}

COPY microsite ./microsite
COPY tsconfig.base.json ./

WORKDIR /app/microsite
RUN pnpm run build

FROM nginx:alpine AS production

COPY microsite/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/microsite/dist /usr/share/nginx/html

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
