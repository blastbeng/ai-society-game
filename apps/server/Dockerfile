# The server is a single esbuild bundle: no node_modules in the image.
FROM node:22-bookworm-slim
# A CA bundle. `node:*-slim` ships none at the system path, and Node carries its
# own store — so everything Node does over TLS works and everything else does not.
# `rclone` uses the system store: the first real upload of the world failed with
# `x509: certificate signed by unknown authority` while `fetch()` from the same
# container answered happily. Found on the deploy host, 2026-11-27.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
# The durable copy of the world is a snapshot this process uploads (`backup.ts`).
# `rclone` therefore lives *in* the server image: a second container would be a
# second thing to keep alive, and a sidecar that dies quietly would stop the
# backups of a world that looks healthy from the outside.
COPY --from=rclone/rclone:latest /usr/local/bin/rclone /usr/local/bin/rclone
WORKDIR /app
COPY apps/server/dist/server.cjs ./server.cjs
ENV NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "server.cjs"]
