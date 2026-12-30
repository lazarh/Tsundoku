import { Link } from "@/i18n/navigation";

export type TileBook = {
  id: string;
  title: string;
  coverPath: string | null;
  mediaType: string;
  statusClass: string;
  statusLabel: string;
  authorsLabel: string;
  publicationYear: number | null;
  publisher: string | null;
};

export type TileSelection = {
  selected: boolean;
  onToggle: () => void;
  label: string;
  disabled?: boolean;
};

export function BookTile({
  book,
  selection,
}: {
  book: TileBook;
  selection?: TileSelection;
}) {
  const card = (
    <Link
      href={`/catalogue/${book.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/50 hover:shadow-sm"
    >
      <div className="aspect-[2/3] w-full overflow-hidden bg-muted">
        {book.coverPath ? (
          <img
            src={`/api/images/${book.coverPath}`}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs font-medium text-muted-foreground">
            {book.mediaType === "BOOK" ? "BK" : book.mediaType.slice(0, 2)}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="line-clamp-2 text-sm font-medium group-hover:underline">
          {book.title}
        </p>
        <span
          className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-medium ${book.statusClass}`}
        >
          {book.statusLabel}
        </span>
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {book.authorsLabel}
          {book.publicationYear ? ` · ${book.publicationYear}` : ""}
        </p>
        {book.publisher && (
          <p className="mt-auto truncate text-[11px] text-muted-foreground">
            {book.publisher}
          </p>
        )}
      </div>
    </Link>
  );

  return (
    <li className="min-w-0">
      {selection ? (
        <div className="relative h-full">
          <label className="absolute left-2 top-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-card/90 shadow-sm ring-1 ring-border">
            <input
              type="checkbox"
              checked={selection.selected}
              disabled={selection.disabled}
              onChange={selection.onToggle}
              aria-label={selection.label}
              className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-not-allowed"
            />
          </label>
          {card}
        </div>
      ) : (
        card
      )}
    </li>
  );
}
