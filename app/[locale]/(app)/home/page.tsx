import {
  BarChart3,
  Download,
  Plus,
  ScanLine,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { session, familyId } = await getFamilyContext();

  if (!session) return redirect({ href: "/sign-in", locale });
  if (!familyId) return redirect({ href: "/onboarding", locale });

  const [total, recent] = await Promise.all([
    prisma.book.count({ where: { familyId } }),
    prisma.book.findMany({
      where: { familyId },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        authors: { include: { author: { select: { name: true } } } },
        createdBy: { select: { name: true, displayName: true } },
      },
    }),
  ]);

  const [catalogueCount, wishlistCount, forSaleCount] = await Promise.all([
    prisma.book.count({ where: { familyId, status: "CATALOGUE" } }),
    prisma.book.count({ where: { familyId, status: "WISHLIST" } }),
    prisma.book.count({ where: { familyId, status: "FOR_SALE" } }),
  ]);

  const t = await getTranslations("home");

  const cards = [
    { label: t("catalogue"), value: catalogueCount },
    { label: t("wishlist"), value: wishlistCount },
    { label: t("forSale"), value: forSaleCount },
  ];

  const quickActions = [
    { label: t("scanBarcode"), href: "/scan", icon: ScanLine },
    { label: t("manualAdd"), href: "/catalogue/new", icon: Plus },
    { label: t("export"), href: "/export", icon: Download },
    { label: t("statistics"), href: "/statistics", icon: BarChart3 },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("totalItems")}: <span className="font-medium">{total}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold">{card.value}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("quickActions")}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.label}
                href={action.href}
                className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-colors hover:bg-muted"
              >
                <Icon className="h-4 w-4 text-primary" />
                {action.label}
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("recentAdditions")}
        </h2>
        {recent.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("noBooks")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {recent.map((book) => (
              <li key={book.id}>
                <Link
                  href={`/catalogue/${book.id}`}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  {book.coverPath ? (
                    <img
                      src={`/api/images/${book.coverPath}`}
                      alt=""
                      className="h-12 w-8 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-8 shrink-0 items-center justify-center rounded bg-muted text-[10px] font-medium text-muted-foreground">
                      {book.mediaType === "BOOK"
                        ? "BK"
                        : book.mediaType.slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium group-hover:underline">
                      {book.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {book.authors
                        .map((entry) => entry.author.name)
                        .join(", ")}
                      {book.publicationYear
                        ? ` · ${book.publicationYear}`
                        : ""}
                    </p>
                  </div>
                  <p className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                    {t("addedBy", {
                      name:
                        book.createdBy.displayName ||
                        book.createdBy.name ||
                        "—",
                    })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
