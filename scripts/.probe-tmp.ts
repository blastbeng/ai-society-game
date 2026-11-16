import {
  BODY, BodyWorld, WORLD, findSpawn, interpretClaim, ruleSignature, spawnBand, stepBodies, type ClaimContext,
} from '../packages/world/src';

const homeMeal = Number(process.argv[2] ?? '200');
const idMode = process.argv[3] ?? 'test';
(BODY as { HOME_MEAL_KCAL: number }).HOME_MEAL_KCAL = homeMeal;
const SEED = 1234;

const claim = {
  kind: 'gathering',
  label: 'two hands',
  when: { fact: 'body.distress', op: 'gte', value: 0.5 },
  then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.35, minutes: 240 }],
  cost: [{ target: 'energyKcal', amount: 40 }],
  parents: [],
};

const spawn = findSpawn(SEED);
const world = new BodyWorld(SEED);
const bodies = spawnBand(SEED, spawn, 0, world);
const [teacher, pupil] = bodies;

// Exactly as the test builds it: the id is the claim's own.
const ctx: ClaimContext = {
  id: idMode === 'test' ? `${teacher.id}:0` : 'b:0',
  agent: 'b', tick: 0, place: { x: 10, y: 10 }, via: 'model', known: [],
} as ClaimContext;
const verdict = interpretClaim(claim as never, ctx);
if (!verdict.technique) throw new Error(`invalid: ${verdict.reason}`);
const src = verdict.technique;
if (idMode !== 'test') src.id = `${teacher.id}:0`;
src.rule.adoption.state = 'adopted';
src.rule.adoption.realisations = 8;
teacher.techniques.push(src);
teacher.bonds[pupil.id] = { id: pupil.id, trust: 0.7, fear: 0, affection: 0, resentment: 0, debtKcal: 0, lastAt: 0, contacts: 1, dead: false } as never;
pupil.x = teacher.x + 0.4;
pupil.y = teacher.y;

const sig = ruleSignature(src.rule);
let learned = 0;
const seen: Record<string, number> = {};
console.log('homeMeal', homeMeal, 'idMode', idMode, 'id', src.id);
for (let minute = 1; minute <= 3 * WORLD.MINUTES_PER_DAY; minute++) {
  const events = stepBodies(world, bodies, minute, 1);
  for (const e of events) {
    if (e.kind === 'technique') seen[e.kind] = (seen[e.kind] ?? 0) + 1;
    if (e.kind === 'technique' && e.data.state === 'learned') learned++;
  }
  if (minute % 720 === 0) {
    const d = Math.hypot(teacher.x - pupil.x, teacher.y - pupil.y);
    const holders = bodies.filter((b) => b.techniques.some((t) => ruleSignature(t.rule) === sig)).length;
    console.log(JSON.stringify({
      day: +(minute / 1440).toFixed(2), d: +d.toFixed(1), holders,
      teachAware: teacher.aware.some((a) => a.id === pupil.id),
      pupilAware: pupil.aware.some((a) => a.id === teacher.id),
      teachAct: teacher.action, pupilAct: pupil.action,
    }));
  }
}
console.log(JSON.stringify({ learned, seen }));
