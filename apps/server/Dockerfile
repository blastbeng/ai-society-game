# The server is a single esbuild bundle: no node_modules in the image.
FROM node:22-bookworm-slim
WORKDIR /app
COPY apps/server/dist/server.cjs ./server.cjs
ENV NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "server.cjs"]
