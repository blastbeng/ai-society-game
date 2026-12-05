import type { ChronicleEvent } from '../types';

/**
 * The pages of one chronicle question, as the screen holds them.
 *
 * The record is read page by page — the server answers a bounded page, the whole
 * count of the question, and whether anything older exists (see
 * `apps/server/test/chronicle.test.ts`). The screen therefore holds more than one
 * page at a time: the **head**, which is what the live refresh brings, and the
 * older pages the player asked for, appended below it.
 *
 * Two rules, both pinned by `apps/web/test/chroniclepages.test.ts`:
 *
 * - **a row is shown once.** A refresh that brings a row already on screen does
 *   not add it again, whatever page it came in on.
 * - **the head's refresh does not swallow the player's scroll.** A live poll
 *   replaces the head and keeps every page below it, trimmed of the rows the new
 *   head now carries — never the other way round.
 *
 * Nothing is stored here and nothing is decided: this is the shape of a list that
 * the world keeps filling, and the cursor it hands back is the oldest row shown.
 */
export interface ChronPage {
  /** The rows of this page, newest first — the order the record is walked in. */
  events: ChronicleEvent[];
  /** The record's own length under the filter that was asked. */
  total: number;
  /** Whether the record holds more rows older than this page. */
  hasMore: boolean;
}

/** Everything shown, newest first across the pages, each row exactly once. */
export function flattenPages(pages: ReadonlyArray<ChronPage>): ChronicleEvent[] {
  const seen = new Set<number>();
  const out: ChronicleEvent[] = [];
  for (const page of pages) {
    for (const event of page.events) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      out.push(event);
    }
  }
  return out;
}

/**
 * The head page refreshed, with every older page the player has kept.
 *
 * A page below the head loses the rows the new head now shows, so a row cannot
 * appear twice on the screen. A page that would overlap the new head entirely is
 * dropped: it is the same question answered twice, not a page of history.
 */
export function mergeHead(pages: ReadonlyArray<ChronPage>, head: ChronPage): ChronPage[] {
  const shown = new Set<number>(head.events.map((e) => e.id));
  const out: ChronPage[] = [head];
  for (const page of pages.slice(1)) {
    const kept = page.events.filter((e) => !shown.has(e.id));
    for (const event of kept) shown.add(event.id);
    if (kept.length) out.push({ ...page, events: kept });
  }
  return out;
}

/**
 * Append a page below the ones already held — but only when it is genuinely
 * older than everything on screen. A page that repeats or outranks a shown row
 * came from another question (another filter, another cursor) and is refused.
 */
export function appendPage(pages: ReadonlyArray<ChronPage>, page: ChronPage): ChronPage[] {
  const shown = new Set<number>();
  for (const p of pages) for (const e of p.events) shown.add(e.id);
  for (const e of page.events) if (shown.has(e.id)) return [...pages];
  const lowest = oldestId(pages);
  if (lowest !== null) {
    const highest = Math.max(...page.events.map((e) => e.id));
    if (highest >= lowest) return [...pages];
  }
  return [...pages, page];
}

/** The cursor for the next page: the oldest row on screen, or null when empty. */
export function oldestId(pages: ReadonlyArray<ChronPage>): number | null {
  let oldest: number | null = null;
  for (const page of pages) {
    for (const event of page.events) {
      if (oldest === null || event.id < oldest) oldest = event.id;
    }
  }
  return oldest;
}

/** The length of the record the pages are answering — the head's own number. */
export function recordTotal(pages: ReadonlyArray<ChronPage>): number {
  return pages.length ? pages[0].total : 0;
}

/** Whether a further page exists: the last page on screen is the one that knows. */
export function hasMorePages(pages: ReadonlyArray<ChronPage>): boolean {
  return pages.length ? pages[pages.length - 1].hasMore : false;
}
