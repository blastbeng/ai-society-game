import { execFileSync } from 'node:child_process';
import { createWriteStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * A cold boot must fit in the memory the deployment gives it.
 *
 * On 2026-12-07 the deploy host spent six hours in a restart loop: every boot
 * began the restore, unpacked the world with `gunzipSync(readFileSync(...))`,
 * was killed with the archive and its contents both in the heap, and started
 * again. The world is hundreds of megabytes, so the peak of that unpack was the
 * peak of the boot, and the fix is only worth anything if it is measured rather
 * than asserted in a comment.
 *
 * The measurement runs in its own process on purpose: `VmHWM` is a high-water
 * mark that never falls, so a shared test process would already be above the
 * line before this file ran. A child starts clean, unpacks a world far larger
 * than any sane heap, and reports the mark it reached.
 */

const WORLD_MB = 384;
const MARGIN_MB = 64;

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A gzipped world of `mb` megabytes, written through a stream like the real one. */
async function gzippedWorld(file: string, mb: number): Promise<void> {
  const chunk = Buffer.alloc(1024 * 1024);
  const source = Readable.from((function* () {
    for (let i = 0; i < mb; i += 1) yield chunk;
  })());
  await pipeline(source, createGzip({ level: 1 }), createWriteStream(file));
}

describe('a restore costs the same memory whatever the world weighs', () => {
  it('unpacks a world far larger than the heap it is given', { timeout: 180_000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ais-restore-'));
    dirs.push(dir);
    const gz = join(dir, 'world.db.gz');
    const out = join(dir, 'world.db');
    const report = join(dir, 'report.json');
    await gzippedWorld(gz, WORLD_MB);

    // The child imports the real module, so what is measured is the shipped
    // restore and not a copy of it written to pass this test.
    const module = JSON.stringify(join(process.cwd(), 'apps/server/src/backup.ts'));
    const script = join(dir, 'unpack.ts');
    writeFileSync(script, `
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { gunzipFile } from ${module};

function mark(): number {
  const status = readFileSync('/proc/self/status', 'utf8');
  const found = /VmHWM:\\s+(\\d+) kB/.exec(status);
  return found ? Number(found[1]) * 1024 : 0;
}

async function main(): Promise<void> {
  const [gz, out, report] = process.argv.slice(2);
  const before = mark();
  await gunzipFile(gz, out);
  const after = mark();
  writeFileSync(report, JSON.stringify({ before, after, size: statSync(out).size }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`);

    execFileSync(process.execPath, ['--import', 'tsx', script, gz, out, report], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 150_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const written = JSON.parse(readFileSync(report, 'utf8')) as { before: number; after: number; size: number };
    expect(written.size).toBe(WORLD_MB * 1024 * 1024);
    const growth = (written.after - written.before) / (1024 * 1024);
    expect(growth).toBeLessThan(MARGIN_MB);
  });
});
