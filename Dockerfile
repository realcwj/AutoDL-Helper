# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

ARG CHANNEL=stable
ARG ALPHA_SEQ=1
ARG BUILD_SHA=

COPY package.json ./
COPY scripts ./scripts
COPY src ./src

RUN node scripts/build.mjs --target=web --channel="${CHANNEL}" --alpha-seq="${ALPHA_SEQ}" --sha="${BUILD_SHA}" --check \
 && node scripts/build.mjs --target=server-core --channel="${CHANNEL}" --alpha-seq="${ALPHA_SEQ}" --sha="${BUILD_SHA}" --check

FROM node:22-alpine AS runtime
WORKDIR /app

LABEL org.opencontainers.image.source="https://github.com/realcwj/AutoDL-Helper"
LABEL org.opencontainers.image.description="AutoDL Helper Web UI and Streamable HTTP MCP server"
LABEL org.opencontainers.image.licenses="LicenseRef-MITNC-1.1"

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=11451 \
    DATA_DIR=/data

RUN apk add --no-cache su-exec

COPY package.json ./
COPY --from=builder /app/dist/web ./dist/web
COPY --from=builder /app/dist/server ./dist/server
COPY src/server ./src/server
COPY data/gpu-ranking.json ./data/gpu-ranking.json
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /data && chown -R node:node /app /data && chmod 700 /data

EXPOSE 11451
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||11451)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "src/server/index.js"]
