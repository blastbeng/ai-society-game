import { createServer } from './app';

async function main(): Promise<void> {
  const server = await createServer();
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '0.0.0.0';
  const stop = server.startTicker();
  await server.app.listen({ port, host });
  server.app.log.info(`world server listening on ${host}:${port}`);

  let closing = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (closing) return;
    closing = true;
    server.app.log.info(`shutting down (${signal})`);
    stop();
    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
