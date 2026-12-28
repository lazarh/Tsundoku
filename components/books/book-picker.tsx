"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { searchBooks, type BookSearchItem } from "@/lib/book-search";

export type BookOption = BookSearchItem;

const MENU_MAX_HEIGHT = 256;

type MenuPosition = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

function computeMenuPosition(
  rect: DOMRect,
  viewportHeight: number,
): MenuPosition {
  const availableBelow = viewportHeight - rect.bottom - 8;
  const availableAbove = rect.top - 8;
  const openAbove = availableBelow < 200 && availableAbove > availableBelow;
  const available = Math.max(
    120,
    openAbove ? availableAbove : availableBelow,
  );
  const maxHeight = Math.min(MENU_MAX_HEIGHT, available);
  const top = openAbove ? rect.top - maxHeight - 4 : rect.bottom + 4;

  return { top, left: rect.left, width: rect.width, maxHeight };
}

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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);

  const matches = useMemo(
    () => searchBooks(books, query).slice(0, 40),
    [books, query],
  );

  const selected = selectedId
    ? (books.find((book) => book.id === selectedId) ?? null)
    : null;

  useEffect(() => {
    if (!open) return;

    function reposition() {
      const input = inputRef.current;
      if (!input) return;
      setMenuPosition(
        computeMenuPosition(
          input.getBoundingClientRect(),
          window.innerHeight,
        ),
      );
    }

    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);

  function openMenu() {
    const input = inputRef.current;
    if (input) {
      setMenuPosition(
        computeMenuPosition(input.getBoundingClientRect(), window.innerHeight),
      );
    }
    setOpen(true);
  }

  function selectBook(book: BookOption) {
    setSelectedId(book.id);
    setQuery(book.authors ? `${book.title} — ${book.authors}` : book.title);
    setOpen(false);
  }

  function clearSelection() {
    setSelectedId(null);
    setQuery("");
    setActiveIndex(0);
    openMenu();
    inputRef.current?.focus();
  }

  return (
    <div className={className}>
      <input type="hidden" name={name} value={selected?.id ?? ""} />

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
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
            openMenu();
          }}
          onFocus={openMenu}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              openMenu();
              setActiveIndex((index) =>
                matches.length === 0
                  ? 0
                  : Math.min(index + 1, matches.length - 1),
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

      {open &&
        menuPosition &&
        createPortal(
          <ul
            id={listId}
            role="listbox"
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
              width: menuPosition.width,
              maxHeight: menuPosition.maxHeight,
              zIndex: 100,
            }}
            className="overflow-auto rounded-md border border-border bg-card p-1 shadow-lg"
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
          </ul>,
          document.body,
        )}
    </div>
  );
}
