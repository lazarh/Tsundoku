"use client";

import { LayoutGrid, List } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export type CatalogueView = "list" | "tiles";

export function CatalogueViewToggle({
  view,
  listHref,
  tilesHref,
}: {
  view: CatalogueView;
  listHref: string;
  tilesHref: string;
}) {
  const t = useTranslations("catalogue");
  const router = useRouter();
  const [pending, setPending] = useState<CatalogueView | null>(null);

  async function choose(nextView: CatalogueView, href: string) {
    if (nextView === view || pending) return;
    setPending(nextView);
    try {
      await authClient.updateUser({ catalogueView: nextView });
    } catch {
      // Still navigate; the URL parameter controls the view for this request.
    }
    router.push(href);
    router.refresh();
    setPending(null);
  }

  const buttonClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${
      active
        ? "bg-primary/10 text-primary"
        : "text-muted-foreground hover:bg-muted"
    }`;

  return (
    <div
      role="group"
      aria-label={t("viewMode")}
      className="inline-flex items-center rounded-md border border-border p-0.5"
    >
      <button
        type="button"
        disabled={pending !== null}
        aria-label={t("viewList")}
        aria-pressed={view === "list"}
        title={t("viewList")}
        onClick={() => choose("list", listHref)}
        className={buttonClass(view === "list")}
      >
        <List className="h-4 w-4" />
        <span className="hidden sm:inline">{t("viewListShort")}</span>
      </button>
      <button
        type="button"
        disabled={pending !== null}
        aria-label={t("viewTiles")}
        aria-pressed={view === "tiles"}
        title={t("viewTiles")}
        onClick={() => choose("tiles", tilesHref)}
        className={buttonClass(view === "tiles")}
      >
        <LayoutGrid className="h-4 w-4" />
        <span className="hidden sm:inline">{t("viewTilesShort")}</span>
      </button>
    </div>
  );
}
