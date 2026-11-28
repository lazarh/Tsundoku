/**
 * Normalized duplicate matching for manual/scan metadata.
 *
 * Titles are compared case-insensitively with collapsed whitespace and
 * stripped punctuation. Authors match by normalized name against the primary
 * name or any alias.
 */

export function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeAuthor(value: string): string {
  return normalizeTitle(value);
}

export function titlesMatch(a: string, b: string): boolean {
  const left = normalizeTitle(a);
  const right = normalizeTitle(b);
  return left.length > 0 && left === right;
}

export function authorsMatch(
  candidateAuthors: string[],
  primaryName: string,
  aliases: string[] = [],
): boolean {
  const pool = new Set(
    [primaryName, ...aliases].map((name) => normalizeAuthor(name)),
  );
  return candidateAuthors.some((name) => pool.has(normalizeAuthor(name)));
}
