import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SpeechLayer, type Bubble } from '../src/ui/SpeechLayer';

/**
 * The name over a bubble.
 *
 * A bubble is a mouth, and a mouth without a body is the thing this test is
 * about: the words of a conversation between two inhabitants arrive at the
 * screen as two lines a tile apart, and without a heading the reader cannot tell
 * who said which. The name is read from the live band at draw time (`nameOf`) and
 * not copied into the bubble, so it is the body's current name — and a body the
 * world has not named yet simply has no heading, because there is no name to
 * invent (Rule Zero: names are the world's, not the interface's).
 */

const bubble: Bubble = {
  key: 'b1', bodyId: 'body-7', text: 'the river is low', until: Number.MAX_SAFE_INTEGER, via: 'network',
};

function draw(nameOf?: (bodyId: string) => string | null): string {
  return renderToStaticMarkup(createElement(SpeechLayer, {
    bubbles: [bubble], engine: null, onExpire: () => {}, onPick: () => {}, nameOf,
  }));
}

describe('the name over a bubble', () => {
  it('says who is speaking, above the words and in its own class', () => {
    const html = draw(() => 'Ada');
    expect(html).toContain('class="speech-who"');
    expect(html).toContain('>Ada</span>');
    expect(html).toContain('the river is low');
    // The heading comes before the words: a name under a sentence reads as a
    // caption of it, which is the opposite of a speaker.
    const heading = html.indexOf('<span class="speech-who"');
    const words = html.indexOf('the river is low', html.indexOf('</span>'));
    expect(heading).toBeGreaterThan(-1);
    expect(heading).toBeLessThan(words);
  });

  it('has no heading for a body the world has not named yet', () => {
    expect(draw(() => null)).not.toContain('speech-who');
    expect(draw(() => '')).not.toContain('speech-who');
    expect(draw()).not.toContain('speech-who');
  });

  it('escapes a name that is markup, because a name comes from the world', () => {
    const html = draw(() => '<b>Ada</b>');
    expect(html).toContain('&lt;b&gt;Ada&lt;/b&gt;');
    expect(html).not.toContain('<b>Ada</b>');
  });

  it('titles the bubble with the name it drew, and with the words alone otherwise', () => {
    expect(draw(() => 'Ada')).toContain('title="Ada: the river is low"');
    expect(draw(() => null)).toContain('title="the river is low"');
  });
});
