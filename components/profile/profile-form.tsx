"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function ProfileForm({
  initialDisplayName,
  fallbackName,
  email,
  booksAdded,
}: {
  initialDisplayName: string;
  fallbackName: string;
  email: string;
  booksAdded: number;
}) {
  const t = useTranslations("profile");
  const common = useTranslations("common");
  const [displayName, setDisplayName] = useState(
    initialDisplayName || fallbackName,
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("saving");

    const { error } = await authClient.updateUser({ displayName });

    setState(error ? "error" : "saved");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-border bg-card p-5"
      >
        <div>
          <label
            htmlFor="displayName"
            className="mb-1 block text-sm font-medium"
          >
            {t("displayName")}
          </label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">{t("email")}</label>
          <p className="text-sm text-muted-foreground">{email}</p>
        </div>

        {state === "saved" && (
          <p className="text-sm text-green-600">{t("saved")}</p>
        )}
        {state === "error" && (
          <p className="text-sm text-red-600">{t("saveFailed")}</p>
        )}

        <button
          type="submit"
          disabled={state === "saving"}
          className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {common("save")}
        </button>
      </form>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">{t("statsTitle")}</h2>
        <div className="mt-4">
          <p className="text-sm text-muted-foreground">{t("booksAdded")}</p>
          <p className="mt-1 text-2xl font-semibold">{booksAdded}</p>
        </div>
      </section>
    </div>
  );
}
