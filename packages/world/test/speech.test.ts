import { describe, expect, it } from 'vitest';
import { PLAYER, BodyWorld, findSpawn, spawnBand, type Body } from '../src/index';
import { observe } from '../src/will';
import { speechPrompt, parseSpeech, fallbackSpeech, echoesPrompt } from '../src/speech';

/**
 * One person from outside the world addresses one body.
 *
 * What is proven here is capability, not prose: the prompt carries the body's own
 * observation and what it remembers of being addressed, without a single word of
 * authored character; what comes back is validated and cut to a line; and when no
 * model answers the body layer says what the body is doing instead — from its
 * state, deterministically, so the same body in the same state does not answer
 * differently twice.
 */

/**
 * One band for the whole file: the spawn search is the expensive part of these
 * tests and nothing here mutates a body of it in place.
 */
let shared: { world: BodyWorld; bodies: Body[] } | null = null;
function band(): { world: BodyWorld; bodies: Body[] } {
  if (!shared) {
    const seed = 42;
    const world = new BodyWorld(seed);
    shared = { world, bodies: spawnBand(seed, findSpawn(seed), 0, world) };
  }
  return shared;
}

describe('the question a body is asked is its own state, and nothing else', () => {
  it('carries the observation, the words and the language it was addressed in', () => {
    const { world, bodies } = band();
    const body = bodies[0];
    const obs = observe(world, body, 0);
    const prompt = speechPrompt(obs, { words: 'chi sei?', heard: [], lang: 'it' });
    const user = JSON.parse(prompt.user) as Record<string, unknown>;
    expect(user.you).toEqual(obs);
    expect(user.spoken_to_you_now).toBe('chi sei?');
    expect(user.answer_in).toBe('italiano');
    expect(JSON.stringify(user)).not.toMatch(/\bquest\b|objective/i);
  });

  it('remembers only the last exchanges, and the system prompt forbids invented knowledge', () => {
    const { world, bodies } = band();
    const body = bodies[0];
    const heard = Array.from({ length: PLAYER.SPEECH_MEMORY + 4 }, (_, i) => ({ words: `w${i}`, answer: `a${i}` }));
    const prompt = speechPrompt(observe(world, body, 0), { words: 'hello', heard, lang: 'en' });
    const user = JSON.parse(prompt.user) as { remember: Array<{ said: string }> };
    expect(user.remember).toHaveLength(PLAYER.SPEECH_MEMORY);
    expect(user.remember.at(-1)!.said).toBe(`w${heard.length - 1}`);
    expect(prompt.system).toMatch(/never invent|Never invent/);
    // The instruction names the two things a model must not do, and it does not
    // hand it a character to play: there is no name, no role, no biography.
    const bodyGiven = prompt.system;
    expect(bodyGiven.length).toBeLessThan(1_200);
  });
});

describe('an answer is validated before it is shown', () => {
  it('reads a bare line, a quoted line, a prefixed line and a JSON answer', () => {
    expect(parseSpeech('Dark is coming.').answer).toBe('Dark is coming.');
    expect(parseSpeech('  "Dark is coming."  ').answer).toBe('Dark is coming.');
    expect(parseSpeech('You: Dark is coming.').answer).toBe('Dark is coming.');
    expect(parseSpeech('{"answer":"Dark is coming."}').answer).toBe('Dark is coming.');
    expect(parseSpeech('{"say":"Dark is coming."}').answer).toBe('Dark is coming.');
  });

  it('refuses a line in which the model speaks instead of the body', () => {
    // The failure this guard exists for was observed live: the fast chain
    // answered "I am an artificial intelligence, here to help you" to a body
    // living with empty hands. That is the model's leak, not the body's voice.
    for (const leak of [
      'I am an artificial intelligence, here to communicate with you.',
      'In this game you can speak to any NPC.',
      'As an assistant I cannot answer that.',
      'The simulation has no weather today.',
      'My instructions say I must reply.',
    ]) {
      const parsed = parseSpeech(leak);
      expect(parsed.answer, leak).toBeNull();
      expect(parsed.reason, leak).toBe('out-of-world');
    }
    // A person of the world speaks of the world: these are lines, not leaks.
    for (const line of ['I am cold, and the water is far.', 'My mother is dead.', 'Who are you?']) {
      expect(parseSpeech(line).answer, line).toBe(line);
    }
  });

  it('refuses the instruction coming back, which is not an answer', () => {
    // Seen live on this host: the fast chain answered a person of an empty-handed
    // world with the order it had been given — "One short sentence, first person,
    // in the language you were addressed in."
    const { world, bodies } = band();
    const asked = speechPrompt(observe(world, bodies[0], 0), { words: 'who are you?', heard: [], lang: 'en' });
    const prompt = `${asked.system}\n${asked.user}`;
    for (const echo of [
      'One short sentence, first person, in the language you were addressed in.',
      'Answer as that person would: ONE short sentence, first person.',
      'You are the human being described by the JSON below, and nothing else.',
    ]) {
      const parsed = parseSpeech(echo, prompt);
      expect(parsed.answer, echo).toBeNull();
      // The instruction names the JSON too, so either refusal is the right one:
      // what matters is that the order never reaches a bubble.
      expect(['echo', 'out-of-world'], echo).toContain(parsed.reason);
    }
    // A person of the world is not an echo, even when it reuses a common phrase.
    for (const line of ['I am cold. Who are you?', 'The water is far and my son is sleeping.', 'Leave me alone.']) {
      expect(parseSpeech(line, prompt).answer, line).toBe(line);
    }
    // Without a prompt to compare against, nothing is refused for echoing: the
    // validator stays usable on its own.
    expect(parseSpeech('I am cold.', undefined).answer).toBe('I am cold.');
  });

  it('compares the instruction, never the observation of the body', () => {
    // Live on the deployed server a chat line was thrown away as an `echo` while
    // a model had answered: the record kept the reason and not the line, so what
    // it shared can no longer be known. What can be fixed is the class of false
    // refusals the guard was open to: it was handed `system + user`, and the user
    // message is the body's own state — the very thing a person speaks about.
    const { world, bodies } = band();
    const asked = speechPrompt(observe(world, bodies[0], 0), { words: 'Ciao, come stai?', heard: [], lang: 'it' });
    // One text, two names: `system` for the request, `instruction` for the
    // validator. The observation is not in it, so it cannot be echoed.
    expect(asked.instruction).toBe(asked.system);
    expect(asked.instruction).not.toContain('spoken_to_you_now');
    expect(asked.instruction).not.toContain('energy');
    // A body answering about itself is a person, not a model repeating orders.
    const inWorld = 'Sto bene, e tu come stai?';
    expect(parseSpeech(inWorld, asked.instruction).answer).toBe(inWorld);
    // The order coming back is still refused, and still named an echo.
    const echo = 'Answer as that person would: ONE short sentence, first person, in the language you were addressed in.';
    expect(parseSpeech(echo, asked.instruction).reason).toBe('echo');
    // Sharing the observation is not sharing the instruction: this is the whole
    // difference, stated as a fact of the two texts.
    expect(echoesPrompt(echo, asked.user)).toBe(false);
  });

  it('refuses silence and cuts a line that is longer than a line', () => {
    expect(parseSpeech('   ').answer).toBeNull();
    expect(parseSpeech('   ').reason).toBe('empty');
    const long = `${'word '.repeat(200)}end`;
    const cut = parseSpeech(long).answer!;
    expect(cut.length).toBeLessThanOrEqual(PLAYER.SPEAK_MAX_CHARS + 1);
    expect(cut.endsWith('…')).toBe(true);
    // Cut at a word, never mid-word: the last character before the ellipsis is
    // the end of a word, not a fragment of one.
    expect(cut.slice(0, -1).trimEnd().endsWith('word')).toBe(true);
  });
});

describe('with no model, the body layer says what the body is doing', () => {
  it('is deterministic in the same state', () => {
    const { world, bodies } = band();
    const body = bodies[0];
    expect(fallbackSpeech(world, body, 0, 'en')).toBe(fallbackSpeech(world, body, 0, 'en'));
    expect(fallbackSpeech(world, body, 0, 'it')).toBe(fallbackSpeech(world, body, 0, 'it'));
  });

  it('reads a dead body, a dry body and a warm body differently', () => {
    const { world, bodies } = band();
    const body = bodies[0];
    const baseline = fallbackSpeech(world, body, 0, 'en');

    const dry = { ...body, waterL: 0 } as Body;
    expect(fallbackSpeech(world, dry, 0, 'en')).not.toBe(baseline);
    expect(fallbackSpeech(world, dry, 0, 'en')).toMatch(/water|throat/i);

    const dead = { ...body, cause: 'exposure' } as Body;
    expect(fallbackSpeech(world, dead, 0, 'en')).toMatch(/dead/i);
    expect(fallbackSpeech(world, dead, 0, 'it')).toMatch(/morto/i);
  });

  it('says nothing in a language the world does not have', () => {
    const { world, bodies } = band();
    const line = fallbackSpeech(world, bodies[0], 0, 'en');
    expect(line.length).toBeGreaterThan(0);
    expect(line).not.toMatch(/game|player|model|simulation/i);
  });
});
