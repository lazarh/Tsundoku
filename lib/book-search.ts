export type BookSearchItem = {
  id: string;
  title: string;
  authors: string;
  isbn?: string | null;
};

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.,:;!?'"()[\]{}\-_/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when every character of `needle` appears in `haystack` in order. */
function isSubsequence(needle: string, haystack: string): boolean {
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index === needle.length) return true;
  }
  return needle.length === 0;
}

/**
 * Case/diacritic-insensitive fuzzy book search across title, authors and ISBN.
 * Every whitespace-separated token must match; typos are tolerated through
 * ordered-subsequence matching.
 */
export function searchBooks<T extends BookSearchItem>(
  books: T[],
  query: string,
): T[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return books;

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  const scored: { score: number; book: T }[] = [];

  for (const book of books) {
    const title = normalize(book.title);
    const authors = normalize(book.authors);
    const isbn = normalize(book.isbn ?? "");
    const haystack = `${title} ${authors} ${isbn}`;

    let score = 0;
    let matchedAll = true;

    for (const token of tokens) {
      if (title.startsWith(token)) score += 100;
      else if (title.includes(token)) score += 80;
      else if (authors.includes(token)) score += 60;
      else if (isbn.includes(token)) score += 50;
      else if (isSubsequence(token, title)) score += 40;
      else if (isSubsequence(token, haystack)) score += 20;
      else {
        matchedAll = false;
        break;
      }
    }

    if (!matchedAll) continue;
    if (title === normalizedQuery) score += 100;
    else if (title.startsWith(normalizedQuery)) score += 40;

    scored.push({ score, book });
  }

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || a.book.title.localeCompare(b.book.title),
    )
    .map((entry) => entry.book);
}
