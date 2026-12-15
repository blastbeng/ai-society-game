import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer, worldPaths, type ServerContext } from './app';
import { DEBRIS_RULE } from './db';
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

/**
 * Say once, at boot, if the world holds an account it did not create.
 *
 * A row with no creation time, or an address in a reserved TLD, is not a person:
 * it is what a harness, a fixture or a migration wrote when it opened a world it
 * should not have (one was found in the live database on 2026-12-15). The report
 * is one line, it changes nothing, and Admin → Diagnostics serves the same list
 * to the administrator of the world. It is a warning, not a refusal: a world with
 * a stray row is still the world its people are living in.
 */
function reportDebris(store: ServerContext['store'], log: ServerContext['app']['log']): void {
  const debris = store.debrisAccounts();
  if (debris.length === 0) return;
  const rows = debris.map((a) => `${a.id} <${a.email}> (${a.reasons.join(', ')})`).join('; ');
  log.warn(`[store] ${debris.length} account(s) this world did not create: ${rows} — ${DEBRIS_RULE}`);
}

async function main(): Promise<void> {
  await restoreIfNeeded();
  const server = await createServer();
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '0.0.0.0';
  reportDebris(server.store, server.app.log);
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
