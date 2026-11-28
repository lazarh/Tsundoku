import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { restoreBackup } from "@/lib/actions/backup";
import { prisma } from "@/lib/db";
import { getFamilyContext } from "@/lib/family";

export default async function BackupRestorePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const { session, familyId } = await getFamilyContext();

  if (!session) return redirect({ href: "/sign-in", locale });
  if (!familyId) return redirect({ href: "/onboarding", locale });

  const membership = await prisma.member.findFirst({
    where: { organizationId: familyId, userId: session.user.id },
    select: { role: true },
  });

  const t = await getTranslations("backup");

  if (membership?.role !== "owner") {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("ownerOnly")}</p>
      </div>
    );
  }

  const restored = sp.restored === "1";
  const error = typeof sp.error === "string" ? sp.error : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("description")}
        </p>
      </div>

      {restored && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300">
          {t("restored")}
        </p>
      )}
      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20">
          {t("error")}
        </p>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("downloadTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("downloadDescription")}
        </p>
        {/* Download endpoints need a plain anchor. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/api/backup"
          className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          {t("download")}
        </a>
        <p className="mt-3 text-xs text-muted-foreground">{t("imagesNote")}</p>
      </section>

      <section className="rounded-xl border border-red-200 bg-card p-5 dark:border-red-900/40">
        <h2 className="text-sm font-semibold">{t("restoreTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("restoreDescription")}
        </p>
        <p className="mt-1 text-xs text-red-600">{t("restoreWarning")}</p>
        <form action={restoreBackup} className="mt-4 space-y-3">
          <input type="hidden" name="locale" value={locale} />
          <input
            type="file"
            name="backup"
            accept=".json,application/json"
            required
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm"
          />
          <ConfirmSubmitButton
            message={t("restoreConfirm")}
            className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            {t("restore")}
          </ConfirmSubmitButton>
        </form>
      </section>
    </div>
  );
}
