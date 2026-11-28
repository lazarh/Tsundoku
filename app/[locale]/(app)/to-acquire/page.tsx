import { Heart, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createWishlist } from "@/lib/actions/wishlists";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function ToAcquirePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const lists = await prisma.wishlistList.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    include: { _count: { select: { items: true } } },
  });

  const t = await getTranslations("wishlists");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form
        action={createWishlist}
        className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-4"
      >
        <input
          name="name"
          required
          maxLength={200}
          placeholder={t("namePlaceholder")}
          className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          <Plus className="h-4 w-4" />
          {t("create")}
        </button>
      </form>

      {lists.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Heart className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((list) => (
            <Link
              key={list.id}
              href={`/to-acquire/${list.id}`}
              className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted"
            >
              <p className="truncate text-sm font-semibold">{list.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("bookCount", { count: list._count.items })}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
