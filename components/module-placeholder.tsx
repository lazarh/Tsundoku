import { BookOpen } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

export async function ModulePlaceholder({
  title,
  description,
  icon: Icon = BookOpen,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
}) {
  const t = await getTranslations("common");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-xl border border-border bg-card p-8">
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-muted">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          {description}
        </p>
        <p className="mt-6 inline-block rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          {t("comingSoon")}
        </p>
      </div>
    </div>
  );
}
