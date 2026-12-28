import { Layers, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createCollection } from "@/lib/actions/collections";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function CollectionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const collections = await prisma.collection.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    include: { _count: { select: { books: true } } },
  });

  const t = await getTranslations("collections");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form
        action={createCollection}
        className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-4"
      >
        <div className="min-w-56 flex-1">
          <label htmlFor="collection-name" className="mb-1 block text-sm font-medium">
            {t("newCollection")}
          </label>
          <input
            id="collection-name"
            name="name"
            required
            maxLength={120}
            placeholder={t("namePlaceholder")}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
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

      {collections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Layers className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link
              key={collection.id}
              href={`/collections/${collection.id}`}
              className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted"
            >
              <p className="truncate text-sm font-semibold">{collection.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("bookCount", { count: collection._count.books })}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
