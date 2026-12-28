import { Trash2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { type BookOption } from "@/components/books/book-picker";
import { SeriesSlots, type SlotData } from "@/components/series/series-slots";
import {
  deleteSeries,
  renameSeries,
  updateSeriesTotal,
} from "@/lib/actions/series";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function SeriesDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const series = await prisma.series.findFirst({
    where: { id, familyId },
    include: {
      slots: {
        orderBy: { position: "asc" },
        include: { book: { select: { id: true, title: true } } },
      },
    },
  });

  const t = await getTranslations("series");

  if (!series) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/series" className="text-sm text-primary hover:underline">
          {t("backToSeries")}
        </Link>
      </div>
    );
  }

  const availableBooks = await prisma.book.findMany({
    where: {
      familyId,
      seriesSlots: { none: { seriesId: series.id } },
    },
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      isbn: true,
      authors: { select: { author: { select: { name: true } } } },
    },
  });

  const bookOptions: BookOption[] = availableBooks.map((book) => ({
    id: book.id,
    title: book.title,
    authors: book.authors.map((entry) => entry.author.name).join(", "),
    isbn: book.isbn,
  }));

  const slots: SlotData[] = series.slots.map((slot) => ({
    id: slot.id,
    position: slot.position,
    book: slot.book ? { id: slot.book.id, title: slot.book.title } : null,
  }));

  const owned = slots.filter((slot) => slot.book).length;
  const highestOccupied = slots.reduce(
    (max, slot) => (slot.book ? Math.max(max, slot.position) : max),
    0,
  );
  const minTotal = Math.max(1, highestOccupied);

  const inputClass =
    "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/series" className="text-sm text-muted-foreground hover:underline">
          ← {t("backToSeries")}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {series.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("ownedOf", { owned, total: slots.length })}
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("slotsTitle")}</h2>
        {slots.length > 0 ? (
          <SeriesSlots
            seriesId={series.id}
            slots={slots}
            availableBooks={bookOptions}
          />
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("emptySlot")}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">{t("renameTitle")}</h2>
        <form action={renameSeries} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={series.id} />
          <div className="min-w-56 flex-1">
            <label htmlFor="series-rename" className="mb-1 block text-sm font-medium">
              {t("namePlaceholder")}
            </label>
            <input
              id="series-rename"
              name="name"
              required
              maxLength={200}
              defaultValue={series.name}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("saveName")}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-1 text-sm font-semibold">{t("totalTitle")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">{t("totalHelp")}</p>
        <form action={updateSeriesTotal} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={series.id} />
          <div>
            <label htmlFor="series-total-update" className="mb-1 block text-sm font-medium">
              {t("totalBooksLabel")}
            </label>
            <input
              id="series-total-update"
              name="totalBooks"
              type="number"
              min={minTotal}
              max={1000}
              defaultValue={Math.max(series.totalBooks, slots.length)}
              required
              className="w-24 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            {t("updateTotal")}
          </button>
        </form>
        {minTotal > 1 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("minTotalHint", { count: minTotal })}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-red-200 bg-card p-5 dark:border-red-900/40">
        <h2 className="mb-2 text-sm font-semibold">{t("deleteSeries")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {t("deleteConfirm")}
        </p>
        <form action={deleteSeries}>
          <input type="hidden" name="id" value={series.id} />
          <input type="hidden" name="locale" value={locale} />
          <ConfirmSubmitButton
            message={t("deleteConfirm")}
            className="inline-flex items-center gap-2 rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" />
            {t("deleteSeries")}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
