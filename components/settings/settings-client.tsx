"use client";

import { Monitor, Moon, Send, Sun } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useState } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  FamilySwitcher,
  type FamilyOption,
} from "@/components/family-switcher";
import { authClient } from "@/lib/auth-client";
import { useMounted } from "@/lib/use-mounted";

type Member = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
};

export function SettingsClient({
  familyId,
  familyName,
  isAppAdmin,
  allFamilies,
  canInvite,
  members,
  invitations,
}: {
  familyId: string;
  familyName: string;
  isAppAdmin: boolean;
  allFamilies: FamilyOption[];
  canInvite: boolean;
  members: Member[];
  invitations: Invitation[];
}) {
  const t = useTranslations("settings");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const mounted = useMounted();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteState, setInviteState] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );

  function switchLocale(nextLocale: string) {
    router.replace(pathname, { locale: nextLocale });
  }

  async function sendInvitation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteState("sending");

    const { error } = await authClient.organization.inviteMember({
      email: inviteEmail,
      role: "member",
      organizationId: familyId,
    });

    if (error) {
      setInviteState("error");
      return;
    }

    setInviteEmail("");
    setInviteState("sent");
    router.refresh();
  }

  const themeOptions = [
    { key: "system", label: t("themeSystem"), icon: Monitor },
    { key: "light", label: t("themeLight"), icon: Sun },
    { key: "dark", label: t("themeDark"), icon: Moon },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      {isAppAdmin && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">{t("switchFamily")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("switchFamilyDescription")}
          </p>
          <div className="mt-4">
            <FamilySwitcher
              families={allFamilies}
              currentFamilyId={familyId}
            />
          </div>
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("language")}</h2>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => switchLocale("en")}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              locale === "en"
                ? "border-primary bg-primary/10 font-medium text-primary"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => switchLocale("bg")}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              locale === "bg"
                ? "border-primary bg-primary/10 font-medium text-primary"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            Български
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("theme")}</h2>
        <div className="mt-3 flex gap-2">
          {themeOptions.map((option) => {
            const Icon = option.icon;
            const active = mounted && (theme ?? "system") === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setTheme(option.key)}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
                  active
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                <Icon className="h-4 w-4" />
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("family")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{familyName}</p>

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("members")}
        </h3>
        <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{member.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {member.email}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                {member.role}
              </span>
            </li>
          ))}
        </ul>

        {invitations.length > 0 && (
          <>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("invite")}
            </h3>
            <ul className="mt-2 space-y-2">
              {invitations.map((invitation) => (
                <li
                  key={invitation.id}
                  className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-2 text-sm"
                >
                  <span className="truncate text-muted-foreground">
                    {invitation.email}
                  </span>
                  <span className="ml-3 shrink-0 text-xs text-muted-foreground">
                    {invitation.role}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {canInvite ? (
          <form onSubmit={sendInvitation} className="mt-5">
            <label
              htmlFor="invite-email"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {t("inviteEmail")}
            </label>
            <div className="flex gap-2">
              <input
                id="invite-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={inviteState === "sending"}
                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {t("sendInvite")}
              </button>
            </div>
            {inviteState === "sent" && (
              <p className="mt-2 text-sm text-green-600">{t("inviteSent")}</p>
            )}
            {inviteState === "error" && (
              <p className="mt-2 text-sm text-red-600">{t("inviteFailed")}</p>
            )}
          </form>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">{t("ownerOnly")}</p>
        )}
      </section>
    </div>
  );
}
