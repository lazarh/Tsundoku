import type { BookFormInitial } from "@/components/books/book-form";

export type BookLookupResult = {
  source: "openlibrary" | "googlebooks" | "serper";
  title: string;
  subtitle?: string;
  authors: string[];
  publisher?: string;
  placeOfPublication?: string;
  publicationYear?: number;
  isbn?: string;
  languageCode?: string;
  numPages?: number;
  dimensions?: string;
  genre?: string;
  notes?: string;
  listPriceMinor?: number;
  coverUrl?: string;
};

export function bookFormInitialFrom(
  isbn: string,
  result?: BookLookupResult,
): BookFormInitial {
  return {
    title: result?.title ?? "",
    subtitle: result?.subtitle,
    authorsText: result?.authors?.join(", ") ?? "",
    isbn: result?.isbn ?? isbn,
    publisher: result?.publisher,
    placeOfPublication: result?.placeOfPublication,
    publicationYear: result?.publicationYear ?? null,
    numPages: result?.numPages ?? null,
    dimensions: result?.dimensions,
    genre: result?.genre,
    notes: result?.notes,
    listPriceMinor: result?.listPriceMinor ?? null,
    languageCode:
      result?.languageCode ??
      (isbn.startsWith("978954") || isbn.startsWith("978619") ? "bg" : "en"),
    coverUrl: result?.coverUrl,
    status: "CATALOGUE",
  };
}
