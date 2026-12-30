"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  FamilySwitcher,
  type FamilyOption,
} from "@/components/family-switcher";
import { authClient } from "@/lib/auth-client";

type Invitation = {
  id: string;
  organizationName: string;
  email: string;
  expiresAt: string;
};

export function OnboardingClient({
  email,
  invitations,
  appAdminFamilies,
}: {
  email: string;
  invitations: Invitation[];
  appAdminFamilies: FamilyOption[];
}) {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const [familyName, setFamilyName] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createFamily(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending("create");

    const slug =
      familyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "family";
    const suffix = Math.random().toString(36).slice(2, 7);

    const { data, error: createError } = await authClient.organization.create({
      name: familyName,
      slug: `${slug}-${suffix}`,
    });

    if (createError) {
      setError(createError.message ?? t("createFamily"));
      setPending(null);
      return;
    }

    if (data) {
      await authClient.organization.setActive({ organizationId: data.id });
    }

    router.replace("/home");
    router.refresh();
  }

  async function acceptInvitation(invitationId: string) {
    setError(null);
    setPending(invitationId);

    const { error: acceptError } = await authClient.organization.acceptInvitation(
      { invitationId },
    );

    if (acceptError) {
      setError(acceptError.message ?? t("accept"));
      setPending(null);
      return;
    }

    router.replace("/home");
    router.refresh();
  }

  async function rejectInvitation(invitationId: string) {
    setError(null);
    setPending(invitationId);

    const { error: rejectError } = await authClient.organization.rejectInvitation(
      { invitationId },
    );

    setPending(null);

    if (rejectError) {
      setError(rejectError.message ?? t("reject"));
      return;
    }

    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("signedInAs", { email })}
        </p>
      </div>

      {appAdminFamilies.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">{t("appAdminTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("appAdminDescription")}
          </p>
          <div className="mt-4">
            <FamilySwitcher families={appAdminFamilies} />
          </div>
        </section>
      )}

      {invitations.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">{t("pendingInvitations")}</h2>
          <ul className="mt-3 space-y-3">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {invitation.organizationName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {invitation.email}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => acceptInvitation(invitation.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t("accept")}
                  </button>
                  <button
                    type="button"
                    disabled={pending !== null}
                    onClick={() => rejectInvitation(invitation.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    {t("reject")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("createFamily")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("createFamilyDescription")}
        </p>
        <form onSubmit={createFamily} className="mt-4 flex gap-2">
          <input
            type="text"
            required
            value={familyName}
            onChange={(event) => setFamilyName(event.target.value)}
            placeholder={t("familyName")}
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={pending !== null}
            className="shrink-0 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {t("create")}
          </button>
        </form>
        {invitations.length === 0 && (
          <p className="mt-4 text-xs text-muted-foreground">{t("noInvitations")}</p>
        )}
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
