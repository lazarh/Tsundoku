import { Plus, Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createSellGroup } from "@/lib/actions/sell-groups";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";
import { ensureDefaultSellGroups } from "@/lib/sell-groups";

export default async function ToSellPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  await ensureDefaultSellGroups(familyId, locale);

  const groups = await prisma.sellGroup.findMany({
    where: { familyId },
    orderBy: { name: "asc" },
    include: { _count: { select: { items: true } } },
  });

  const t = await getTranslations("sell");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form
        action={createSellGroup}
        className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-4"
      >
        <div className="min-w-56 flex-1">
          <label htmlFor="sell-group-name" className="mb-1 block text-sm font-medium">
            {t("newGroup")}
          </label>
          <input
            id="sell-group-name"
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
          {t("createGroup")}
        </button>
      </form>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Tag className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">
            {t("emptyGroups")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <Link
              key={group.id}
              href={`/to-sell/${group.id}`}
              className="rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted"
            >
              <p className="truncate text-sm font-semibold">{group.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("bookCount", { count: group._count.items })}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
