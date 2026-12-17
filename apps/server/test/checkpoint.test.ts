import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { newPolicy } from '@ais/policy';
import { Store } from '../src/db';

/** An empty seed file: the tests that are not about seeds cannot be reached by a leftover env var. */
const NO_SEEDS = '';
const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ais-checkpoint-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the training journal keeps per-body rollbacks as witnesses (S5)', () => {
  it('records rollback rows with whose policy, why, the batch, the learning rate and the hashes', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    const worldId = 'world-1';
    const bodyId = 'body-a';
    const tick = 60;
    const reason = 'non-finite';
    const lr = 0.05;
    const batch = ['body-a|0|0', 'body-a|1|1'];
    const before = newPolicy(1).hash;
    const after = before;

    store.recordPolicyStep(worldId, tick, 4, 32, 0.2, before, after);
    store.recordPolicyRollback(worldId, bodyId, tick, reason, lr, batch, before, after);

    const rows = store.listPolicySteps(worldId, 100);
    expect(rows).toHaveLength(2);
    const [newest, older] = rows;
    expect(newest.kind).toBe('rollback');
    expect(newest.steps).toBe(0);
    expect(newest.samples).toBe(batch.length);
    expect(newest.advantage).toBe(0);
    expect(newest.body_id).toBe(bodyId);
    expect(newest.reason).toBe(reason);
    expect(newest.batch).toBe(JSON.stringify(batch));
    expect(newest.lr).toBe(lr);
    expect(newest.hash_before).toBe(before);
    expect(newest.hash_after).toBe(after);

    expect(older.kind).toBe('step');
    expect(older.steps).toBe(4);
    expect(older.samples).toBe(32);
    expect(older.body_id).toBeNull();
    expect(older.reason).toBeNull();
    expect(older.batch).toBeNull();
    expect(older.lr).toBeNull();
    store.close();
  });

  it('keeps the newest row first and separates worlds', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    const before = newPolicy(2).hash;
    store.recordPolicyStep('world-2', 10, 2, 16, 0.1, before, before);
    store.recordPolicyRollback('world-2', 'body-b', 10, 'non-finite', 0.01, ['body-b|0|0'], before, before);
    store.recordPolicyStep('world-2', 12, 6, 24, 0.3, before, before);
    store.recordPolicyRollback('world-2', 'body-b', 12, 'out-of-bounds', 0.02, ['body-b|1|1'], before, before);
    store.recordPolicyStep('world-3', 1, 1, 8, 0, before, before);

    const rows = store.listPolicySteps('world-2', 100);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.kind)).toEqual(['rollback', 'step', 'step', 'rollback']);
    expect(rows[0].tick).toBe(12);
    expect(rows[0].reason).toBe('out-of-bounds');
    expect(rows[1].tick).toBe(12);
    expect(rows[2].tick).toBe(10);
    expect(rows[3].reason).toBe('non-finite');
    expect(store.listPolicySteps('world-3', 100)).toHaveLength(1);
    store.close();
  });
});
