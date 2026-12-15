import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Store } from '../src/db';

/**
 * The two historical accounts, in one spelling.
 *
 * A deployment names them in `.env` (`SEED_ADMIN_EMAIL`, `SEED_MEMBER_EMAIL`);
 * with nothing named, bootstrap uses the documented placeholders whose addresses
 * this file asserts. The member's address was once typed with a different
 * spelling, and a world bootstrapped from that spelling holds an account whose
 * address is not the one the project says it is — the same person, unreachable
 * under their documented name, and a second account waiting to be created the
 * first time bootstrap runs on a corrected build.
 *
 * So there are two rules here, and this file is the test of both:
 *
 * 1. **Bootstrap creates exactly these two addresses**, spelled exactly this
 *    way, and creates no account at the old one.
 * 2. **A row that already carries the old address is adopted, not duplicated**:
 *    it is renamed in place, keeping its id, its password hash, its role and its
 *    status, so the person is the same person under the name the project uses —
 *    including the world membership that points at that id.
 *
 * Written first, against the code that had no adoption step (cases 3 and 5
 * failed, the rest passed), so that the fix is proven rather than assumed.
 */

const ADMIN = 'owner@example.com';
const MEMBER = 'member@example.com';
const LEGACY_MEMBER = 'member.legacy@example.com';

const dirs: string[] = [];

/** An empty seed file: `readSeedHashes` on an empty path reads nothing, so the
 * tests that are not about seeds cannot be reached by a leftover env var. */
const NO_SEEDS = '';

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ais-seed-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface AccountRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: string;
  status: string;
  must_change_password: number;
  is_master: number;
  created_at: number;
}

function accounts(store: Store): AccountRow[] {
  return store.db.prepare('SELECT * FROM users ORDER BY id').all() as unknown as AccountRow[];
}

function byEmail(store: Store, email: string): AccountRow | undefined {
  return accounts(store).find((row) => row.email.toLowerCase() === email.toLowerCase());
}

/** Put a database back in time: the member's row carries the old `.com`. */
function ageMemberToLegacy(dbFile: string): { id: string; hash: string } {
  const before = new Store(dbFile, NO_SEEDS);
  const member = byEmail(before, MEMBER)!;
  const hash = 'scrypt$c2FsdA$aGFzaA';
  before.db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?')
    .run(LEGACY_MEMBER, hash, member.id);
  before.db.close();
  return { id: member.id, hash };
}

describe('the two historical accounts', () => {
  it('are created under the addresses the project names', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    const rows = accounts(store);

    expect(rows.map((row) => row.email).sort()).toEqual([ADMIN, MEMBER].sort());
    expect(byEmail(store, ADMIN)).toMatchObject({ role: 'admin', status: 'active' });
    expect(byEmail(store, MEMBER)).toMatchObject({ role: 'user', status: 'active' });
    // Both start with the forced onboarding of the constitution.
    expect(rows.every((row) => row.must_change_password === 1)).toBe(true);
    store.db.close();
  });

  it('create no account at the old address', () => {
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    expect(byEmail(store, LEGACY_MEMBER)).toBeUndefined();
    store.db.close();
  });

  it('adopt a legacy row instead of creating a second account', () => {
    const dbFile = join(tempDir(), 'world.db');
    const legacy = ageMemberToLegacy(dbFile);

    const store = new Store(dbFile, NO_SEEDS);
    const rows = accounts(store);

    expect(rows).toHaveLength(2);
    const member = byEmail(store, MEMBER)!;
    // The same account: same id, same secret, same role, same status.
    expect(member.id).toBe(legacy.id);
    expect(member.password_hash).toBe(legacy.hash);
    expect(member.role).toBe('user');
    expect(member.status).toBe('active');
    expect(byEmail(store, LEGACY_MEMBER)).toBeUndefined();

    // And the world it was a member of still reaches it.
    const access = store.db.prepare('SELECT user_id FROM world_access WHERE world_id = ?').all('society') as unknown as Array<{ user_id: string }>;
    expect(access.map((row) => row.user_id)).toContain(legacy.id);
    store.db.close();
  });

  it('leave a second account alone when the current address already exists', () => {
    const dbFile = join(tempDir(), 'world.db');
    const first = new Store(dbFile, NO_SEEDS);
    first.db.prepare(`
      INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at)
      VALUES (?, ?, ?, ?, 'user', 'pending', 1, 0, ?)
    `).run('u_legacy_other', LEGACY_MEMBER, 'Someone else', 'scrypt$x$y', Date.now());
    first.db.close();

    const store = new Store(dbFile, NO_SEEDS);
    // Adoption never deletes an account: the current row keeps its name and the
    // other row keeps its own, because only one of them is the historical id.
    expect(store.getUserByEmail(MEMBER)).not.toBeNull();
    expect(store.getUserByEmail(LEGACY_MEMBER)).not.toBeNull();
    store.db.close();
  });

  it('take their password hash from the seed file, flat or wrapped', () => {
    const flat = join(tempDir(), 'flat.seed.json');
    writeFileSync(flat, JSON.stringify({ [MEMBER]: 'scrypt$ZmxhdA$aGFzaA' }));
    const one = new Store(join(tempDir(), 'world.db'), flat);
    expect(byEmail(one, MEMBER)!.password_hash).toBe('scrypt$ZmxhdA$aGFzaA');
    one.db.close();

    const wrapped = join(tempDir(), 'wrapped.seed.json');
    writeFileSync(wrapped, JSON.stringify({ users: { [MEMBER]: 'scrypt$d3JhcHBlZA$aGFzaA' } }));
    const two = new Store(join(tempDir(), 'world.db'), wrapped);
    expect(byEmail(two, MEMBER)!.password_hash).toBe('scrypt$d3JhcHBlZA$aGFzaA');
    two.db.close();
  });

  it('are not touched by a second bootstrap', () => {
    const dbFile = join(tempDir(), 'world.db');
    const first = new Store(dbFile, NO_SEEDS);
    const before = accounts(first);
    first.db.close();

    const second = new Store(dbFile, NO_SEEDS);
    expect(accounts(second)).toEqual(before);
    second.db.close();
  });
});

/**
 * Who the two accounts are is configuration, and the plain repository ships
 * placeholders. The rule that follows from it: the placeholders are a *first
 * boot* default, never an account added to a world that already has people —
 * otherwise a deployment that named its own two accounts would hand a second,
 * password-`default` pair to nobody on its next restart, with membership of the
 * world attached.
 */
describe('the placeholder accounts', () => {
  const saved = { ...process.env };

  afterEach(() => {
    for (const key of ['SEED_ADMIN_EMAIL', 'SEED_ADMIN_NAME', 'SEED_MEMBER_EMAIL', 'SEED_MEMBER_NAME']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  const named = { 'SEED_ADMIN_EMAIL': 'chief@example.test', 'SEED_ADMIN_NAME': 'Chief', 'SEED_MEMBER_EMAIL': 'kin@example.test', 'SEED_MEMBER_NAME': 'Kin' };

  function setUp(): void {
    for (const [key, value] of Object.entries(named)) process.env[key] = value;
  }

  function tearDown(): void {
    for (const key of Object.keys(named)) delete process.env[key];
  }

  it('are what a fresh database gets when the deployment names nobody', () => {
    tearDown();
    const store = new Store(join(tempDir(), 'world.db'), NO_SEEDS);
    expect(accounts(store).map((row) => row.email).sort()).toEqual([ADMIN, MEMBER].sort());
    store.db.close();
  });

  it('are not added to a world that already holds the accounts its deployment named', () => {
    setUp();
    const dbFile = join(tempDir(), 'world.db');
    const first = new Store(dbFile, NO_SEEDS);
    expect(accounts(first).map((row) => row.email).sort()).toEqual(['chief@example.test', 'kin@example.test']);
    expect(byEmail(first, 'chief@example.test')).toMatchObject({ role: 'admin', is_master: 1 });
    first.db.close();

    // A later boot with the plain repository and nothing named.
    tearDown();
    const second = new Store(dbFile, NO_SEEDS);
    expect(accounts(second).map((row) => row.email).sort()).toEqual(['chief@example.test', 'kin@example.test']);
    expect(byEmail(second, ADMIN)).toBeUndefined();
    expect(byEmail(second, MEMBER)).toBeUndefined();
    // And the master flag of the real account survives the boot that named nobody.
    expect(byEmail(second, 'chief@example.test')).toMatchObject({ is_master: 1 });
    second.db.close();
  });
});
