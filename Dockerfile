# Wisko Vendure (server + worker + dashboard), deployed by Dokploy.
# Mirrors the old CI: bun installs from bun.lock, `bun run build`, then `vendure start all`.
FROM oven/bun:1.3.13 AS bun

FROM node:24-bookworm-slim
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /usr/src/app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# Uploaded assets live here; mount a volume on it so they survive redeploys.
RUN mkdir -p static/assets
VOLUME ["/usr/src/app/static/assets"]

ENV PORT=10020
EXPOSE 10020
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=5 \
    CMD curl -fsS http://localhost:${PORT}/health || exit 1

CMD ["node_modules/.bin/vendure", "start", "all"]
