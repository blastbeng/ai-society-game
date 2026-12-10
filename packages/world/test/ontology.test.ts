import { describe, expect, it } from 'vitest';
import {
  BODY, BodyWorld, ONTOLOGY, STRUCTURE, codexOf, factsOfBody, findSpawn, fireTechniques, forgetTechniques, heapLabourKcal,
  interpretClaim, modifierFactor, normalizeBody, noteOutcome, proposeFromHistory, ruleSignature, settleTechniques, spawnBand, stepBodies,
  techniqueViews,
  type ClaimContext, type FactSheet, type RuleHost, type Technique,
} from '../src';

/**
 * The burden at which the wind pays for the hours a heap costs: the heat the air
 * takes from a body, in kcal per day, held for the window the heap is judged on
 * (`STRUCTURE.LEE_TRIAL_DAYS`) and weighed against the labour of the largest
 * heap (`heapLabourKcal`). Read from the same two numbers the proposal reads, so
 * a test can say "this body has paid for a heap" without naming a rate.
 */
const paysForALee = (massKg: number): number => heapLabourKcal(massKg) / STRUCTURE.LEE_TRIAL_DAYS;

/**
 * The open ontology: records, the interpreter that makes them executable, and
 * the measurement that decides whether an invention is kept.
 *
 * What is proven here: nothing is applied that the closed vocabulary does not
 * describe; a rule pays its own price or does not fire; a rule is adopted or
 * rejected by what it produced against the body's own baseline; knowledge that
 * is not used is forgotten; and a technique really changes what a foraging body
 * obtains, at the call site where the outcome is produced.
 */

const SEED = 1234;

function host(overrides: Partial<RuleHost> = {}): RuleHost {
  return {
    id: 'b-1',
    x: 10,
    y: 10,
    energyKcal: 1200,
    waterL: 2,
    fatKcal: 4000,
    massKg: 60,
    windKcal: 0,
    techniques: [],
    effects: [],
    baselines: {},
    ...overrides,
  };
}

const ctx = (over: Partial<ClaimContext> = {}): ClaimContext => ({
  id: 'claim-1',
  agent: 'b-1',
  tick: 0,
  place: { x: 10, y: 10 },
  via: 'model',
  known: [],
  ...over,
});

/** A claim that is valid in every respect; each test breaks exactly one thing. */
function claim(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'gathering',
    label: 'two hands',
    when: { fact: 'body.energy', op: 'lt', value: 0.5 },
    then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1.4, minutes: 120 }],
    cost: [{ target: 'energyKcal', amount: 30 }],
    ...over,
  };
}

function withRule(host: RuleHost, over: Record<string, unknown> = {}): Technique {
  const verdict = interpretClaim(claim(over), ctx());
  expect(verdict.reason).toBeNull();
  const technique = verdict.technique!;
  host.techniques.push(technique);
  return technique;
}

const facts = (over: Partial<FactSheet> = {}): FactSheet => ({
  'body.water': 0.8, 'body.energy': 0.4, 'body.fatigue': 0.2, 'body.warmth': 0.7, 'body.coreC': 37,
  'body.injury': 0, 'body.health': 1, 'body.distress': 0.1, 'body.fear': 0,
  'air.temperature': 12, 'air.precipitation': 0, 'air.windSpeed': 3, 'air.daylight': 0.6,
  'ground.food': 0.5, 'ground.shelter': 0.2, 'ground.water': 1, 'self.others': 2,
  ...over,
});

describe('a rule is data and the interpreter is its only meaning', () => {
  it('accepts a rule in the closed vocabulary, with provenance and no verdict yet', () => {
    const verdict = interpretClaim(claim(), ctx());
    expect(verdict.reason).toBeNull();
    const technique = verdict.technique!;
    expect(technique.rule.adoption).toEqual({ state: 'trial', realisations: 0, wins: 0, losses: 0 });
    expect(technique.rule.origin).toEqual({ agent: 'b-1', tick: 0, place: { x: 10, y: 10 }, via: 'model' });
    expect(technique.concept.until).toBeNull();
    expect(technique.concept.evidence).toEqual([]);
  });

  it('refuses a fact the body cannot see, and a comparator that is not one', () => {
    expect(interpretClaim(claim({ when: { fact: 'market.price', op: 'lt', value: 1 } }), ctx()).reason).toBe('predicate');
    expect(interpretClaim(claim({ when: { fact: 'body.energy', op: 'equals', value: 1 } }), ctx()).reason).toBe('predicate');
  });

  it('refuses an effect outside its bounds, a rule that changes nothing, and an op nobody interprets', () => {
    expect(interpretClaim(claim({ then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 9, minutes: 120 }] }), ctx()).reason).toBe('effect');
    expect(interpretClaim(claim({ then: [{ op: 'modifier', outcome: 'forage.kcal', factor: 1, minutes: 120 }] }), ctx()).reason).toBe('effect');
    expect(interpretClaim(claim({ then: [{ op: 'move', body: 'b-1' }] }), ctx()).reason).toBe('effect');
    expect(interpretClaim(claim({ then: [{ op: 'consume', target: 'energyKcal', amount: 10 }] }), ctx()).reason).toBe('no-effect');
    expect(interpretClaim(claim({ then: [] }), ctx()).reason).toBe('no-effect');
  });

  it('refuses a cost in a unit its outcome is not measured in', () => {
    const verdict = interpretClaim(claim({ cost: [{ target: 'waterL', amount: 1 }] }), ctx());
    expect(verdict.reason).toBe('cost-unit');
  });

  it('refuses an empty condition, too many terms, a cost above its bound, and a parent that does not exist', () => {
    expect(interpretClaim(claim({ when: { all: [] } }), ctx()).reason).toBe('empty-condition');
    expect(interpretClaim(claim({
      when: {
        all: [
          { fact: 'body.energy', op: 'lt', value: 0.5 },
          { fact: 'body.water', op: 'lt', value: 0.5 },
          { fact: 'air.temperature', op: 'lt', value: 3 },
          { fact: 'ground.food', op: 'gt', value: 0.1 },
          { fact: 'self.others', op: 'gt', value: 0 },
        ],
      },
    }), ctx()).reason).toBe('too-many-terms');
    expect(interpretClaim(claim({ cost: [{ target: 'energyKcal', amount: ONTOLOGY.COST_MAX + 1 }] }), ctx()).reason).toBe('cost-range');
    expect(interpretClaim(claim({ parents: ['nobody'] }), ctx()).reason).toBe('unknown-parent');
  });

  it('keeps the words a mind invented as data, never as something the engine reads', () => {
    const verdict = interpretClaim(claim({ kind: '', label: '' }), ctx());
    expect(verdict.technique!.concept.label).toBe('');
    // A record with no word is a valid record: the world has not named it yet.
    expect(verdict.technique!.concept.kind).toBe('');
    // And an unnamed claim leaves no word behind: a name is a possession of a
    // mind, and this mind named nothing.
    expect(verdict.lexeme).toBeNull();

    const named = interpretClaim(claim(), ctx());
    expect(named.lexeme?.word).toBe('two hands');
    expect(named.lexeme?.kind).toBe('gathering');
    expect(named.lexeme?.signature).toBe(ruleSignature(named.technique!.rule));
  });
});

describe('a record says what it says: a bound is a refusal, never a trim', () => {
  /** A bag of `n` properties, each a plain number: the simplest thing a mind can say. */
  const bag = (n: number): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (let i = 0; i < n; i++) out[`p${i}`] = i;
    return out;
  };

  it('keeps a bag at its bound whole, and refuses one property more', () => {
    const atBound = interpretClaim(claim({ props: bag(ONTOLOGY.PROPS_MAX) }), ctx());
    expect(atBound.reason).toBeNull();
    // Every property the mind said is there: a record is not a shorter record.
    expect(Object.keys(atBound.technique!.concept.props)).toHaveLength(ONTOLOGY.PROPS_MAX);
    expect(atBound.technique!.concept.props.p15).toBe(15);

    expect(interpretClaim(claim({ props: bag(ONTOLOGY.PROPS_MAX + 1) }), ctx()).reason).toBe('too-many-props');
  });

  it('refuses a key or a text past its bound, a value that is not a quantity, and a bag that is not a bag', () => {
    const longKey = 'k'.repeat(ONTOLOGY.PROP_KEY_MAX + 1);
    const longText = 'x'.repeat(ONTOLOGY.PROP_VALUE_MAX + 1);
    expect(interpretClaim(claim({ props: { [longKey]: 1 } }), ctx()).reason).toBe('prop-key-length');
    expect(interpretClaim(claim({ props: { k: longText } }), ctx()).reason).toBe('prop-value-length');
    expect(interpretClaim(claim({ props: { k: { nested: 1 } } }), ctx()).reason).toBe('prop-type');
    expect(interpretClaim(claim({ props: { k: null } }), ctx()).reason).toBe('prop-type');
    expect(interpretClaim(claim({ props: ['a'] }), ctx()).reason).toBe('props');
    // Two keys whose cleaning makes them one word would make the second
    // overwrite the first: the claim is refused, not merged.
    expect(interpretClaim(claim({ props: { 'a\u0000b': 1, ab: 2 } }), ctx()).reason).toBe('duplicate-prop');
    expect(interpretClaim(claim({ props: { ' k ': 1, k: 2 } }), ctx()).reason).toBe('duplicate-prop');
  });

  it('keeps the longest key and the longest word exactly, with nothing cut off their ends', () => {
    const key = 'k'.repeat(ONTOLOGY.PROP_KEY_MAX);
    const text = 'x'.repeat(ONTOLOGY.PROP_VALUE_MAX);
    const verdict = interpretClaim(claim({ props: { [key]: text, n: 3, b: true } }), ctx());
    expect(verdict.reason).toBeNull();
    expect(verdict.technique!.concept.props[key]).toBe(text);
    expect(verdict.technique!.concept.props.n).toBe(3);
    expect(verdict.technique!.concept.props.b).toBe(true);
  });
});

describe('firing is effort paid out of the body, and never free', () => {
  it('starts the effect when the condition holds, and takes its price', () => {
    const h = host();
    withRule(h);
    const fired = fireTechniques(h, facts(), 0);
    expect(fired).toHaveLength(1);
    expect(h.energyKcal).toBe(1170);
    expect(fired[0].spent).toBe(30);
    expect(modifierFactor(h, 'forage.kcal', 1)).toBeCloseTo(1.4, 6);
    // The effect ends where its duration says.
    expect(modifierFactor(h, 'forage.kcal', 121)).toBe(1);
  });

  it('does not fire when the condition is false, or when the body cannot pay', () => {
    const falseCondition = host();
    withRule(falseCondition);
    expect(fireTechniques(falseCondition, facts({ 'body.energy': 0.9 }), 0)).toHaveLength(0);

    const broke = host({ energyKcal: 10 });
    withRule(broke);
    expect(fireTechniques(broke, facts(), 0)).toHaveLength(0);
    expect(broke.energyKcal).toBe(10);
    expect(broke.effects).toHaveLength(0);
  });

  it('does not fire again inside its cooldown', () => {
    const h = host();
    withRule(h);
    expect(fireTechniques(h, facts(), 0)).toHaveLength(1);
    expect(fireTechniques(h, facts(), 30)).toHaveLength(0);
    // The effect is over, a gap has passed, and the rule may be tried again.
    expect(fireTechniques(h, facts(), 120 + ONTOLOGY.RULE_GAP_MINUTES)).toHaveLength(1);
  });
});

describe('an invention is kept or given up by what it produced', () => {
  function trial(host: RuleHost, value: number, realisations: number): void {
    fireTechniques(host, facts(), 0);
    for (let i = 0; i < realisations; i++) noteOutcome(host, 'forage.kcal', value, 1 + i);
    settleTechniques(host, 121);
  }

  it('adopts a rule whose outcome beats the body’s own baseline by more than its price', () => {
    const h = host();
    h.baselines['forage.kcal'] = { mean: 100, n: 20 };
    const technique = withRule(h);
    trial(h, 150, 6);
    expect(technique.rule.adoption.state).toBe('adopted');
    expect(technique.rule.adoption.realisations).toBe(6);
    expect(technique.rule.adoption.wins).toBe(1);
    expect(technique.concept.evidence).toHaveLength(1);
    expect(technique.concept.evidence[0].net).toBeCloseTo(6 * 50 - 30, 4);
  });

  it('gives up a rule that costs more than it yields', () => {
    const h = host();
    h.baselines['forage.kcal'] = { mean: 100, n: 20 };
    const technique = withRule(h);
    trial(h, 101, 6);
    expect(technique.rule.adoption.state).toBe('rejected');
    // A rejected rule is never tried again.
    expect(fireTechniques(h, facts(), 1000)).toHaveLength(0);
  });

  it('does not count a window with nothing to apply to: the body paid and got no evidence', () => {
    const h = host();
    h.baselines['forage.kcal'] = { mean: 100, n: 20 };
    const technique = withRule(h);
    fireTechniques(h, facts(), 0);
    const settled = settleTechniques(h, 121);
    expect(settled).toHaveLength(1);
    expect(settled[0].realisations).toBe(0);
    expect(technique.rule.adoption.wins).toBe(0);
    expect(technique.rule.adoption.losses).toBe(0);
    expect(technique.rule.adoption.state).toBe('trial');
  });

  it('keeps the baseline clean while a rule is in force: an invention is not measured against itself', () => {
    const h = host();
    h.baselines['forage.kcal'] = { mean: 100, n: 20 };
    withRule(h);
    fireTechniques(h, facts(), 0);
    noteOutcome(h, 'forage.kcal', 400, 1);
    expect(h.baselines['forage.kcal'].mean).toBe(100);
    // Once the window is over, the body measures itself again.
    settleTechniques(h, 121);
    noteOutcome(h, 'forage.kcal', 400, 122);
    expect(h.baselines['forage.kcal'].mean).toBeGreaterThan(100);
  });

  it('forgets what it does not use, and says which record was lost', () => {
    const h = host();
    h.baselines['forage.kcal'] = { mean: 100, n: 20 };
    withRule(h);
    h.techniques[0].rule.lastUsed = 0;
    expect(forgetTechniques(h, ONTOLOGY.FORGET_DAYS * 1440 - 1)).toHaveLength(0);
    const gone = forgetTechniques(h, ONTOLOGY.FORGET_DAYS * 1440 + 1);
    expect(gone).toHaveLength(1);
    expect(h.techniques).toHaveLength(0);
    expect(gone[0].concept.until).not.toBeNull();
  });
});

describe('a technique changes what a foraging body gets', () => {
  const spawn = findSpawn(SEED);
  const world = new BodyWorld(SEED);

  /**
   * A walkable tile with something growing on it, near the spawn, read in the
   * world the body will actually eat in.
   *
   * It must be read in *that* world: since the ground gives a share of what
   * stands on it (session 50), the tile the first arm of a test eats is thinner
   * afterwards, so a search that read the first world twice would put the second
   * arm on a *different, poorer* tile and compare two grounds instead of two
   * rules (measured: a ratio of 0.91 where the technique's own factor is 1.4 —
   * exactly `TAKE_SHARE`'s 0.65, arriving through the tile the search moved to).
   */
  function foodTile(into: BodyWorld = world): { x: number; y: number; food: number } {
    for (let r = 0; r < 16; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          const sense = into.local(spawn.x + dx, spawn.y + dy);
          if (sense.walkable && sense.food > 0.3) return { x: spawn.x + dx, y: spawn.y + dy, food: sense.food };
        }
      }
    }
    throw new Error('no food near the spawn');
  }

  function forager(into: BodyWorld = world): ReturnType<typeof spawnBand>[number] {
    const body = spawnBand(SEED, spawn, 0, into)[0];
    const spot = foodTile(into);
    body.x = spot.x;
    body.y = spot.y;
    body.action = 'forage';
    body.goalX = spot.x;
    body.goalY = spot.y;
    body.engaged = true;
    body.actionUntil = 0;
    // Below capacity on purpose: the store must not clamp the gain, or the
    // measurement could not tell a technique from a full belly.
    body.energyKcal = 500;
    body.waterL = 2;
    return body;
  }

  it('gains more from the same ground when a rule it paid for is in force', () => {
    // Two worlds with one seed, so that the *ground* is the same in both arms:
    // since the ground gives a share of what stands on it (session 50), two
    // bodies gathering the same patch in the same minute would not be a
    // comparison of a rule but of who ate first — the second would find 0.65 of
    // the first's harvest, and the ratio this test asserts would be 0.91
    // instead of the technique's own factor.
    const other = new BodyWorld(SEED);
    const plain = forager();
    const learner = forager(other);
    learner.baselines['forage.kcal'] = { mean: 60, n: 8 };
    // A condition that holds for this body now: the trial starts here.
    withRule(learner, { cost: [], when: { fact: 'body.health', op: 'gt', value: 0.1 } });
    expect(fireTechniques(learner, factsOfBody(other, learner, 1), 1)).toHaveLength(1);

    const plainBefore = plain.energyKcal;
    const learnerBefore = learner.energyKcal;
    stepBodies(world, [plain], 2, 0.05);
    stepBodies(other, [learner], 2, 0.05);
    const plainGain = plain.energyKcal - plainBefore;
    const learnerGain = learner.energyKcal - learnerBefore;

    expect(plainGain).toBeGreaterThan(0);
    // The technique multiplies the *outcome*, not the whole metabolism: the
    // ground's product is what the rule changes, and the plain body's baseline
    // is that product measured on the same ground at the same instant.
    const yielded = plain.baselines['forage.kcal'].mean;
    expect(learner.effects[0].gained / yielded).toBeCloseTo(1.4, 6);
    expect(learnerGain).toBeGreaterThan(plainGain);
    // The outcome of the unmodified body is measured; the modified one is a trial.
    expect(plain.baselines['forage.kcal'].n).toBe(1);
    expect(learner.baselines['forage.kcal'].n).toBe(8);
    expect(learner.effects[0].realisations).toBe(1);
  });

  it('starts with nothing at t=0: no record, no rule in force, no measurement', () => {
    for (const body of spawnBand(SEED, spawn, 0, world)) {
      expect(body.techniques).toEqual([]);
      expect(body.effects).toEqual([]);
      expect(body.baselines).toEqual({});
    }
  });

  it('shows the world only what somebody holds, and counts the holders', () => {
    const band = spawnBand(SEED, spawn, 0, world);
    band[0].baselines['forage.kcal'] = { mean: 60, n: 8 };
    const technique = withRule(band[0], { cost: [] });
    band[1].techniques.push(structuredClone(technique));
    band[2].techniques.push(structuredClone(technique));

    const codex = codexOf(band);
    expect(codex).toHaveLength(1);
    expect(codex[0].holders).toBe(3);
    expect(techniqueViews(band[0])[0].conditions).toEqual([{ fact: 'body.energy', op: 'lt', value: 0.5, negated: false }]);
    expect(codexOf([])).toEqual([]);
  });
});

describe('a hypothesis drawn from experience is deterministic and needs experience', () => {
  it('proposes nothing for a body that has measured nothing', () => {
    const h = host();
    expect(proposeFromHistory(h, facts(), 0).reason).toBe('no-experience');
  });

  it('proposes the same rule for the same body, state and tick — and only sometimes', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    const first = proposeFromHistory(h, facts(), 600);
    const again = proposeFromHistory(h, facts(), 600);
    expect(again.reason).toBe(first.reason);
    expect(again.technique?.rule.when).toEqual(first.technique?.rule.when ?? again.technique?.rule.when);

    // Over a stretch of time the body does have ideas; each one is a valid
    // record in the same closed vocabulary, with no word in it, because the
    // body has invented no word.
    let made = 0;
    for (let tick = 0; tick < 4000; tick += 30) {
      const verdict = proposeFromHistory(h, facts(), tick);
      if (verdict.technique) {
        made++;
        expect(verdict.technique.concept.label).toBe('');
        expect(verdict.technique.concept.kind).toBe('');
        expect(verdict.technique.rule.origin.via).toBe('outcome');
        // Every proposal is expressed over the closed vocabulary.
        expect(verdict.technique.rule.then[0].op).toBe('modifier');
      }
    }
    expect(made).toBeGreaterThan(0);
  });

  it('waits for the trial in progress before inventing again', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    // A body that is already trying something new does not start a second idea.
    let technique: Technique | null = null;
    for (let tick = 0; tick < 4000 && !technique; tick += 30) {
      technique = proposeFromHistory(h, facts(), tick).technique;
    }
    expect(technique).not.toBeNull();
    h.techniques.push(technique!);
    for (let tick = 0; tick < 4000; tick += 30) {
      expect(proposeFromHistory(h, facts(), tick).reason).toBe('already-trying');
    }
  });

  it('does not let a learned record stop the mind that holds it from an idea of its own', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    let learned: Technique | null = null;
    for (let tick = 0; tick < 4000 && !learned; tick += 30) learned = proposeFromHistory(h, facts(), tick).technique;
    expect(learned).not.toBeNull();
    // The same record, but it came from somebody else: a body that was *shown*
    // something is not thereby busy with an experiment of its own.
    learned!.rule.origin = { ...learned!.rule.origin, agent: 'b-9', via: 'teaching' };
    h.techniques.push(learned!);
    let own = 0;
    for (let tick = 5000; tick < 9000; tick += 30) {
      if (proposeFromHistory(h, facts(), tick).technique) own++;
    }
    expect(own).toBeGreaterThan(0);

    // Its own trial, instead, is one experiment at a time.
    let mine: Technique | null = null;
    for (let tick = 9100; tick < 13000 && !mine; tick += 30) mine = proposeFromHistory(h, facts(), tick).technique;
    expect(mine).not.toBeNull();
    h.techniques.push(mine!);
    for (let tick = 14000; tick < 18000; tick += 30) {
      expect(proposeFromHistory(h, facts(), tick).reason).toBe('already-trying');
    }
  });

  it('works out something about the need that is failing, not about the weather', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    // One state per run: everything comfortable but the one need named. The
    // idea is about that need, in the direction in which the body can act.
    const cases = [
      { over: { 'body.water': 0.2 }, fact: 'body.water', op: 'gte' },
      { over: { 'body.energy': 0.2 }, fact: 'body.energy', op: 'gte' },
      { over: { 'body.fatigue': 0.98 }, fact: 'body.fatigue', op: 'lte' },
      { over: { 'body.injury': 0.9 }, fact: 'body.injury', op: 'lte' },
    ];
    for (const { over, fact, op } of cases) {
      const state = facts({
        'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 37, 'body.injury': 0,
        ...over,
      });
      let made = 0;
      for (let tick = 0; tick < 4000; tick += 30) {
        const verdict = proposeFromHistory(h, state, tick);
        if (!verdict.technique) continue;
        made++;
        const when = verdict.technique.rule.when as { fact: string; op: string };
        expect(when.fact).toBe(fact);
        expect(when.op).toBe(op);
      }
      expect(made).toBeGreaterThan(0);
    }
  });

  it('a body that pays for the wind works out a heap of earth as a lee, not a better way to forage', () => {
    // Cold is the one failing need whose answer is matter raised, not an outcome
    // modified: the thing a body that pays for the air can make that a body in
    // still air cannot is a lee. The burden is the measured one — a body that has
    // paid the rate the heap's own trial would call a win.
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } }, windKcal: paysForALee(60) });
    const cold = facts({ 'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 35.6, 'body.injury': 0 });
    let made = 0;
    for (let tick = 0; tick < 4000; tick += 30) {
      const verdict = proposeFromHistory(h, cold, tick);
      if (!verdict.technique) continue;
      made++;
      const rule = verdict.technique.rule;
      // No word: the deterministic mind invents a construction and cannot name it.
      expect(verdict.technique.concept.label).toBe('');
      expect(verdict.technique.concept.kind).toBe('');
      expect(rule.origin.via).toBe('outcome');
      // The effect is a mass of matter raised on the ground, bounded by the hands
      // that lift it — the largest one body raises in a day, on the narrowest
      // footprint that stands high enough to break the wind.
      expect(rule.then).toEqual([{ op: 'create', record: 'structure', matterKg: STRUCTURE.MATTER_MAX_KG, spanTiles: STRUCTURE.SPAN_MIN_TILES }]);
      // The condition is a lee the body does not yet have, while it can still
      // labour and the air is moving — the healthy side of the cold store, so the
      // body can be in the state to try it.
      const when = rule.when as { all: Array<{ fact: string; op: string; value: number }> };
      expect(Array.isArray(when.all)).toBe(true);
      const leaves = when.all;
      expect(leaves).toContainEqual({ fact: 'body.coreC', op: 'gte', value: BODY.COLD_SEEK_BELOW_C });
      expect(leaves).toContainEqual({ fact: 'ground.shelter', op: 'lt', value: BODY.SHELTER_MIN });
      expect(leaves).toContainEqual({ fact: 'air.windSpeed', op: 'gt', value: ONTOLOGY.SHELTER_RAISE_WIND_MPS });
    }
    expect(made).toBeGreaterThan(0);

    // The same cold body at the same tick reaches the same idea, because the
    // subject follows from its state and not from a draw over the vocabulary.
    let firstTick = -1;
    let firstSignature = '';
    for (let tick = 0; tick < 4000; tick += 30) {
      const verdict = proposeFromHistory(h, cold, tick);
      if (!verdict.technique) continue;
      firstTick = tick;
      firstSignature = ruleSignature(verdict.technique.rule);
      break;
    }
    expect(firstTick).toBeGreaterThanOrEqual(0);
    expect(ruleSignature(proposeFromHistory(h, cold, firstTick).technique!.rule)).toBe(firstSignature);
  });

  /**
   * The defect this branch was rewritten for (session 146).
   *
   * The heap used to be proposed only in the minutes a body was *cold-failing at
   * the instant it was asked*, which on a warm seed never came: seed 7 raised no
   * heap in 40 days while the moving air took 97 kcal a day from each body. The
   * question is now the measurement — has the air taken enough heat from me to
   * pay for the hours? — so it is asked of a body that is not cold at all, which
   * is the state a naked band is in almost all the time.
   */
  it('works out the lee while nothing else is failing, when the air has taken enough heat', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } }, windKcal: paysForALee(60) });
    const atEase = facts({
      'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 37, 'body.injury': 0,
    });
    let made = 0;
    for (let tick = 0; tick < 6000; tick += 30) {
      const verdict = proposeFromHistory(h, atEase, tick);
      if (!verdict.technique) continue;
      const then = verdict.technique.rule.then;
      if (then[0]?.op !== 'create') continue;
      made++;
      // The subject is the cold store's healthy side, which is where a body able
      // to begin a day of labour actually stands.
      expect((verdict.technique.rule.when as { all: Array<{ fact: string }> }).all.map((l) => l.fact))
        .toEqual(['body.coreC', 'ground.shelter', 'air.windSpeed']);
    }
    expect(made).toBeGreaterThan(0);
  });

  it('raises no heap in air it does not pay for, however cold the moment is', () => {
    // The same cold body, in a world whose air costs it nothing measured: the
    // idea it works out is a better way to do something, never a wall of earth.
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    const cold = facts({ 'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 35.6, 'body.injury': 0 });
    let made = 0;
    for (let tick = 0; tick < 6000; tick += 30) {
      const verdict = proposeFromHistory(h, cold, tick);
      if (!verdict.technique) continue;
      made++;
      expect(verdict.technique.rule.then[0].op).toBe('modifier');
    }
    // Silence would be a different defect: the mind still thought about the cold.
    expect(made).toBeGreaterThan(0);
  });

  it('does not displace a hunger with a lee, however much the air takes', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } }, windKcal: paysForALee(60) * 2 });
    const thirsty = facts({ 'body.water': 0.2, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 37, 'body.injury': 0 });
    let made = 0;
    for (let tick = 0; tick < 6000; tick += 30) {
      const verdict = proposeFromHistory(h, thirsty, tick);
      if (!verdict.technique) continue;
      made++;
      expect(verdict.technique.rule.then[0].op).toBe('modifier');
      expect((verdict.technique.rule.when as { fact: string }).fact).toBe('body.water');
    }
    expect(made).toBeGreaterThan(0);
  });

  it('can work out the same idea twice, which is how a lost idea comes back', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    const thirsty = facts({ 'body.water': 0.2, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 37, 'body.injury': 0 });
    const shapes: string[] = [];
    for (let tick = 0; tick < 4000; tick += 30) {
      const verdict = proposeFromHistory(h, thirsty, tick);
      if (verdict.technique) shapes.push(ruleSignature(verdict.technique.rule));
    }
    expect(shapes.length).toBeGreaterThan(1);
    // The variety left in a hypothesis is its factor and its duration, drawn
    // from the documented grid; the subject follows from the body's state. So a
    // mind that solves the same problem again reaches the *same idea*, which is
    // what makes a rediscovery observable at all.
    expect(new Set(shapes).size).toBeLessThan(shapes.length);
  });

  it('explores when nothing is failing, so a band at ease does not think only of one thing', () => {
    const h = host({ baselines: { 'forage.kcal': { mean: 80, n: 10 } } });
    const atEase = facts({
      'body.water': 0.95, 'body.energy': 0.95, 'body.fatigue': 0.1, 'body.coreC': 37, 'body.injury': 0,
    });
    const subjects = new Set<string>();
    for (let tick = 0; tick < 6000; tick += 30) {
      const verdict = proposeFromHistory(h, atEase, tick);
      if (verdict.technique) subjects.add((verdict.technique.rule.when as { fact: string }).fact);
    }
    expect(subjects.size).toBeGreaterThan(1);
  });
});

describe('a snapshot is read back as the mind it describes', () => {
  /**
   * One idea, one copy — also in a state written before the rule existed.
   *
   * The invention door appended a duplicate of a shape the body already knew, and
   * the copies were carried in every save and every digest. The mechanism no
   * longer writes them (session 143); a snapshot that already holds them is read
   * back with one copy per shape, and the copy kept is the one the body is
   * working on, so a live errand never outlives its rule.
   */
  it('collapses the same shape held three times, keeping the copy the body works on', () => {
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, findSpawn(SEED), 0, world)[0];
    const a = interpretClaim(claim(), ctx({ id: 'c-a' })).technique!;
    const b = interpretClaim(claim(), ctx({ id: 'c-b' })).technique!;
    const c = interpretClaim(claim(), ctx({ id: 'c-c' })).technique!;
    expect(ruleSignature(a.rule)).toBe(ruleSignature(c.rule));
    // The last copy is the one already adopted, and the middle one is the rule a
    // live errand names: the working copy wins, and the errand still has its rule.
    c.rule.adoption.state = 'adopted';
    body.techniques = [a, b, c];
    body.raising = { ruleId: b.rule.id, x: body.x, y: body.y, worked: 0, minutes: 60 };
    const back = normalizeBody(body, 0);
    expect(back.techniques).toHaveLength(1);
    expect(back.techniques[0].rule.id).toBe(b.rule.id);
  });

  it('keeps the adopted copy when the body is working on none, and leaves other shapes alone', () => {
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, findSpawn(SEED), 0, world)[0];
    const a = interpretClaim(claim(), ctx({ id: 'c-a' })).technique!;
    const c = interpretClaim(claim(), ctx({ id: 'c-c' })).technique!;
    c.rule.adoption.state = 'adopted';
    const other = interpretClaim(claim({ when: { fact: 'body.water', op: 'lt', value: 0.4 } }), ctx({ id: 'c-d' })).technique!;
    body.raising = null;
    body.techniques = [a, c, other];
    const back = normalizeBody(body, 0);
    expect(back.techniques.map((t) => t.rule.id)).toEqual(['c-c', 'c-d']);
  });
});

describe('a record is not a log: the trail is a cache of a measurement', () => {
  /**
   * What is proven here: a record keeps the realisations its readers can see and
   * no more, and a state written when the trail was longer is read back at that
   * same window — deterministically, keeping the newest, so the heal cannot
   * change what the sheet shows.
   *
   * Measured on the deployed world (session 144): 24 realisations per record held
   * 6 170 kB of an 11 512 kB state, 53.6 % of it, and every entry past the sixth
   * was written to every save and every snapshot for no reader.
   */

  /**
   * Fire and settle one rule `times` over, each window a full duration plus a
   * gap apart, so the rule really re-fires and each settlement appends.
   */
  function fireAndSettle(host: RuleHost, times: number): number[] {
    const settledAt: number[] = [];
    host.baselines['forage.kcal'] = { mean: 100, n: 20 };
    for (let i = 0; i < times; i++) {
      const fired = 180 * i;
      expect(fireTechniques(host, facts(), fired)).toHaveLength(1);
      for (let r = 0; r < ONTOLOGY.TRIAL_REALISATIONS; r++) noteOutcome(host, 'forage.kcal', 150, fired + 1 + r);
      const at = fired + 121;
      expect(settleTechniques(host, at)).toHaveLength(1);
      settledAt.push(at);
    }
    return settledAt;
  }

  it('keeps the last `EVIDENCE_KEEP` realisations, in order, and the view shows exactly them', () => {
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, findSpawn(SEED), 0, world)[0];
    body.energyKcal = 1_200;
    withRule(body);
    // Ten windows: more than the window keeps, so the trim must have run.
    const settledAt = fireAndSettle(body, 10);
    expect(settledAt).toHaveLength(10);

    const trail = body.techniques[0].concept.evidence;
    expect(trail).toHaveLength(ONTOLOGY.EVIDENCE_KEEP);
    expect(trail.map((e) => e.tick)).toEqual(settledAt.slice(-ONTOLOGY.EVIDENCE_KEEP));
    // Every entry is this body's own measured outcome, not a counter.
    for (const entry of trail) {
      expect(entry.outcome).toBe('forage.kcal');
      expect(entry.value).toBe(6 * 150);
      expect(entry.net).toBeCloseTo(6 * 50 - 30, 4);
    }

    const view = techniqueViews(body)[0];
    expect(view.evidence).toEqual(trail);
  });

  it('reads a snapshot written with a longer trail back at the window, keeping the newest', () => {
    const world = new BodyWorld(SEED);
    const body = spawnBand(SEED, findSpawn(SEED), 0, world)[0];
    const technique = withRule(body);
    technique.concept.evidence = Array.from({ length: 24 }, (_, i) => ({
      tick: i + 1,
      outcome: 'forage.kcal' as const,
      value: 100 + i,
      net: i - 12,
    }));

    const back = normalizeBody(body, 0);
    expect(back.techniques[0].concept.evidence).toHaveLength(ONTOLOGY.EVIDENCE_KEEP);
    expect(back.techniques[0].concept.evidence.map((e) => e.tick)).toEqual([19, 20, 21, 22, 23, 24]);

    // The heal is idempotent: the same snapshot read twice is the same mind, and
    // the entries kept carry their values untouched.
    const again = normalizeBody(back, 0);
    expect(again.techniques[0].concept.evidence).toEqual(back.techniques[0].concept.evidence);
    expect(again.techniques[0].concept.evidence[0].value).toBe(118);
  });
});
