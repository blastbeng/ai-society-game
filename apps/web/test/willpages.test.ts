import { describe, expect, it } from 'vitest';
import {
  appendWillPage, flattenWill, hasMoreWillPages, mergeWillHead, oldestWillSeq, willRecordTotal,
  type WillPage,
} from '../src/ui/willpages';

/**
 * The pages of the decision journal, as the administrator's screen holds them.
 *
 * The record is the `decision_journal` table and it is read page by page (see
 * `apps/server/test/journal.test.ts`), so the screen holds several pages at
 * once: the live head, refreshed, and the older pages asked for with the cursor.
 * Two things must never happen: an entry shown twice, and a refresh wiping out
 * the pages below it. Both are pure here, so both are pinned without a browser.
 *
 * Identity is the record's `seq`, never the body or the tick: two deliberations
 * of one body at one tick are two entries.
 */

interface Row { seq: number; bodyId: string }
const row = (seq: number): Row => ({ seq, bodyId: `b${seq}` });
const page = (seqs: number[], total: number, hasMore: boolean): WillPage<Row> => ({ rows: seqs.map(row), total, hasMore });

describe('pages of the decision journal', () => {
  it('reads newest first across the pages the administrator has', () => {
    const pages = [page([30, 29, 28], 12, true), page([20, 19], 12, true), page([10, 9], 12, false)];
    expect(flattenWill(pages).map((r) => r.seq)).toEqual([30, 29, 28, 20, 19, 10, 9]);
    expect(oldestWillSeq(pages)).toBe(9);
    expect(hasMoreWillPages(pages)).toBe(false);
  });

  it('keeps what the administrator scrolled to when the head refreshes', () => {
    const pages = [page([30, 29, 28], 12, true), page([20, 19], 12, false)];
    // The refresh brings a newer head: the world decided twice in the meantime.
    const head = page([32, 31, 30, 29], 14, true);
    const after = mergeWillHead(pages, head);
    expect(after.length).toBe(2);
    expect(flattenWill(after).map((r) => r.seq)).toEqual([32, 31, 30, 29, 20, 19]);
    expect(willRecordTotal(after)).toBe(14);
    expect(oldestWillSeq(after)).toBe(19);
  });

  it('shows an entry once, whatever the head returns', () => {
    const pages = [page([30, 29], 12, true), page([28, 27], 12, false)];
    const after = mergeWillHead(pages, page([30, 29, 28], 12, true));
    expect(flattenWill(after).map((r) => r.seq)).toEqual([30, 29, 28, 27]);
  });

  it('appends a page only when it is older than everything already shown', () => {
    const pages = [page([30, 29], 20, true), page([10, 9], 20, false)];
    const older = page([8, 7], 20, true);
    expect(appendWillPage(pages, older)).toEqual([...pages, older]);
    // A page from another question (it overlaps what is on screen) is refused.
    expect(appendWillPage(pages, page([29, 28], 20, true))).toEqual(pages);
    expect(appendWillPage(pages, page([10], 20, false))).toEqual(pages);
  });

  it('has no cursor and no count before the first page', () => {
    expect(oldestWillSeq([])).toBeNull();
    expect(willRecordTotal([])).toBe(0);
    expect(hasMoreWillPages([])).toBe(false);
    expect(flattenWill([])).toEqual([]);
  });
});
