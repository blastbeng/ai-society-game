import { describe, expect, it } from 'vitest';
import {
  appendPage, flattenPages, hasMorePages, mergeHead, oldestId, recordTotal,
  type ChronPage,
} from '../src/ui/chroniclepages';

/**
 * The pages of a chronicle, as the screen holds them.
 *
 * The record is read page by page (see `apps/server/test/chronicle.test.ts`), so
 * the screen holds several of them at once: the live head, refreshed by the poll,
 * and the older pages the player asked for. Two things must never happen: a row
 * shown twice, and the head's refresh wiping out what the player scrolled to.
 * Both are pure here, so both are pinned without a browser.
 */

const event = (id: number): ChronPage['events'][number] => ({ id, tick: id * 10, kind: 'rain', severity: 1, data: {} });
const page = (ids: number[], total: number, hasMore: boolean): ChronPage => ({ events: ids.map(event), total, hasMore });

describe('pages of one record', () => {
  it('reads newest first across the pages the player has', () => {
    const pages = [page([30, 29, 28], 12, true), page([20, 19], 12, true), page([10, 9], 12, false)];
    expect(flattenPages(pages).map((e) => e.id)).toEqual([30, 29, 28, 20, 19, 10, 9]);
    expect(oldestId(pages)).toBe(9);
    expect(hasMorePages(pages)).toBe(false);
  });

  it('keeps what the player scrolled to when the head refreshes', () => {
    const pages = [page([30, 29, 28], 12, true), page([20, 19], 12, false)];
    // The poll brings a newer head: the world wrote two rows in the meantime.
    const head = page([32, 31, 30, 29], 14, true);
    const after = mergeHead(pages, head);
    expect(after.length).toBe(2);
    expect(flattenPages(after).map((e) => e.id)).toEqual([32, 31, 30, 29, 20, 19]);
    expect(recordTotal(after)).toBe(14);
    expect(oldestId(after)).toBe(19);
  });

  it('shows a row once, whatever the head returns', () => {
    const pages = [page([30, 29], 12, true), page([28, 27], 12, false)];
    // The same rows, answered by a head that has grown: no duplicate may survive.
    const after = mergeHead(pages, page([30, 29, 28], 12, true));
    expect(flattenPages(after).map((e) => e.id)).toEqual([30, 29, 28, 27]);
  });

  it('appends a page only when it is older than everything already shown', () => {
    const pages = [page([30, 29], 20, true), page([10, 9], 20, false)];
    const older = page([8, 7], 20, true);
    expect(appendPage(pages, older)).toEqual([...pages, older]);
    // A page from another question (it overlaps what is on screen) is refused.
    expect(appendPage(pages, page([29, 28], 20, true))).toEqual(pages);
    expect(appendPage(pages, page([10], 20, false))).toEqual(pages);
  });

  it('has no cursor and no count before the first page', () => {
    expect(oldestId([])).toBeNull();
    expect(recordTotal([])).toBe(0);
    expect(hasMorePages([])).toBe(false);
    expect(flattenPages([])).toEqual([]);
  });
});
