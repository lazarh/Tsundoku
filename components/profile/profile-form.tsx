"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import {
  deleteAllFamilyBooks,
  type CleanupBooksState,
} from "@/lib/actions/profile";
import { authClient } from "@/lib/auth-client";

export function ProfileForm({
  initialDisplayName,
  fallbackName,
  email,
  booksAdded,
  metadataMode,
  aiAvailable,
  totalBooks,
  canCleanup,
}: {
  initialDisplayName: string;
  fallbackName: string;
  email: string;
  booksAdded: number;
  metadataMode: string;
  aiAvailable: boolean;
  totalBooks: number;
  canCleanup: boolean;
}) {
  const t = useTranslations("profile");
  const common = useTranslations("common");
  const [cleanupState, cleanupAction, cleanupPending] = useActionState(
    deleteAllFamilyBooks,
    {} as CleanupBooksState,
  );
  const [displayName, setDisplayName] = useState(
    initialDisplayName || fallbackName,
  );
  const [mode, setMode] = useState(
    aiAvailable ? metadataMode : "google",
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("saving");

    const { error } = await authClient.updateUser({
      displayName,
      metadataMode: mode,
    });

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

        <fieldset>
          <legend className="mb-1 text-sm font-medium">
            {t("metadataSource")}
          </legend>
          <div className="space-y-2">
            <label
              className={`flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm ${
                aiAvailable ? "" : "opacity-50"
              }`}
            >
              <input
                type="radio"
                name="metadataMode"
                value="serper"
                checked={mode === "serper"}
                disabled={!aiAvailable}
                onChange={() => setMode("serper")}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">{t("metadataSerper")}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("metadataSerperDescription")}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm">
              <input
                type="radio"
                name="metadataMode"
                value="google"
                checked={mode === "google"}
                onChange={() => setMode("google")}
                className="mt-0.5"
              />
              <span>
                <span className="block font-medium">{t("metadataGoogle")}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("metadataGoogleDescription")}
                </span>
              </span>
            </label>
          </div>
          {!aiAvailable && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t("metadataUnavailable")}
            </p>
          )}
        </fieldset>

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

      {canCleanup && (
        <section className="rounded-xl border border-red-200 bg-card p-5 dark:border-red-900/50">
          <h2 className="text-sm font-semibold text-red-700 dark:text-red-300">
            {t("cleanupTitle")}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("cleanupDescription", { count: totalBooks })}
          </p>

          <form action={cleanupAction} className="mt-4">
            <ConfirmSubmitButton
              message={t("cleanupConfirm", { count: totalBooks })}
              disabled={cleanupPending || totalBooks === 0}
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
            >
              {cleanupPending ? t("cleanupPending") : t("cleanupButton")}
            </ConfirmSubmitButton>
          </form>

          {cleanupState.ok && (
            <p className="mt-3 text-sm text-green-600">
              {t("cleanupSuccess", { count: cleanupState.deleted ?? 0 })}
            </p>
          )}
          {cleanupState.error && (
            <p className="mt-3 text-sm text-red-600">
              {cleanupState.error === "forbidden"
                ? t("cleanupForbidden")
                : t("cleanupError")}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
