import { Merge, Save } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { mergeAuthors, updateAuthor } from "@/lib/actions/authors";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function AuthorDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const author = await prisma.author.findFirst({
    where: { id, familyId },
    include: {
      aliases: { select: { alias: true }, orderBy: { alias: "asc" } },
      books: {
        include: {
          book: {
            select: {
              id: true,
              title: true,
              status: true,
              publicationYear: true,
            },
          },
        },
        orderBy: { book: { title: "asc" } },
      },
    },
  });

  const t = await getTranslations("authors");
  const common = await getTranslations("common");
  const enums = await getTranslations("enums");

  if (!author) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">{t("notFound")}</p>
        <Link href="/authors" className="text-sm text-primary hover:underline">
          {t("backToAuthors")}
        </Link>
      </div>
    );
  }

  const otherAuthors = await prisma.author.findMany({
    where: { familyId, id: { not: author.id } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const inputClass =
    "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/authors"
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {t("backToAuthors")}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          {author.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("bookCount", { count: author.books.length })}
        </p>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("books")}</h2>
        {author.books.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("noBooks")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {author.books.map((entry) => (
              <li
                key={entry.bookId}
                className="flex items-center gap-3 px-4 py-3"
              >
                <Link
                  href={`/catalogue/${entry.book.id}`}
                  className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                >
                  {entry.book.title}
                </Link>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {entry.book.publicationYear ?? ""}
                </span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  {enums(`status.${entry.book.status.toLowerCase()}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-4 text-sm font-semibold">{t("edit")}</h2>
        <form action={updateAuthor} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={author.id} />
          <div>
            <label htmlFor="author-name" className="mb-1 block text-sm font-medium">
              {t("namePlaceholder")}
            </label>
            <input
              id="author-name"
              name="name"
              required
              maxLength={200}
              defaultValue={author.name}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="author-aliases" className="mb-1 block text-sm font-medium">
              {t("aliases")}
            </label>
            <textarea
              id="author-aliases"
              name="aliases"
              rows={3}
              defaultValue={author.aliases.map((entry) => entry.alias).join("\n")}
              placeholder={t("aliasesPlaceholder")}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("aliasesHelp")}
            </p>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              <Save className="h-4 w-4" />
              {t("save")}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Merge className="h-4 w-4" />
          {t("mergeTitle")}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("mergeDescription")}
        </p>
        {otherAuthors.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{common("none")}</p>
        ) : (
          <form action={mergeAuthors} className="mt-4 flex flex-wrap items-end gap-2">
            <input type="hidden" name="primaryId" value={author.id} />
            <input type="hidden" name="locale" value={locale} />
            <div>
              <label
                htmlFor="merge-target"
                className="mb-1 block text-sm font-medium"
              >
                {t("mergeWith")}
              </label>
              <select
                id="merge-target"
                name="duplicateId"
                required
                defaultValue=""
                className="rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              >
                <option value="" disabled>
                  —
                </option>
                {otherAuthors.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name}
                  </option>
                ))}
              </select>
            </div>
            <ConfirmSubmitButton
              message={t("mergeConfirm")}
              className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              {t("merge")}
            </ConfirmSubmitButton>
          </form>
        )}
      </section>
    </div>
  );
}
