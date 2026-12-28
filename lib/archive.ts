/**
 * Archived books store their author names as a JSON string array. Older
 * archive rows may have `null`; those restore without authors.
 */
export function parseArchivedAuthorNames(
  value: string | null | undefined,
): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (name): name is string => typeof name === "string" && name.trim() !== "",
      )
      .map((name) => name.trim());
  } catch {
    return [];
  }
}

export function serializeArchivedAuthorNames(names: string[]): string | null {
  const cleaned = names.map((name) => name.trim()).filter(Boolean);
  return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
}
