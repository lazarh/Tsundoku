"use client";

import { ExternalLink, Image as ImageIcon, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";

type CoverCandidate = {
  coverUrl: string;
  title: string;
  authors: string[];
  isbn?: string | null;
  score: number;
};

type ApplyFailurePayload = {
  error?: string;
  reason?: string;
  status?: number | null;
  host?: string | null;
};

function blockedStatus(status: number | null | undefined): boolean {
  return status === 403 || status === 429 || status === 451;
}

export function BookCoverPicker({
  bookId,
  locale,
  currentCoverPath,
}: {
  bookId: string;
  locale: string;
  currentCoverPath: string | null;
}) {
  const t = useTranslations("bookCover");
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<CoverCandidate[] | null>(null);
  const [currentPath, setCurrentPath] = useState<string | null>(currentCoverPath);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applyingUrl, setApplyingUrl] = useState<string | null>(null);

  function describeApplyFailure(payload: ApplyFailurePayload): string {
    const host = payload.host || t("unknownSource");
    const status = payload.status ?? null;
    switch (payload.reason) {
      case "http_error":
        if (blockedStatus(status)) {
          return t("applyErrorBlocked", {
            status: status ?? "",
            host,
          });
        }
        return t("applyErrorHttp", { status: status ?? "", host });
      case "timeout":
        return t("applyErrorTimeout", { host });
      case "network":
        return t("applyErrorNetwork");
      case "too_large":
        return t("applyErrorTooLarge");
      case "unsupported_format":
        return t("applyErrorUnsupportedFormat", { host });
      case "not_image":
        return t("applyErrorNotImage", { host });
      case "blocked_url":
      case "blocked_redirect":
        return t("applyErrorBlockedHost");
      case "empty":
        return t("applyErrorEmpty", { host });
      default:
        return t("applyError");
    }
  }

  async function loadCandidates() {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/covers/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, locale }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as {
        candidates?: CoverCandidate[];
        currentCoverPath?: string | null;
      };
      if (!Array.isArray(payload.candidates)) {
        throw new Error("Invalid response");
      }
      setCandidates(payload.candidates);
      setCurrentPath(payload.currentCoverPath ?? null);
    } catch {
      setLoadError(t("loadError"));
    } finally {
      setLoading(false);
    }
  }

  function openPicker() {
    setOpen(true);
    setLoadError(null);
    setApplyError(null);
    if (candidates === null && !loading) {
      void loadCandidates();
    }
  }

  async function applyCandidate(candidate: CoverCandidate) {
    if (applyingUrl) return;
    setApplyingUrl(candidate.coverUrl);
    setApplyError(null);
    try {
      const response = await fetch("/api/covers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, coverUrl: candidate.coverUrl, locale }),
      });
      if (!response.ok) {
        const payload = (await response
          .json()
          .catch(() => null)) as ApplyFailurePayload | null;
        setApplyError(describeApplyFailure(payload ?? {}));
        return;
      }
      const payload = (await response.json()) as { coverPath?: string };
      if (payload.coverPath) setCurrentPath(payload.coverPath);
      setOpen(false);
      router.refresh();
    } catch {
      setApplyError(t("applyError"));
    } finally {
      setApplyingUrl(null);
    }
  }

  const buttonClass =
    "inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
  const primaryClass =
    "inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <>
      <button type="button" onClick={openPicker} className={buttonClass}>
        <ImageIcon className="h-4 w-4" />
        {t("suggest")}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            if (!applyingUrl) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cover-picker-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="cover-picker-title"
                  className="text-lg font-semibold tracking-tight"
                >
                  {t("title")}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("hint")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={applyingUrl !== null}
                aria-label={t("close")}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                {t("loading")}
              </div>
            ) : loadError ? (
              <div className="mt-4 space-y-3">
                <p
                  role="alert"
                  className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400"
                >
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadCandidates()}
                  className={buttonClass}
                >
                  {t("retry")}
                </button>
              </div>
            ) : candidates && candidates.length === 0 ? (
              <div className="mt-4 space-y-3">
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("empty")}
                </p>
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => void loadCandidates()}
                    className={buttonClass}
                  >
                    {t("retry")}
                  </button>
                </div>
              </div>
            ) : candidates ? (
              <div className="mt-4 space-y-4">
                {applyError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400"
                  >
                    <p className="min-w-0 flex-1">{applyError}</p>
                    <Link
                      href={`/catalogue/${bookId}/edit`}
                      className="shrink-0 rounded-md border border-current px-2 py-1 text-xs font-medium hover:bg-red-500/10"
                    >
                      {t("uploadManually")}
                    </Link>
                  </div>
                )}

                {currentPath && (
                  <section className="rounded-lg border border-border p-3">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t("currentCover")}
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="aspect-[2/3] w-16 shrink-0 overflow-hidden rounded border border-border bg-muted">
                        <img
                          src={`/api/images/${currentPath}`}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  </section>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {candidates.map((candidate, index) => {
                    const key = candidate.coverUrl;
                    return (
                      <section
                        key={key}
                        className="flex flex-col gap-2 rounded-lg border border-border p-2"
                      >
                        <div className="aspect-[2/3] overflow-hidden rounded-md border border-border bg-muted">
                          <img
                            src={candidate.coverUrl}
                            alt={t("candidateAlt", {
                              index: index + 1,
                            })}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-h-0 flex-1 space-y-0.5">
                          <p className="line-clamp-2 text-xs font-medium">
                            {candidate.title}
                          </p>
                          {candidate.authors.length > 0 && (
                            <p className="line-clamp-1 text-[11px] text-muted-foreground">
                              {candidate.authors.join(", ")}
                            </p>
                          )}
                          <a
                            href={candidate.coverUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            {t("openImage")}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => void applyCandidate(candidate)}
                          disabled={applyingUrl !== null}
                          className={`${primaryClass} w-full`}
                        >
                          {applyingUrl === key ? t("applying") : t("useCover")}
                        </button>
                      </section>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
