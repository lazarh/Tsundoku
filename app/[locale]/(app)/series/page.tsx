import { ListOrdered, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createSeries } from "@/lib/actions/series";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function SeriesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const series = await prisma.series.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    include: { slots: { select: { bookId: true } } },
  });

  const t = await getTranslations("series");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form
        action={createSeries}
        className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-4"
      >
        <input type="hidden" name="locale" value={locale} />
        <div className="min-w-56 flex-1">
          <label htmlFor="series-name" className="mb-1 block text-sm font-medium">
            {t("newSeries")}
          </label>
          <input
            id="series-name"
            name="name"
            required
            maxLength={200}
            placeholder={t("namePlaceholder")}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <div>
          <label htmlFor="series-total" className="mb-1 block text-sm font-medium">
            {t("totalBooksLabel")}
          </label>
          <input
            id="series-total"
            name="totalBooks"
            type="number"
            min={1}
            max={1000}
            defaultValue={1}
            required
            className="w-24 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          <Plus className="h-4 w-4" />
          {t("create")}
        </button>
      </form>

      {series.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <ListOrdered className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {series.map((entry) => {
            const owned = entry.slots.filter((slot) => slot.bookId).length;
            return (
              <Link
                key={entry.id}
                href={`/series/${entry.id}`}
                className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted"
              >
                <p className="truncate text-sm font-semibold">{entry.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("ownedOf", { owned, total: entry.slots.length })}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
