/**
 * The pages of the decision journal, as the administrator's screen holds them.
 *
 * The record is the `decision_journal` table and it is never cut; the server
 * answers a bounded page, the record's own length and whether anything older
 * exists (`/api/admin/will`, see `apps/server/test/journal.test.ts`). The screen
 * therefore holds several pages at once: the **head**, which a refresh brings
 * (the newest decisions, including the live entries of the runtime), and the
 * older pages the administrator asked for, appended below it.
 *
 * Two rules, both pinned by `apps/web/test/willpages.test.ts`:
 *
 * - **an entry is shown once**, whatever page it came in on — its identity is
 *   the record's `seq`, not the body or the tick, which can repeat.
 * - **a refresh does not swallow the pages below it**: the head is replaced and
 *   every older page is kept, trimmed only of the rows the new head now carries.
 *
 * Nothing is stored and nothing is decided: this is the shape of a list that a
 * record keeps filling, and the cursor it hands back is the oldest `seq` shown.
 */
export interface WillRow {
  /** The entry's index in the world's journal — its identity in the record. */
  seq: number;
}

export interface WillPage<Row extends WillRow> {
  /** The entries of this page, newest first — the order the record is walked in. */
  rows: Row[];
  /** The record's own length (all pages, not the window the process holds). */
  total: number;
  /** Whether the record holds entries older than this page. */
  hasMore: boolean;
}

/** Everything shown, newest first across the pages, each entry exactly once. */
export function flattenWill<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>): Row[] {
  const seen = new Set<number>();
  const out: Row[] = [];
  for (const page of pages) {
    for (const row of page.rows) {
      if (seen.has(row.seq)) continue;
      seen.add(row.seq);
      out.push(row);
    }
  }
  return out;
}

/**
 * The head refreshed, with every older page the administrator has kept.
 *
 * A page below the head loses the entries the new head now shows, so an entry
 * cannot appear twice. A page whose entries are all in the new head is dropped:
 * it is the same question answered twice, not a page of history.
 */
export function mergeWillHead<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>, head: WillPage<Row>): WillPage<Row>[] {
  const shown = new Set<number>(head.rows.map((r) => r.seq));
  const out: WillPage<Row>[] = [head];
  for (const page of pages.slice(1)) {
    const kept = page.rows.filter((r) => !shown.has(r.seq));
    for (const row of kept) shown.add(row.seq);
    if (kept.length) out.push({ ...page, rows: kept });
  }
  return out;
}

/**
 * Append a page below the ones already held — but only when it is genuinely
 * older than everything on screen. A page that repeats or outranks a shown
 * entry came from another question (another cursor) and is refused.
 */
export function appendWillPage<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>, page: WillPage<Row>): WillPage<Row>[] {
  const shown = new Set<number>();
  for (const p of pages) for (const row of p.rows) shown.add(row.seq);
  for (const row of page.rows) if (shown.has(row.seq)) return [...pages];
  const lowest = oldestWillSeq(pages);
  if (lowest !== null && page.rows.length) {
    const highest = Math.max(...page.rows.map((r) => r.seq));
    if (highest >= lowest) return [...pages];
  }
  return [...pages, page];
}

/** The cursor for the next page: the oldest entry on screen, or null when empty. */
export function oldestWillSeq<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>): number | null {
  let oldest: number | null = null;
  for (const page of pages) {
    for (const row of page.rows) {
      if (oldest === null || row.seq < oldest) oldest = row.seq;
    }
  }
  return oldest;
}

/** The length of the record the pages are answering — the head's own number. */
export function willRecordTotal<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>): number {
  return pages.length ? pages[0].total : 0;
}

/** Whether a further page exists: the last page on screen is the one that knows. */
export function hasMoreWillPages<Row extends WillRow>(pages: ReadonlyArray<WillPage<Row>>): boolean {
  return pages.length ? pages[pages.length - 1].hasMore : false;
}
