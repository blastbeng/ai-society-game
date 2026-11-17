/**
 * Which ids of a chain the last catalogue read did not name.
 *
 * A catalogue is evidence, not truth. It can be **partial** — LiteLLM answers
 * only its static ids while it loads the provider catalogues in the background;
 * measured on this deployment: 284 ids after a restart, 821 a few minutes later
 * — and it can name a provider as a **wildcard** (`ollama/*`), which covers
 * every id under that prefix without listing them.
 *
 * So an id is reported only when it is neither named literally, nor covered by a
 * wildcard, nor given its own endpoint. A warming catalogue (a read that is
 * smaller than the previous one) reports nothing at all: the panel must never
 * tell an admin that a model which answers does not exist.
 */
/** A chain spec as the panel edits it: groups in order, models inside a group. */
export function parseGroups(spec: string): string[][] {
  return spec
    .split(',')
    .map((group) => group.split('|').map((id) => id.trim()).filter(Boolean))
    .filter((group) => group.length > 0);
}

/** The reverse: an empty group is dropped, because a group of nothing is not a fallback. */
export function serializeGroups(groups: string[][]): string {
  return groups
    .map((group) => group.map((id) => id.trim()).filter(Boolean))
    .filter((group) => group.length > 0)
    .map((group) => group.join('|'))
    .join(',');
}

/**
 * The chain as an *editor* holds it, which is not the same thing as the chain
 * as the server holds it.
 *
 * A fallback group is added before it has a model in it: the operator clicks
 * "add a fallback group" and then chooses what goes inside. That slot exists
 * only in the editor — `serializeGroups` correctly refuses to save a group of
 * nothing — so the editor cannot derive its groups from the saved spec on every
 * render: it derives them once from the spec and then keeps what the operator
 * did. Deriving them on every render is exactly the defect this type exists to
 * prevent: `addGroup` appended `[]`, the spec came back unchanged, the groups
 * were read back out of it, and the new group vanished under the click.
 */
export interface ChainDraft {
  /** Always at least one group: an empty chain still needs a place for its first model. */
  groups: string[][];
}

export type ChainOp =
  | { kind: 'addGroup' }
  | { kind: 'addModel'; group: number; id: string }
  | { kind: 'removeModel'; group: number; model: number }
  | { kind: 'removeGroup'; group: number }
  | { kind: 'moveGroup'; group: number; delta: -1 | 1 };

/** The editor's starting point for a chain spec. */
export function chainDraft(spec: string): ChainDraft {
  const groups = parseGroups(spec);
  return { groups: groups.length ? groups : [[]] };
}

/** One operation of the operator, applied to the draft they are looking at. */
export function chainStep(draft: ChainDraft, op: ChainOp): ChainDraft {
  const groups = draft.groups;
  let next = groups;
  switch (op.kind) {
    case 'addGroup': next = addGroup(groups); break;
    case 'addModel': next = addModel(groups, op.group, op.id); break;
    case 'removeModel': next = removeModel(groups, op.group, op.model); break;
    case 'removeGroup': next = removeGroup(groups, op.group); break;
    case 'moveGroup': next = moveGroup(groups, op.group, op.delta); break;
  }
  // The last card is never taken away: an editor with no groups has nowhere to
  // put a model, and a chain without a model is not a chain the server accepts.
  return { groups: next.length ? next : [[]] };
}

/** What a draft saves: the spec, with the empty slots left behind unsaved. */
export function chainSpec(draft: ChainDraft): string {
  return serializeGroups(draft.groups);
}

/** How many models a draft would save, in all its groups. */
export function chainSize(draft: ChainDraft): number {
  return draft.groups.reduce((count, group) => count + group.length, 0);
}

export function addModel(groups: string[][], groupIndex: number, id: string): string[][] {
  const model = id.trim();
  if (!model) return groups;
  return groups.map((group, index) => (index === groupIndex ? [...group, model] : group));
}

export function removeModel(groups: string[][], groupIndex: number, modelIndex: number): string[][] {
  return groups
    .map((group, index) => (index === groupIndex ? group.filter((_id, i) => i !== modelIndex) : group))
    .filter((group) => group.length > 0);
}

export function addGroup(groups: string[][]): string[][] {
  // An empty group is a slot waiting for a model: it is kept in the editor but
  // never serialized, so a half-built chain never reaches the server.
  return [...groups, []];
}

export function removeGroup(groups: string[][], groupIndex: number): string[][] {
  return groups.filter((_group, index) => index !== groupIndex);
}

/** Swap a group with its neighbour: the order of the groups is the order of fallback. */
export function moveGroup(groups: string[][], groupIndex: number, delta: -1 | 1): string[][] {
  const target = groupIndex + delta;
  if (target < 0 || target >= groups.length) return groups;
  const copy = groups.slice();
  const tmp = copy[groupIndex];
  copy[groupIndex] = copy[target];
  copy[target] = tmp;
  return copy;
}

export function unknownModels(
  spec: string,
  known: Set<string> | null,
  overridden: Set<string> = new Set(),
): string[] {
  if (!known) return [];
  const wildcards = [...known]
    .filter((id) => id.endsWith('/*'))
    .map((id) => id.slice(0, -1));
  const ids = spec
    .split(',')
    .flatMap((group) => group.split('|'))
    .map((id) => id.trim())
    .filter(Boolean);
  return [...new Set(ids)].filter((id) =>
    !id.includes('*')
    && !known.has(id)
    && !overridden.has(id)
    && !wildcards.some((prefix) => id.startsWith(prefix)),
  );
}
