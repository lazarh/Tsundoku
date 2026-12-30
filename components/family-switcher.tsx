"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { switchActiveFamily } from "@/lib/actions/family";

export type FamilyOption = {
  id: string;
  name: string;
  bookCount?: number;
  memberCount?: number;
};

function useFamilySwitch(onSuccess?: () => void) {
  const t = useTranslations("familySwitcher");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function switchTo(familyId: string) {
    if (switchingId) return;
    setError(null);
    setSwitchingId(familyId);
    startTransition(async () => {
      const result = await switchActiveFamily(familyId);
      if ("error" in result) {
        setError(t(`errors.${result.error}`));
        setSwitchingId(null);
        return;
      }
      setSwitchingId(null);
      onSuccess?.();
      router.replace("/home");
      router.refresh();
    });
  }

  return { t, error, switchingId, switchTo };
}

function FamilySearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
      />
    </div>
  );
}

/** Inline family picker for the Settings and Onboarding screens. */
export function FamilySwitcher({
  families,
  currentFamilyId,
}: {
  families: FamilyOption[];
  currentFamilyId?: string | null;
}) {
  const { t, error, switchingId, switchTo } = useFamilySwitch();
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const visible = normalizedQuery
    ? families.filter((family) =>
        family.name.toLowerCase().includes(normalizedQuery),
      )
    : families;

  return (
    <div className="space-y-3">
      <FamilySearch
        value={query}
        onChange={setQuery}
        placeholder={t("searchPlaceholder")}
      />

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {visible.map((family) => {
            const current = family.id === currentFamilyId;
            const hasCounts =
              family.bookCount !== undefined ||
              family.memberCount !== undefined;

            return (
              <li
                key={family.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{family.name}</p>
                  {hasCounts && (
                    <p className="truncate text-xs text-muted-foreground">
                      {t("familyMeta", {
                        books: family.bookCount ?? 0,
                        members: family.memberCount ?? 0,
                      })}
                    </p>
                  )}
                </div>
                {current ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    <Check className="h-3 w-3" />
                    {t("current")}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={switchingId !== null}
                    onClick={() => switchTo(family.id)}
                    aria-label={t("switchTo", { name: family.name })}
                    className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {switchingId === family.id
                      ? t("switching")
                      : t("switch")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Compact family dropdown shown in the sidebar for app admins. */
export function FamilyMenu({
  families,
  currentFamilyId,
  currentFamilyName,
  onSuccess,
}: {
  families: FamilyOption[];
  currentFamilyId?: string | null;
  currentFamilyName: string;
  onSuccess?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { t, error, switchingId, switchTo } = useFamilySwitch(() => {
    setOpen(false);
    onSuccess?.();
  });

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const normalizedQuery = query.trim().toLowerCase();
  const visible = normalizedQuery
    ? families.filter((family) =>
        family.name.toLowerCase().includes(normalizedQuery),
      )
    : families;

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          setQuery("");
        }}
        aria-label={t("menuLabel")}
        aria-expanded={open}
        className="group flex max-w-full flex-col items-start text-left"
      >
        <span className="text-sm font-semibold tracking-tight">Tsundoku</span>
        <span className="flex max-w-full items-center gap-1 text-xs text-muted-foreground group-hover:text-foreground">
          <span className="truncate">{currentFamilyName}</span>
          <ChevronDown
            className={`h-3 w-3 shrink-0 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-60 rounded-lg border border-border bg-card p-2 shadow-lg">
          <FamilySearch
            value={query}
            onChange={setQuery}
            placeholder={t("searchPlaceholder")}
          />
          {visible.length === 0 ? (
            <p className="mt-2 px-2 py-3 text-xs text-muted-foreground">
              {t("empty")}
            </p>
          ) : (
            <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
              {visible.map((family) => {
                const current = family.id === currentFamilyId;

                return (
                  <li key={family.id}>
                    <button
                      type="button"
                      disabled={current || switchingId !== null}
                      onClick={() => switchTo(family.id)}
                      aria-label={
                        current
                          ? undefined
                          : t("switchTo", { name: family.name })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                        current
                          ? "bg-primary/10 font-medium text-primary"
                          : "hover:bg-muted disabled:opacity-50"
                      }`}
                    >
                      <span className="min-w-0 truncate">{family.name}</span>
                      {current ? (
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide">
                          {t("current")}
                        </span>
                      ) : switchingId === family.id ? (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {t("switching")}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {error && (
            <p className="mt-2 px-2 text-xs text-red-600" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
