#!/usr/bin/env node
/**
 * The chronicle read backwards, by a real hand on a real session.
 *
 * A chronicle that only answers "the last screenful" is not a chronicle: the
 * record is the `events` table and it is never cut, so the reader must be able to
 * walk it from the newest row to the first one, and a filter must be answered by
 * the whole record and not by whatever happened to be loaded. This harness proves
 * that from the only place a player has — the browser:
 *
 *   1. the drawer opens on a page, and the number beside the list is the record's
 *      own length and not the number of rows on screen;
 *   2. the cursor delivers a genuinely older page: no row appears twice, the list
 *      stays newest-first, and every row the screen shows is in the record;
 *   3. walking the cursor to the end reaches every row the record holds, so a page
 *      is a *view* and nothing is unreachable;
 *   4. a filter is a question for the record: choosing a kind shows only that kind
 *      and its count is the record's own count of that kind.
 *
 * Row identity is read from `data-id` (the record's own id), so no assertion here
 * depends on a sentence that is translated.
 *
 * The world it runs on is the world the left hand built: `--url` plus
 * `--login email:password` against a running server, or no arguments at all, which
 * boots a scratch world (its own database in a temp directory, run from the current
 * source, never the owner's world), signs in as its bootstrap admin with the
 * documented bootstrap password, walks the forced onboarding once with a password
 * this run invented, and points a dev web at it. Never `?preview=1`: a preview page
 * loads no state, so a drawer on it proves nothing about a session.
 *
 * Before any of that the world is left alone until it has written `--min-events`
 * rows on its own — the idle run: login, onboarding and the observation clock are
 * the only calls made, nothing is injected and no inhabitant is pushed. A chronicle
 * that has not grown past one page cannot prove pagination.
 *
 *   node scripts/chronicle-check.mjs
 *   node scripts/chronicle-check.mjs --url http://127.0.0.1:5173 --login email:password
 *   node scripts/chronicle-check.mjs --url http://192.0.2.10:18090 --login email:password
 *
 * Exit code 1 on a page that cannot be walked back, a row shown twice, a count that
 * is the page's and not the record's, a filter that answers the screen, an idle run
 * that produced nothing, or a console/page error.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
// A world the harness may read is a world it made (`scripts/lib/harness-world.mjs`).
import { ownWorldDir, scratchEnv, assertOwnDb } from './lib/harness-world.mjs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return false;
  const next = args[i + 1];
  return next === undefined || next.startsWith('--') ? true : next !== 'false';
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(opt('out-dir', join(root, 'docs/verification')));
const loginArg = opt('login', null);
// How much history the world must have written by itself before the drawer is
// worth reading: two pages, so that the cursor has something to walk.
const minEvents = Number(opt('min-events', 130));
// Seconds the idle run may take. The engine caps how much a tick may live, so a
// few days of the band are minutes of the harness; progress is printed so a long
// wait is not mistaken for a hang.
const idleBudgetMs = Number(opt('idle-budget', 900)) * 1000;
const noShots = flag('no-shots');
/** Rows the world may write while the harness measures a count. The band does not
 *  stop for a measurement, so a number read twice on a live world is allowed to
 *  have grown between the two reads — never shrunk, because a page deletes nothing. */
const DRIFT = Number(opt('drift', 12));

const failures = [];
const fail = (msg) => { failures.push(msg); process.stderr.write(`FAIL: ${msg}\n`); };
const note = (msg) => process.stderr.write(`[chronicle-check] ${msg}\n`);

let scratch = null;
let browser = null;
const contexts = [];

/** Let go of the pages before the browser, so a run ends when its work is done. */
async function release() {
  for (const context of contexts) await context.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  if (scratch) stopScratch(scratch);
}

main()
  .then(async (report) => {
    await release();
    for (const line of report.consoleErrors.slice(0, 8)) fail(`console: ${line}`);
    for (const line of report.pageErrors.slice(0, 8)) fail(`pageerror: ${line}`);
    report.ok = failures.length === 0;
    if (failures.length) report.failures = failures;
    console.log(JSON.stringify(report, null, 1));
    process.exit(report.ok ? 0 : 1);
  })
  .catch(async (err) => {
    process.stderr.write(`${err?.stack || err}\n`);
    await release();
    process.exit(1);
  });

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (scratch) stopScratch(scratch);
    process.exit(signal === 'SIGINT' ? 130 : 143);
  });
}

/* ------------------------------------------------------------------- the run */

async function main() {
  const report = { url: opt('url', null), session: null, idleRun: null, shots: [], httpIssues: [], consoleErrors: [], pageErrors: [] };
  const errors = report.consoleErrors;
  const pageErrors = report.pageErrors;

  let url = report.url;
  let creds = null;
  let call = null;

  if (!url) {
    scratch = await bootScratch();
    url = `http://127.0.0.1:${scratch.webPort}/`;
    report.url = url;
    report.session = 'scratch world: its own temp database, its own dev web, run from the current source';
    call = makeCall(`127.0.0.1:${scratch.apiPort}`);
    await enterScratch(scratch, call);
    creds = { email: scratch.email, password: scratch.password, cookies: call.cookies() };
  } else {
    if (!loginArg) throw new Error('--url needs --login email:password: a drawer on a preview page proves nothing');
    const u = new URL(url);
    const [email, password] = loginArg.split(':');
    call = makeCall(`${u.hostname}:${u.port || 80}`);
    creds = await signIn(email, password, call);
    report.session = `signed in through the API on ${u.host}`;
  }

  /* The idle run: the band writes its own history and nothing else is asked of it. */

  const apiList = async (qs = '') => {
    const res = await call(`/api/chronicle?limit=1${qs}`);
    if (!res.ok) throw new Error(`/api/chronicle → HTTP ${res.status}`);
    return res.json();
  };
  const worldClock = async () => {
    const res = await call('/api/public/world');
    if (!res.ok) throw new Error(`/api/public/world → HTTP ${res.status}`);
    return res.json();
  };

  const start = await apiList();
  const startTick = (await worldClock()).tick || 0;
  let events = start.total;
  let tick = startTick;
  const idleStart = Date.now();
  let clockActs = 0;
  while (events < minEvents && Date.now() - idleStart < idleBudgetMs) {
    // The only act allowed here is the observation clock: nothing is injected,
    // nothing is scripted, no inhabitant is pushed. The band is left alone, faster.
    const rung = Math.min(256, Math.max(1, Math.round((minEvents - events) * 6)));
    await call('/api/world/speed', { speed: rung, paused: false });
    clockActs += 1;
    await new Promise((r) => setTimeout(r, 2000));
    events = (await apiList()).total;
    tick = (await worldClock()).tick || 0;
    note(`idle run: ${events} rows after ${((tick - startTick) / 1440).toFixed(1)} days of the band`);
  }
  await call('/api/world/speed', { speed: 1, paused: false });
  const idleDays = (tick - startTick) / 1440;
  note(`idle run: ${start.total} → ${events} rows in ${idleDays.toFixed(2)} simulated days, ${clockActs} clock adjustments, no player action`);
  if (events <= start.total + 1) fail(`the chronicle did not grow on its own (${start.total} → ${events})`);
  if (events < minEvents) fail(`the idle run did not reach ${minEvents} rows (${events}): pagination needs more than one page`);
  report.idleRun = {
    days: Number(idleDays.toFixed(2)),
    eventsFrom: start.total,
    eventsTo: events,
    playerActions: 0,
    seconds: Math.round((Date.now() - idleStart) / 1000),
  };

  /* The browser, which is the only place a player has. */

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const page = await openGame({ viewport: { width: 1600, height: 1000 }, hasTouch: true }, url, creds, report);

  const domRows = () => page.evaluate(() => [...document.querySelectorAll('.drawer .event[data-id]')].map((el) => ({
    id: Number(el.dataset.id),
    kind: el.querySelector('.event-dot')?.dataset.kind ?? null,
  })));
  const pillText = () => page.evaluate(() => document.querySelector('.drawer .count-pill')?.textContent ?? '');
  const pillNumbers = async () => ((await pillText()).match(/\d+/g) || []).map(Number);

  await page.getByRole('button', { name: /^(chronicle|cronaca)$/i }).first().click({ timeout: 30_000 });
  await page.waitForSelector('.drawer', { timeout: 30_000 });
  await page.waitForSelector('.drawer .event[data-id]', { timeout: 30_000 });
  await page.waitForTimeout(600);

  /* 1. the drawer answers a page, and the count beside it is the record's length. */

  const head = await page.evaluate(async () => (await fetch('/api/chronicle')).json());
  const shown0 = await domRows();
  if (shown0.length !== head.events.length) {
    fail(`the screen shows ${shown0.length} rows and the API answered a page of ${head.events.length}`);
  }
  const pill0 = await pillNumbers();
  if (pill0.length !== 2) fail(`the count beside the list is not "shown of total": "${await pillText()}"`);
  else {
    if (pill0[0] !== shown0.length) fail(`the count's first number (${pill0[0]}) is not the rows on screen (${shown0.length})`);
    if (Math.abs(pill0[1] - head.total) > DRIFT) fail(`the count's second number (${pill0[1]}) is not the record's own length (${head.total})`);
  }
  if (head.events.length >= head.total) fail(`the head page is the whole record (${head.events.length}/${head.total}) — nothing to walk back to`);
  report.page1 = { rows: shown0.length, total: head.total, hasMore: head.hasMore };

  /* 3. the whole record is reachable by walking the cursor backwards. */

  const walk = [];
  let cursor = null;
  let guard = 0;
  while (guard < 200) {
    const qs = new URLSearchParams({ limit: '200' });
    if (cursor !== null) qs.set('before', String(cursor));
    const pg = await page.evaluate(async (q) => (await fetch(`/api/chronicle?${q}`)).json(), qs.toString());
    if (!pg.events.length) break;
    walk.push(...pg.events.map((e) => e.id));
    guard += 1;
    if (!pg.hasMore) break;
    cursor = pg.events[pg.events.length - 1].id;
  }
  if (Math.abs(walk.length - head.total) > DRIFT) fail(`walking the cursor reached ${walk.length} rows of a record the API says holds ${head.total}`);
  if (new Set(walk).size !== walk.length) fail('the cursor repeated a row on the way back through the record');
  report.walk = { rows: walk.length, pages: guard, total: head.total };

  /* 2. the control on the screen delivers a genuinely older page. */

  const older = page.locator('.chronicle-more .chip');
  if (!(await older.count())) fail('no control to ask the record for the older rows, though the record holds more');
  else {
    const oldestHead = Math.min(...shown0.map((r) => r.id));
    await older.first().scrollIntoViewIfNeeded();
    await older.first().click();
    const expect = await page.evaluate(async (c) => (await fetch(`/api/chronicle?limit=100&before=${c}`)).json(), oldestHead);
    if (!expect.events.length) fail(`the cursor the screen handed back (${oldestHead}) answered no page`);
    else {
      const want = expect.events.map((e) => e.id);
      await page.waitForFunction(
        (ids) => [...document.querySelectorAll('.drawer .event[data-id]')].filter((el) => ids.includes(Number(el.dataset.id))).length === ids.length,
        want,
        { timeout: 30_000 },
      );
      const now = await domRows();
      if (new Set(now.map((r) => r.id)).size !== now.length) fail(`a row appears twice after the cursor answered (${now.length} rows)`);
      const descending = now.every((r, i) => i === 0 || now[i - 1].id > r.id);
      if (!descending) fail('the list is no longer newest-first after a page was appended');
      for (const id of want) if (!now.some((r) => r.id === id)) fail(`the cursor's row ${id} never reached the screen`);
      if (Math.min(...now.map((r) => r.id)) >= oldestHead) fail(`nothing older than ${oldestHead} reached the screen`);
      const pill2 = await pillNumbers();
      if (pill2.length === 2 && Math.abs(pill2[1] - head.total) > DRIFT) fail(`the record's own length moved under the reader by more than the world could write (${head.total} → ${pill2[1]})`);
      report.appended = { cursor: oldestHead, pageRows: want.length, screenRows: now.length };
    }
  }

  /* 4. a filter is a question for the record, not for the screen. */

  const select = page.locator('.drawer .filter-row select');
  if (!(await select.count())) fail('the drawer has no filter to answer');
  else {
    const options = await page.evaluate(() => [...document.querySelectorAll('.drawer .filter-row select option')].map((o) => o.value));
    const kind = options.find((v) => v && v !== 'all');
    if (!kind) fail(`the filter has no kind to choose (options: ${options.join(', ')}) — no second kind exists in this world`);
    else {
      await select.selectOption(kind);
      await page.waitForFunction(() => document.querySelectorAll('.drawer .event[data-id]').length > 0, null, { timeout: 30_000 });
      await page.waitForTimeout(500);
      const answered = await page.evaluate(async (k) => (await fetch(`/api/chronicle?limit=100&kind=${encodeURIComponent(k)}`)).json(), kind);
      const rows = await domRows();
      if (!rows.length) fail(`the filter "${kind}" emptied the drawer`);
      else if (rows.some((r) => r.kind !== kind)) fail(`the filter "${kind}" shows other kinds on screen (${[...new Set(rows.map((r) => r.kind))].join(', ')})`);
      const pill3 = await pillNumbers();
      if (pill3.length !== 2) fail(`the filtered drawer has no count beside the list: "${await pillText()}"`);
      else if (answered.total && Math.abs(pill3[1] - answered.total) > DRIFT) fail(`the filtered count reads ${pill3[1]} and the record's own count of "${kind}" is ${answered.total}`);
      else if (pill3[0] !== rows.length) fail(`the filtered count's first number (${pill3[0]}) is not the rows on screen (${rows.length})`);
      report.filter = { kind, recordTotal: answered.total, screenRows: rows.length };
    }
  }

  /* The shots the art gate keeps. */

  if (!noShots) {
    mkdirSync(outDir, { recursive: true });
    await page.evaluate(() => { const el = document.querySelector('.drawer-body'); if (el) el.scrollTop = 0; });
    await page.waitForTimeout(300);
    report.shots.push(await shoot(page, join(outDir, 's109-chronicle-1600.png')));

    // The same page on a phone: the layout is what is being checked, and one
    // WebGL page on a software rasteriser is already what this host can draw.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    report.shots.push(await shoot(page, join(outDir, 's109-chronicle-mobile-390.png')));
  }
  return report;
}

/* ----------------------------------------------------------------- the tools */

/**
 * Open the game the way a player does, in a viewport of the harness's choosing.
 *
 * The session this run made is handed to the context; if it did not travel, the
 * login form is on the screen and the harness fills it in, which is the same door
 * a player uses. Never `?preview=1`: a preview page loads no state and a drawer on
 * it proves nothing about a session.
 */
async function openGame(options, url, creds, report) {
  const context = await browser.newContext(options);
  contexts.push(context);
  await context.addInitScript(() => { try { localStorage.setItem('ais.tutorial', 'done'); } catch { /* private mode */ } });
  if (creds.cookies.length) await context.addCookies(creds.cookies);
  const page = await context.newPage();
  if (report) {
    page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => report.pageErrors.push(String(e?.message || e)));
    page.on('response', (r) => {
      // What the browser was answered, so a page that never mounts says why.
      if (r.url().includes('/api/') && !r.ok()) report.httpIssues.push(`${r.status()} ${new URL(r.url()).pathname}`);
    });
  }
  await page.goto(harnessUrl(url), { waitUntil: 'domcontentloaded', timeout: 120_000 });
  // The app is up when the rail is up (a session) or the login form is (not yet).
  const gate = '.rail-btn, input[type=email]';
  if (!(await page.waitForSelector(gate, { timeout: 90_000 }).then(() => true).catch(() => false))) {
    const dom = await page.evaluate(() => document.body.innerHTML.slice(0, 400));
    throw new Error(`the page never became the game at ${url} (cookies: ${creds.cookies.length}) — body: ${dom}`);
  }
  // The login screen is the same door a player uses.
  if (await page.locator('input[type=email]').count()) {
    if (!creds.email) throw new Error(`the page asks for a login and this run has no credentials for it: ${url}`);
    note('no session in this context: signing in through the login form');
    await page.fill('input[type=email]', creds.email);
    await page.fill('input[type=password]', creds.password);
    await page.press('input[type=password]', 'Enter');
    await page.waitForSelector('.rail-btn', { timeout: 120_000 });
  }
  return page;
}

/** `?harness=1` is how a built bundle hands the map's engine to a verification
 *  run (see `apps/web/src/ui/MapCanvas.tsx`); a dev server hands it anyway. */
function harnessUrl(url) {
  return `${url}${url.includes('?') ? '&' : '?'}harness=1`;
}

/** Ask the same API a browser asks, with the cookies of this run's session. */
function makeCall(authority) {
  const jar = new Map();
  const call = async (path, body) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(`http://${authority}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const at = pair.indexOf('=');
      if (at > 0) jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return res;
  };
  const host = authority.split(':')[0];
  call.cookies = () => [...jar].map(([name, value]) => ({ name, value, domain: host, path: '/' }));
  return call;
}

/** Sign in the way the product does: a login, and the onboarding when it is owed. */
async function signIn(email, password, call) {
  const res = await call('/api/auth/login', { email, password });
  if (!res.ok) throw new Error(`login: HTTP ${res.status} ${await res.text()}`);
  let current = password;
  const who = await call('/api/auth/me').then((r) => r.json()).catch(() => null);
  if (who?.user?.mustChangePassword) {
    // A password this run invented for a world it may read: the product's own rule
    // is that the first login changes it, and nothing here may be the owner's.
    current = `check-${Date.now()}-only`;
    const changed = await call('/api/auth/password', { currentPassword: password, newPassword: current });
    if (!changed.ok) throw new Error(`onboarding: HTTP ${changed.status} ${await changed.text()}`);
  }
  const worlds = await call('/api/worlds').then((r) => r.json()).catch(() => null);
  if (!worlds?.worlds?.length) throw new Error('the session owns no world to read');
  return { email, password: current, cookies: call.cookies() };
}

async function enterScratch(scratch, call) {
  const res = await call('/api/auth/login', { email: scratch.email, password: scratch.bootstrap });
  if (!res.ok) throw new Error(`scratch login: HTTP ${res.status}`);
  const changed = await call('/api/auth/password', { currentPassword: scratch.bootstrap, newPassword: scratch.password });
  if (!changed.ok) throw new Error(`scratch onboarding: HTTP ${changed.status} ${await changed.text()}`);
}

/**
 * A world the harness may read: its own database in a temp directory — never the
 * owner's — run from the current source the way a developer runs it, so what the
 * harness proves is the code it just read and not an older bundle. A real engine on
 * a real (empty) database, an ordinary admin session, an ordinary login.
 */
async function bootScratch() {
  const dir = ownWorldDir('ais-chronicle-check-');
  const apiPort = await freePort();
  const webPort = await freePort();
  // The world lives in that directory and nowhere else: `scratchEnv` forces the
  // three paths there and deletes whatever `DB_FILE`/`DATA_DIR` the shell had.
  const env = scratchEnv(dir, {
    APP_SECRET: 'scratch-world-for-verification-shots',
    PORT: String(apiPort),
    LOG_LEVEL: 'warn',
  });
  const serverLog = openSync(join(dir, 'server.log'), 'w');
  // Both children lead their own process group and are stopped by group: a run
  // that throws must not leave a server and a dev web holding memory on the host.
  const server = spawn(join(root, 'node_modules/.bin/tsx'), ['apps/server/src/index.ts'], {
    cwd: root, env, detached: true, stdio: ['ignore', serverLog, serverLog],
  });
  await waitHttp(`http://127.0.0.1:${apiPort}/api/health`, 90_000, () => `scratch server did not answer:\n${readFileSync(join(dir, 'server.log'), 'utf8').slice(-1500)}`);
  const webLog = openSync(join(dir, 'web.log'), 'w');
  // Vite directly, not `npm run dev`: npm would be the process killed while the
  // real dev server it started lived on.
  const web = spawn(join(root, 'node_modules/.bin/vite'), ['--port', String(webPort), '--strictPort', '--host', '127.0.0.1'], {
    cwd: join(root, 'apps/web'),
    env: { ...process.env, AIS_API: `http://127.0.0.1:${apiPort}` },
    detached: true,
    stdio: ['ignore', webLog, webLog],
  });
  await waitHttp(`http://127.0.0.1:${webPort}/`, 120_000, () => `dev web did not answer:\n${readFileSync(join(dir, 'web.log'), 'utf8').slice(-1500)}`);
  note(`scratch world in ${dir} (api ${apiPort}, web ${webPort})`);
  const email = await adminEmail(join(dir, 'world.db'));
  return { dir, apiPort, webPort, server, web, email, bootstrap: 'default', password: `check-${webPort}-only` };
}

function stopScratch(scratch) {
  for (const child of [scratch.web, scratch.server]) {
    if (!child || child.exitCode !== null) continue;
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try { child.kill('SIGTERM'); } catch { /* already gone */ }
    }
  }
}

function freePort() {
  return new Promise((ok, no) => {
    const srv = createServer();
    srv.once('error', no);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });
}

async function waitHttp(target, ms, failFn) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(2000) });
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(failFn ? failFn() : `${target} did not answer`);
}

async function adminEmail(dbFile) {
  // `node:sqlite` is in the runtime the server needs anyway, so the harness does
  // not depend on a package a verification host may not have installed. The
  // database is the one this run just created, so reading it is reading its own
  // work — never the owner's world: the guard refuses any other file.
  assertOwnDb(dbFile, 'chronicle-check.mjs');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    const row = db.prepare('select email from users where is_master = 1 order by id limit 1').get()
      || db.prepare("select email from users where role = 'admin' order by id limit 1").get();
    if (!row) throw new Error('the scratch world seeded no admin');
    return row.email;
  } finally {
    db.close();
  }
}

/**
 * Take one shot and describe it. A window behind a blurred veil never gives
 * Playwright the stable frame it waits for on a software rasteriser, so the
 * fallback captures through CDP — what a player sees. `pngquant` (when installed)
 * keeps evidence from growing the repository without bound.
 */
async function shoot(page, path) {
  let captured = true;
  try {
    await page.screenshot({ path, timeout: 120_000 });
  } catch {
    captured = false;
  }
  if (!captured) {
    const cdp = await page.context().newCDPSession(page);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
  }
  const r = spawnSync('pngquant', ['--quality=70-90', '--force', '--skip-if-larger', '--strip', '--ext', '.png', path], { stdio: 'ignore' });
  return { out: path, via: captured ? 'playwright' : 'cdp', sqz: r.error ? null : r.status === 0 ? 'pngquant' : null };
}
