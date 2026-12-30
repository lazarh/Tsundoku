import { rankCoverCandidates, type CoverLookupBook } from "@/lib/cover-matching";
import { normalizeIsbn } from "@/lib/isbn";
import type { CoverImageSearchResult } from "@/lib/metadata-ai";
import { isBlockedImageHost } from "@/lib/storage";

export function buildCoverSearchQuery(
  book: CoverLookupBook,
  locale: string,
): string {
  const isbn = book.isbn?.trim()
    ? (normalizeIsbn(book.isbn) ?? book.isbn.trim())
    : null;
  const suffix = locale === "bg" ? "корица книга" : "book cover";
  if (isbn) return `${isbn} ${suffix}`;
  return `${[book.title, ...book.authors].filter(Boolean).join(" ")} ${suffix}`;
}

/**
 * Ranks Serper image-search results against the book and separates full-size
 * images from Google-hosted thumbnails (used when the original host blocks
 * server downloads). The original failing URL is excluded from full-size
 * retries but its thumbnail remains available as a last resort.
 */
export function rankFallbackCoverImages(
  book: CoverLookupBook,
  images: CoverImageSearchResult[],
  excludeUrl: string,
): { coverUrls: string[]; thumbnailUrls: string[] } {
  const candidates = images.flatMap((image) => {
    const url = (image.imageUrl ?? image.thumbnailUrl)?.trim();
    const title = image.title?.trim();
    if (!url || !title || !url.startsWith("https://")) return [];
    return [{ title, authors: [], isbn: null, coverUrl: url }];
  });

  const ranked = rankCoverCandidates(book, candidates, { byIsbn: false });
  const imageByUrl = new Map<string, CoverImageSearchResult>();
  for (const image of images) {
    const url = (image.imageUrl ?? image.thumbnailUrl)?.trim();
    if (url) imageByUrl.set(url, image);
  }

  const coverUrls: string[] = [];
  const thumbnailUrls: string[] = [];
  const addUnique = (list: string[], url: string | undefined) => {
    if (url && !isBlockedImageHost(url) && !list.includes(url)) {
      list.push(url);
    }
  };

  for (const candidate of ranked) {
    const url = candidate.coverUrl;
    const image = imageByUrl.get(url);
    const fullUrl = image?.imageUrl?.trim();
    const thumbnailUrl = image?.thumbnailUrl?.trim();

    if (url !== excludeUrl) addUnique(coverUrls, url);
    if (fullUrl && fullUrl !== url && fullUrl !== excludeUrl) {
      addUnique(coverUrls, fullUrl);
    }
    if (thumbnailUrl) addUnique(thumbnailUrls, thumbnailUrl);
  }

  const originalImage = [...imageByUrl.values()].find(
    (image) => image.imageUrl?.trim() === excludeUrl,
  );
  if (originalImage?.thumbnailUrl?.trim()) {
    addUnique(thumbnailUrls, originalImage.thumbnailUrl.trim());
  }

  return { coverUrls, thumbnailUrls };
}
