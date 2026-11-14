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
