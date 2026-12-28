"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { searchBooks, type BookSearchItem } from "@/lib/book-search";

export type BookOption = BookSearchItem;

export function BookPicker({
  name,
  books,
  label,
  className = "min-w-0 flex-1",
}: {
  name: string;
  books: BookOption[];
  label: string;
  className?: string;
}) {
  const t = useTranslations("bookPicker");
  const listId = useId();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(
    () => searchBooks(books, query).slice(0, 40),
    [books, query],
  );

  const selected = selectedId
    ? (books.find((book) => book.id === selectedId) ?? null)
    : null;

  function selectBook(book: BookOption) {
    setSelectedId(book.id);
    setQuery(book.authors ? `${book.title} — ${book.authors}` : book.title);
    setOpen(false);
  }

  function clearSelection() {
    setSelectedId(null);
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }

  return (
    <div className={`relative ${className}`}>
      <input type="hidden" name={name} value={selected?.id ?? ""} />

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && matches[activeIndex]
              ? `${listId}-${matches[activeIndex].id}`
              : undefined
          }
          autoComplete="off"
          value={query}
          placeholder={t("placeholder")}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedId(null);
            setActiveIndex(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) =>
                matches.length === 0 ? 0 : Math.min(index + 1, matches.length - 1),
              );
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter") {
              const book = matches[activeIndex];
              if (open && book) {
                event.preventDefault();
                selectBook(book);
              }
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          className="w-full rounded-md border border-border bg-background py-2 pl-8 pr-8 text-sm outline-none focus:border-primary"
        />
        {query && (
          <button
            type="button"
            aria-label={t("clear")}
            onMouseDown={(event) => event.preventDefault()}
            onClick={clearSelection}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-card p-1 shadow-lg"
        >
          {matches.length === 0 ? (
            <li className="px-2 py-2 text-xs text-muted-foreground">
              {query.trim() ? t("noResults") : t("hint")}
            </li>
          ) : (
            matches.map((book, index) => (
              <li
                key={book.id}
                id={`${listId}-${book.id}`}
                role="option"
                aria-selected={book.id === selectedId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectBook(book)}
                onMouseEnter={() => setActiveIndex(index)}
                className={`cursor-pointer rounded px-2 py-1.5 text-sm ${
                  index === activeIndex ? "bg-muted" : ""
                }`}
              >
                <span className="block truncate font-medium">
                  {book.title}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[book.authors, book.isbn].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
