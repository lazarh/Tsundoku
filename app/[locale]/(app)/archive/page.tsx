import { Archive, RotateCcw } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { restoreArchivedBook } from "@/lib/actions/books";
import { parseArchivedAuthorNames } from "@/lib/archive";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { formatDate, formatPriceMinor } from "@/lib/format";
import {
  ARCHIVE_REASON_OPTIONS,
  CONDITION_OPTIONS,
  STATUS_OPTIONS,
} from "@/lib/options";

export default async function ArchivePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const archived = await prisma.archivedBook.findMany({
    where: { familyId },
    orderBy: { archivedAt: "desc" },
    include: {
      archivedBy: { select: { name: true, displayName: true } },
    },
  });

  const t = await getTranslations("archive");
  const enums = await getTranslations("enums");

  const label = (
    options: readonly { value: string; key: string }[],
    namespace: string,
    value: string | null,
  ) => {
    if (!value) return null;
    const option = options.find((entry) => entry.value === value);
    return option ? enums(`${namespace}.${option.key}`) : value;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("count", { count: archived.length })}
        </p>
      </div>

      {archived.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Archive className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {archived.map((entry) => {
            const authors = parseArchivedAuthorNames(entry.authorNames);
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entry.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {authors.length > 0 ? `${authors.join(", ")} · ` : ""}
                    {entry.publisher ? `${entry.publisher} · ` : ""}
                    {entry.publicationYear ?? ""}
                    {entry.condition
                      ? ` · ${label(CONDITION_OPTIONS, "condition", entry.condition)}`
                      : ""}
                    {entry.acquisitionPriceMinor !== null
                      ? ` · ${formatPriceMinor(entry.acquisitionPriceMinor)} лв.`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full bg-muted px-2 py-0.5">
                    {label(STATUS_OPTIONS, "status", entry.status)}
                  </span>
                  <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-400">
                    {label(ARCHIVE_REASON_OPTIONS, "archiveReason", entry.reason)}
                  </span>
                  <span>
                    {t("archivedAt")}: {formatDate(entry.archivedAt)}
                  </span>
                  <span>
                    {t("archivedBy")}:{" "}
                    {entry.archivedBy.displayName || entry.archivedBy.name}
                  </span>
                  <form action={restoreArchivedBook}>
                    <input type="hidden" name="id" value={entry.id} />
                    <input type="hidden" name="locale" value={locale} />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t("restore")}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
