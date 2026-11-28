import { UserPlus, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { createAuthor } from "@/lib/actions/authors";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function AuthorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const authors = await prisma.author.findMany({
    where: {
      familyId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { aliases: { some: { alias: { contains: q, mode: "insensitive" as const } } } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    include: {
      aliases: { select: { alias: true } },
      _count: { select: { books: true } },
    },
  });

  const t = await getTranslations("authors");
  const common = await getTranslations("common");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-4">
        <input
          name="q"
          defaultValue={q}
          placeholder={t("searchPlaceholder")}
          className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
        >
          {common("search")}
        </button>
        {q && (
          <Link
            href="/authors"
            className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
          >
            {common("reset")}
          </Link>
        )}
      </form>

      <form
        action={createAuthor}
        className="grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <div>
          <label htmlFor="new-author-name" className="mb-1 block text-sm font-medium">
            {t("newAuthor")}
          </label>
          <input
            id="new-author-name"
            name="name"
            required
            maxLength={200}
            placeholder={t("namePlaceholder")}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <div>
          <label htmlFor="new-author-aliases" className="mb-1 block text-sm font-medium">
            {t("aliases")}
          </label>
          <textarea
            id="new-author-aliases"
            name="aliases"
            rows={1}
            placeholder={t("aliasesPlaceholder")}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            <UserPlus className="h-4 w-4" />
            {t("create")}
          </button>
        </div>
      </form>

      {authors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-12 text-center">
          <Users className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {authors.map((author) => (
            <li key={author.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/authors/${author.id}`}
                  className="truncate text-sm font-medium hover:underline"
                >
                  {author.name}
                </Link>
                {author.aliases.length > 0 && (
                  <p className="truncate text-xs text-muted-foreground">
                    {author.aliases.map((entry) => entry.alias).join(", ")}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {t("bookCount", { count: author._count.books })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
