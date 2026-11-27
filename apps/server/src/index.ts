import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer, worldPaths } from './app';
import { Backup, backupOptions } from './backup';

/**
 * Bring the world back before anything opens it.
 *
 * On the hybrid deployment the live database is in RAM, so a cold boot starts
 * with an empty directory and the only world that exists is the one in the
 * cloud. If nothing can be restored the process **refuses to start**: a server
 * that invents an empty world because the download failed would overwrite the
 * good copy on its first snapshot, and the loss would be permanent. Failing here
 * is loud, supervisor-visible and recoverable; starting is not.
 */
async function restoreIfNeeded(): Promise<void> {
  const paths = worldPaths();
  const opts = backupOptions(dirname(paths.dbFile));
  if (!opts.remote || existsSync(paths.dbFile)) return;
  const restored = await new Backup({ ...opts, log: (line) => console.error(line) }).restore();
  console.log(`[backup] world restored from ${restored.from}: ${restored.file}`);
}

async function main(): Promise<void> {
  await restoreIfNeeded();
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
