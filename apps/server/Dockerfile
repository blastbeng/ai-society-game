# The server is a single esbuild bundle: no node_modules in the image.
FROM node:22-bookworm-slim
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
