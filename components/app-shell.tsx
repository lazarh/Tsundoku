"use client";

import {
  Archive,
  BarChart3,
  BookOpen,
  DatabaseBackup,
  Download,
  Heart,
  Home,
  Image as ImageIcon,
  Layers,
  ListOrdered,
  Menu,
  Tag,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { coverSelectionKey, COVER_SELECTION_EVENT } from "@/lib/cover-fetch";
import {
  FamilyMenu,
  type FamilyOption,
} from "@/components/family-switcher";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";

type NavItem = {
  key: string;
  href: string;
  icon: LucideIcon;
};

const primaryNav: NavItem[] = [
  { key: "home", href: "/home", icon: Home },
  { key: "catalogue", href: "/catalogue", icon: BookOpen },
  { key: "collections", href: "/collections", icon: Layers },
  { key: "series", href: "/series", icon: ListOrdered },
  { key: "toAcquire", href: "/to-acquire", icon: Heart },
  { key: "toSell", href: "/to-sell", icon: Tag },
  { key: "authors", href: "/authors", icon: Users },
  { key: "archive", href: "/archive", icon: Archive },
];

const secondaryNav: NavItem[] = [
  { key: "statistics", href: "/statistics", icon: BarChart3 },
  { key: "export", href: "/export", icon: Download },
  { key: "backupRestore", href: "/backup-restore", icon: DatabaseBackup },
  {
    key: "fetchCovers",
    href: "/catalogue?cover=missing&view=tiles&select=1",
    icon: ImageIcon,
  },
];

export function AppShell({
  familyName,
  currentFamilyId,
  isAppAdmin = false,
  families = [],
  children,
}: {
  familyName: string;
  currentFamilyId?: string | null;
  isAppAdmin?: boolean;
  families?: FamilyOption[];
  children: React.ReactNode;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const navLink = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={() => {
          if (item.key === "fetchCovers" && currentFamilyId) {
            try {
              window.sessionStorage.removeItem(
                coverSelectionKey(currentFamilyId),
              );
              window.dispatchEvent(new Event(COVER_SELECTION_EVENT));
            } catch {
              // Ignore storage failures.
            }
          }
          setOpen(false);
        }}
        className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
          isActive(item.href)
            ? "bg-primary/10 font-medium text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <Icon className="h-4 w-4" />
        {t(item.key)}
      </Link>
    );
  };

  return (
    <div className="min-h-screen">
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          {isAppAdmin ? (
            <FamilyMenu
              families={families}
              currentFamilyId={currentFamilyId}
              currentFamilyName={familyName}
              onSuccess={() => setOpen(false)}
            />
          ) : (
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight">Tsundoku</p>
              <p className="truncate text-xs text-muted-foreground">
                {familyName}
              </p>
            </div>
          )}
          <button
            type="button"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Library
          </p>
          {primaryNav.map(navLink)}
          <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Data
          </p>
          {secondaryNav.map(navLink)}
        </nav>
      </aside>

      <div className="flex min-h-screen flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur md:px-6">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-md p-2 text-muted-foreground hover:bg-muted md:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <LanguageSwitcher />
          <ThemeToggle />
          <UserMenu />
        </header>

        <main className="flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
