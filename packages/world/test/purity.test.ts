import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const SOURCES = [
  ...walk(join(ROOT, 'packages/world/src')),
  // The policy network (S5) is part of the simulation: it decides, inside the
  // tick, from the body's own situation. It is audited like the rest of the
  // closed core — no clock, no unseeded randomness, no network, no goal.
  ...walk(join(ROOT, 'packages/policy/src')),
  ...walk(join(ROOT, 'apps/server/src')),
  ...walk(join(ROOT, 'apps/web/src')),
];

function linesOf(files: string[]): { file: string; line: number; text: string }[] {
  const out: { file: string; line: number; text: string }[] = [];
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    let inBlock = false;
    lines.forEach((text, i) => {
      const trimmed = text.trim();
      // The audits judge *code*, never prose: a comment that says "no
      // Math.random here" is the opposite of a violation.
      const opens = trimmed.startsWith('/*');
      const closes = trimmed.includes('*/');
      const isComment = inBlock || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
      if (opens && !closes) inBlock = true;
      else if (inBlock && closes) inBlock = false;
      if (!isComment) out.push({ file, line: i + 1, text });
    });
  }
  return out;
}

const LINES = linesOf(SOURCES);

function find(pattern: RegExp): { file: string; line: number; text: string }[] {
  return LINES.filter((l) => pattern.test(l.text));
}

/**
 * The sandbox audit: nothing may assign a goal, grade the player, unlock
 * anything or end the world. Every allowed occurrence is annotated here with
 * the reason it is legitimate; anything else fails the build.
 */
describe('sandbox audit', () => {
  const forbidden = /\b(objective|objectives|quest|quests|mission|missions|victory|defeat|score|achievement|achievements|unlock|level up|game over|campaign|chapter|ending)\b/i;
  // Legitimate: the spawn search scores candidate *places* to pick a good one.
  // It never grades the player and never appears in the UI.
  const allowlist = [
    { file: 'packages/world/src/spawn.ts', why: 'place-selection score for the deterministic spawn search' },
    { file: 'apps/web/src/App.tsx', why: 'passes the spawn search score through to the World drawer' },
    { file: 'apps/web/src/types.ts', why: 'types the spawn search score' },
    { file: 'apps/web/src/i18n.ts', why: 'tutorial copy states that the world is not a list of tasks' },
    { file: 'packages/policy/src/net.ts', why: 'local variable `score` in curriculum batch-picking; not a player score' },
  ];

  it('has no level, objective, mission, victory, unlock or ending anywhere', () => {
    const hits = find(forbidden).filter((h) => !allowlist.some((a) => h.file.endsWith(a.file)));
    expect(hits.map((h) => `${h.file.replace(ROOT, '')}:${h.line} ${h.text.trim()}`)).toEqual([]);
  });

  it('has no state machine that ends the world', () => {
    const endings = find(/\b(gameOver|endGame|worldEnd|victory\.|defeat\.)\b/);
    expect(endings).toEqual([]);
  });

  it('does not ask the player for a goal in the interface', () => {
    // A UI element that talks about goals/tasks/rewards for the player would
    // violate the sandbox; the tutorial only teaches controls.
    const uiHits = find(/\b(your goal|your task|next objective|you won|you lost|reward|xp|level completed)\b/i);
    expect(uiHits.map((h) => `${h.file.replace(ROOT, '')}:${h.line}`)).toEqual([]);
  });
});

describe('purity audit', () => {
  it('keeps the simulation free of wall clock and unseeded randomness', () => {
    const files = [...walk(join(ROOT, 'packages/world/src')), ...walk(join(ROOT, 'packages/policy/src'))];
    const hits = linesOf(files).filter((l) => /Math\.random|Date\.now|new Date\(|performance\.now/.test(l.text));
    expect(hits.map((h) => `${h.file.replace(ROOT, '')}:${h.line} ${h.text.trim()}`)).toEqual([]);
  });

  it('keeps the tick free of network, LLM and MCP calls', () => {
    const files = [
      ...walk(join(ROOT, 'packages/world/src')),
      ...walk(join(ROOT, 'packages/policy/src')),
      join(ROOT, 'apps/server/src/sim.ts'),
    ];
    const hits = linesOf(files).filter((l) =>
      /fetch\(|axios|http\.request|https\.request|litellm|openai|anthropic|mcp|spawnSync|execSync|writeFile|appendFile/i.test(l.text),
    );
    expect(hits.map((h) => `${h.file.replace(ROOT, '')}:${h.line} ${h.text.trim()}`)).toEqual([]);
  });

  it('has no runtime 3D renderer standing in for the 2D isometric world', () => {
    const webSources = walk(join(ROOT, 'apps/web/src'));
    const hits = linesOf(webSources).filter((l) => /\b(three|babylon|@react-three|orbitcontrols|perspectivecamera|webglrenderer\s*\()/i.test(l.text));
    expect(hits.map((h) => `${h.file.replace(ROOT, '')}:${h.line} ${h.text.trim()}`)).toEqual([]);
    const pkg = JSON.parse(readFileSync(join(ROOT, 'apps/web/package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      expect(/three|babylon|aframe|playcanvas/i.test(name), `3D dependency ${name} in the runtime bundle`).toBe(false);
    }
  });
});

/**
 * Cap audit: every limit must be a rendering, streaming, LLM or telemetry
 * budget — never a cap on the simulated state.
 */
describe('cap audit', () => {
  it('documents every cache as a cache, not as a world limit', () => {
    const files = walk(join(ROOT, 'packages/world/src'));
    const hits = linesOf(files).filter((l) => /\b(MAX_|CACHE_MAX|populationCap|MAX_ENTITIES)\b/.test(l.text));
    for (const h of hits) {
      // Only evictable caches may carry a maximum: the world itself is open.
      expect(h.text, `${h.file.replace(ROOT, '')}:${h.line}`).not.toMatch(/populationCap|MAX_ENTITIES/);
    }
  });

  it('never truncates the simulated state when listing the chronicle', () => {
    // The chronicle query lives in the store; the API only paginates the page
    // it hands to the browser, and the rows stay in SQLite.
    const db = readFileSync(join(ROOT, 'apps/server/src/db.ts'), 'utf8');
    expect(db).toMatch(/LIMIT \?/);
    // The only place that may delete the chronicle is a world reset, which is
    // an explicit admin action, never a background cleanup.
    const at = db.indexOf('DELETE FROM events');
    expect(at).toBeGreaterThan(0);
    expect(db.slice(Math.max(0, at - 600), at)).toContain('resetWorld(');
  });
});
