"use client";

import { Globe } from "lucide-react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";

const labels: Record<string, string> = {
  en: "EN",
  bg: "БГ",
};

export function LanguageSwitcher() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  function toggle() {
    const next = locale === "en" ? "bg" : "en";
    router.replace(pathname, { locale: next });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      title="Language / Език"
      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Globe className="h-4 w-4" />
      {labels[locale] ?? locale.toUpperCase()}
    </button>
  );
}
