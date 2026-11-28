import { getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function ExportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { familyId } = await getFamilyContext();

  if (!familyId) return redirect({ href: "/onboarding", locale });

  const total = await prisma.book.count({ where: { familyId } });
  const t = await getTranslations("export");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("description")}
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <p className="text-sm text-muted-foreground">
          {t("count", { count: total })}
        </p>
        {/* Download endpoint needs a plain anchor. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/export"
          className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          {t("download")}
        </a>
        <p className="mt-3 text-xs text-muted-foreground">{t("note")}</p>
      </section>

      <p className="text-sm">
        <Link href="/catalogue" className="text-primary hover:underline">
          {t("backToCatalogue")}
        </Link>
      </p>
    </div>
  );
}
