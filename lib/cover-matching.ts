import { normalizeIsbn } from "@/lib/isbn";

export type CoverLookupBook = {
  title: string;
  authors: string[];
  isbn?: string | null;
};

export type CoverLookupResult = {
  title: string;
  authors: string[];
  isbn?: string | null;
  coverUrl?: string | null;
};

export type CoverCandidate = {
  coverUrl: string;
  title: string;
  authors: string[];
  isbn?: string;
  score: number;
};

export type CoverMatchClassification = {
  confident: CoverCandidate | null;
  candidates: CoverCandidate[];
};

const STRONG_TITLE_SIMILARITY = 0.85;
const REVIEW_TITLE_SIMILARITY = 0.35;
const MAX_REVIEW_CANDIDATES = 5;

function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function textTokens(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(" ") : [];
}

function uniqueTokens(value: string): Set<string> {
  return new Set(textTokens(value));
}

function titleSimilarity(bookTitle: string, candidateTitle: string): number {
  const book = uniqueTokens(bookTitle);
  const candidate = uniqueTokens(candidateTitle);
  if (book.size === 0 || candidate.size === 0) return 0;
  if (book.size === candidate.size) {
    let identical = true;
    for (const token of book) {
      if (!candidate.has(token)) {
        identical = false;
        break;
      }
    }
    if (identical) return 1;
  }

  let intersection = 0;
  for (const token of book) {
    if (candidate.has(token)) intersection += 1;
  }
  return (2 * intersection) / (book.size + candidate.size);
}

function authorTokens(name: string): string[] {
  return textTokens(name).filter((token) => token.length > 1);
}

function authorsMatch(bookAuthors: string[], candidateAuthors: string[]): boolean {
  const book = new Set(bookAuthors.flatMap(authorTokens));
  if (book.size === 0) return false;
  const candidate = new Set(candidateAuthors.flatMap(authorTokens));
  for (const token of book) {
    if (candidate.has(token)) return true;
  }
  return false;
}

function normalizedIsbn(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  return normalizeIsbn(value) ?? value.replace(/[\s-]/g, "").toUpperCase();
}

type ScoredCoverCandidate = {
  candidate: CoverCandidate;
  confident: boolean;
};

function scoreCoverCandidates(
  book: CoverLookupBook,
  results: CoverLookupResult[],
  options: { byIsbn?: boolean },
): ScoredCoverCandidate[] {
  const bookIsbn = normalizedIsbn(book.isbn);
  const scored = results.flatMap((result) => {
    const coverUrl = result.coverUrl?.trim();
    if (!coverUrl || !coverUrl.startsWith("https://")) return [];

    const candidateIsbn = normalizedIsbn(result.isbn);
    const isbnMatch = Boolean(bookIsbn && candidateIsbn && bookIsbn === candidateIsbn);
    const similarity = titleSimilarity(book.title, result.title);
    const matchedAuthor = authorsMatch(book.authors, result.authors);
    const score =
      (isbnMatch ? 0.5 : 0) +
      similarity * 0.4 +
      (matchedAuthor ? 0.1 : 0) +
      (options.byIsbn ? 0.05 : 0);
    const confident =
      isbnMatch ||
      (similarity >= STRONG_TITLE_SIMILARITY &&
        (matchedAuthor ||
          (Boolean(options.byIsbn) && result.authors.length === 0)));
    const reviewEligible =
      isbnMatch ||
      similarity >= REVIEW_TITLE_SIMILARITY ||
      (matchedAuthor && similarity >= 0.2) ||
      (Boolean(options.byIsbn) && similarity >= 0.2);

    if (!confident && !reviewEligible) return [];

    return [
      {
        candidate: {
          coverUrl,
          title: result.title,
          authors: result.authors,
          isbn: candidateIsbn ?? undefined,
          score,
        } satisfies CoverCandidate,
        confident,
      },
    ];
  });

  scored.sort((a, b) => b.candidate.score - a.candidate.score);
  return scored;
}

/**
 * Ranks every usable cover candidate for a book, including confident matches.
 * Used when the user explicitly asks to choose between alternative covers.
 */
export function rankCoverCandidates(
  book: CoverLookupBook,
  results: CoverLookupResult[],
  options: { byIsbn?: boolean } = {},
): CoverCandidate[] {
  const scored = scoreCoverCandidates(book, results, options);
  const seen = new Set<string>();
  const candidates: CoverCandidate[] = [];
  for (const entry of scored) {
    if (seen.has(entry.candidate.coverUrl)) continue;
    seen.add(entry.candidate.coverUrl);
    candidates.push(entry.candidate);
  }
  return candidates;
}

/**
 * Classifies provider lookup results for a book into either one confident
 * cover (safe to apply automatically) or a ranked list of candidates that
 * should be reviewed by the user before replacing a cover.
 */
export function classifyCoverCandidates(
  book: CoverLookupBook,
  results: CoverLookupResult[],
  options: { byIsbn?: boolean } = {},
): CoverMatchClassification {
  const scored = scoreCoverCandidates(book, results, options);
  const confident = scored.find((entry) => entry.confident)?.candidate ?? null;

  const seen = new Set<string>();
  if (confident) seen.add(confident.coverUrl);
  const candidates: CoverCandidate[] = [];
  for (const entry of scored) {
    if (seen.has(entry.candidate.coverUrl)) continue;
    seen.add(entry.candidate.coverUrl);
    candidates.push(entry.candidate);
    if (candidates.length >= MAX_REVIEW_CANDIDATES) break;
  }

  return { confident, candidates };
}
