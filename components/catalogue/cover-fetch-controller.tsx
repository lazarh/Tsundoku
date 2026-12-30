"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { BookTile, type TileBook } from "@/components/catalogue/book-tile";
import {
  COVER_SELECTION_EVENT,
  coverSelectionKey,
  MAX_COVERS_PER_RUN,
  planCoverRun,
  type CoverFetchResult,
} from "@/lib/cover-fetch";
import type { CoverCandidate } from "@/lib/cover-matching";
import { useMounted } from "@/lib/use-mounted";

type ReviewItem = {
  bookId: string;
  title: string;
  authors: string[];
  candidates: CoverCandidate[];
};

type RunSummary = {
  updated: number;
  review: number;
  noMatch: number;
  failed: number;
};

function readStoredSelection(storageKey: string): string | null {
  try {
    return window.sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function parseSelection(raw: string | null): Set<string> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((value) => typeof value === "string")
    ) {
      return new Set(parsed);
    }
  } catch {
    // Ignore malformed values and fall back to the default selection.
  }
  return null;
}

function writeSelection(storageKey: string, selection: Set<string>) {
  try {
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify([...selection]),
    );
    window.dispatchEvent(new Event(COVER_SELECTION_EVENT));
  } catch {
    // Ignore storage failures (private mode, quotas, …).
  }
}

function subscribeToSelection(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(COVER_SELECTION_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(COVER_SELECTION_EVENT, callback);
  };
}

export function CoverFetchController({
  familyId,
  visibleBooks,
  matchingIds,
  paidLookup,
}: {
  familyId: string;
  visibleBooks: TileBook[];
  matchingIds: string[];
  paidLookup: boolean;
}) {
  const t = useTranslations("coverFetch");
  const locale = useLocale();
  const router = useRouter();
  const storageKey = coverSelectionKey(familyId);
  const mounted = useMounted();
  const storedRaw = useSyncExternalStore(
    subscribeToSelection,
    () => readStoredSelection(storageKey),
    () => null,
  );
  const storedSelection = parseSelection(storedRaw);
  const selectedIds = storedSelection ?? new Set(matchingIds);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const cancelRef = useRef(false);

  useEffect(() => {
    if (readStoredSelection(storageKey) === null) {
      writeSelection(storageKey, new Set(matchingIds));
    }
  }, [matchingIds, storageKey]);

  const selectedCount = selectedIds.size;
  const runCount = Math.min(MAX_COVERS_PER_RUN, selectedCount);

  function toggleBook(bookId: string) {
    if (running) return;
    const next = new Set(selectedIds);
    if (next.has(bookId)) next.delete(bookId);
    else next.add(bookId);
    writeSelection(storageKey, next);
  }

  function selectAllMatching() {
    if (running) return;
    const next = new Set(selectedIds);
    for (const id of matchingIds) next.add(id);
    writeSelection(storageKey, next);
  }

  function clearSelection() {
    if (running) return;
    writeSelection(storageKey, new Set());
  }

  function cancelRun() {
    cancelRef.current = true;
    setCancelRequested(true);
  }

  async function startRun() {
    setConfirmOpen(false);
    const { runIds, chunks } = planCoverRun(Array.from(selectedIds));
    if (runIds.length === 0) return;

    setRunning(true);
    setCancelRequested(false);
    cancelRef.current = false;
    setBatchError(null);
    setApplyError(null);
    setProgress({ done: 0, total: runIds.length });
    setSummary({ updated: 0, review: 0, noMatch: 0, failed: 0 });

    let done = 0;
    let processedAny = false;
    let updatedCount = 0;
    let reviewCount = 0;
    let noMatchCount = 0;
    let failedCount = 0;
    let anyUpdated = false;
    const remaining = new Set(selectedIds);

    try {
      for (const chunk of chunks) {
        if (cancelRef.current) {
          break;
        }

        let results: CoverFetchResult[] | null = null;
        try {
          const response = await fetch("/api/covers/fetch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bookIds: chunk, locale }),
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const payload = (await response.json()) as {
            results?: CoverFetchResult[];
          };
          if (!Array.isArray(payload.results)) {
            throw new Error("Invalid response");
          }
          results = payload.results;
        } catch (error) {
          console.warn("cover fetch chunk failed", error);
          setBatchError(t("batchError"));
          failedCount += chunk.length;
          done += chunk.length;
          setSummary({
            updated: updatedCount,
            review: reviewCount,
            noMatch: noMatchCount,
            failed: failedCount,
          });
          setProgress({ done, total: runIds.length });
          break;
        }

        processedAny = true;
        const resultById = new Map(results.map((result) => [result.id, result]));
        const newReviews: ReviewItem[] = [];
        const removeIds: string[] = [];

        for (const id of chunk) {
          const result = resultById.get(id);
          if (!result) {
            failedCount += 1;
            continue;
          }
          removeIds.push(id);
          if (result.status === "updated") {
            updatedCount += 1;
            anyUpdated = true;
          } else if (result.status === "needs-review") {
            reviewCount += 1;
            newReviews.push({
              bookId: result.id,
              title: result.title,
              authors: result.authors,
              candidates: result.candidates,
            });
          } else if (result.status === "no-match") {
            noMatchCount += 1;
          } else {
            failedCount += 1;
          }
        }

        if (removeIds.length > 0) {
          for (const id of removeIds) remaining.delete(id);
          writeSelection(storageKey, remaining);
        }
        if (newReviews.length > 0) {
          setReviews((previous) => [
            ...previous.filter(
              (item) => !newReviews.some((entry) => entry.bookId === item.bookId),
            ),
            ...newReviews,
          ]);
        }

        done += chunk.length;
        setProgress({ done, total: runIds.length });
        setSummary({
          updated: updatedCount,
          review: reviewCount,
          noMatch: noMatchCount,
          failed: failedCount,
        });

        if (cancelRef.current) {
          break;
        }
      }
    } finally {
      setRunning(false);
      setCancelRequested(false);
      cancelRef.current = false;
      if (!processedAny && failedCount === 0) {
        setSummary(null);
      }
      if (anyUpdated) {
        router.refresh();
      }
    }
  }

  async function applyReview(item: ReviewItem, candidate: CoverCandidate) {
    if (applying) return;
    const key = `${item.bookId}:${candidate.coverUrl}`;
    setApplying(key);
    setApplyError(null);
    try {
      const response = await fetch("/api/covers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: item.bookId,
          coverUrl: candidate.coverUrl,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setReviews((previous) =>
        previous.filter((entry) => entry.bookId !== item.bookId),
      );
      if (reviews.length <= 1) setReviewOpen(false);
      setSummary((previous) =>
        previous
          ? {
              ...previous,
              review: Math.max(0, previous.review - 1),
              updated: previous.updated + 1,
            }
          : previous,
      );
      router.refresh();
    } catch {
      setApplyError(t("applyFailed"));
    } finally {
      setApplying(null);
    }
  }

  function skipReview(bookId: string) {
    if (applying) return;
    setApplyError(null);
    setReviews((previous) =>
      previous.filter((entry) => entry.bookId !== bookId),
    );
    if (reviews.length <= 1) setReviewOpen(false);
    setSummary((previous) =>
      previous
        ? { ...previous, review: Math.max(0, previous.review - 1) }
        : previous,
    );
  }

  const buttonClass =
    "rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
  const primaryButtonClass =
    "rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">
              {t("selectedCount", { count: selectedCount })}
            </p>
            <p className="text-xs text-muted-foreground">
              {paidLookup ? t("costAi") : t("costGoogle")}
            </p>
            <p className="text-xs text-muted-foreground">{t("runLimit")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAllMatching}
              disabled={!mounted || running}
              className={buttonClass}
            >
              {t("selectAll")}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              disabled={!mounted || running || selectedCount === 0}
              className={buttonClass}
            >
              {t("clear")}
            </button>
            {running ? (
              <button
                type="button"
                onClick={cancelRun}
                disabled={cancelRequested}
                className={buttonClass}
              >
                {cancelRequested ? t("stopRequested") : t("cancel")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!mounted || selectedCount === 0}
                className={primaryButtonClass}
              >
                {summary && selectedCount > 0
                  ? t("continue", { count: selectedCount })
                  : t("fetch")}
              </button>
            )}
            {reviews.length > 0 && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                disabled={running}
                className={buttonClass}
              >
                {t("reviewButton", { count: reviews.length })}
              </button>
            )}
          </div>
        </div>

        {running && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              {t("processing", {
                done: progress.done,
                total: progress.total,
              })}
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{
                  width: `${
                    progress.total > 0
                      ? Math.round((progress.done / progress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {summary && (
          <div className="flex flex-wrap gap-2 text-xs">
            {summary.updated > 0 && (
              <span className="rounded-full bg-emerald-500/10 px-2 py-1 font-medium text-emerald-700 dark:text-emerald-400">
                {t("summaryUpdated", { count: summary.updated })}
              </span>
            )}
            {summary.review > 0 && (
              <span className="rounded-full bg-amber-500/10 px-2 py-1 font-medium text-amber-700 dark:text-amber-400">
                {t("summaryReview", { count: summary.review })}
              </span>
            )}
            {summary.noMatch > 0 && (
              <span className="rounded-full bg-muted px-2 py-1 font-medium text-muted-foreground">
                {t("summaryNoMatch", { count: summary.noMatch })}
              </span>
            )}
            {summary.failed > 0 && (
              <span className="rounded-full bg-red-500/10 px-2 py-1 font-medium text-red-700 dark:text-red-400">
                {t("summaryFailed", { count: summary.failed })}
              </span>
            )}
          </div>
        )}

        {batchError && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {batchError}
          </p>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visibleBooks.map((book) => (
          <BookTile
            key={book.id}
            book={book}
            selection={{
              selected: selectedIds.has(book.id),
              onToggle: () => toggleBook(book.id),
              label: t("selectBook", { title: book.title }),
              disabled: !mounted || running,
            }}
          />
        ))}
      </ul>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cover-fetch-confirm-title"
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="cover-fetch-confirm-title"
              className="text-lg font-semibold tracking-tight"
            >
              {t("confirmTitle", { count: runCount })}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("confirmBody")}
            </p>
            {selectedCount > MAX_COVERS_PER_RUN && (
              <p className="mt-2 text-sm text-muted-foreground">
                {t("confirmRemaining", {
                  count: selectedCount - MAX_COVERS_PER_RUN,
                })}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {paidLookup
                ? t("confirmCostAi", { serper: runCount * 2, ai: runCount })
                : t("confirmCostGoogle")}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className={buttonClass}
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={startRun}
                className={primaryButtonClass}
              >
                {t("confirmAction")}
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewOpen && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setReviewOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="cover-review-title"
            className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-border bg-card shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 id="cover-review-title" className="font-semibold tracking-tight">
                {t("reviewTitle")}
              </h2>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className={buttonClass}
              >
                {t("close")}
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {applyError && (
                <p
                  role="alert"
                  className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400"
                >
                  {applyError}
                </p>
              )}
              {reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("reviewEmpty")}
                </p>
              ) : (
                reviews.map((item) => (
                  <section
                    key={item.bookId}
                    className="rounded-lg border border-border p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-medium">{item.title}</h3>
                        <p className="text-xs text-muted-foreground">
                          {item.authors.join(", ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => skipReview(item.bookId)}
                        disabled={applying !== null}
                        className={buttonClass}
                      >
                        {t("skip")}
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {item.candidates.map((candidate, index) => {
                        const candidateKey = `${item.bookId}:${candidate.coverUrl}`;
                        return (
                          <div key={candidate.coverUrl} className="space-y-2">
                            <div className="aspect-[2/3] overflow-hidden rounded-md border border-border bg-muted">
                              <img
                                src={candidate.coverUrl}
                                alt={t("candidateAlt", {
                                  index: index + 1,
                                  title: item.title,
                                })}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="space-y-0.5">
                              <p className="line-clamp-2 text-xs font-medium">
                                {candidate.title}
                              </p>
                              {candidate.authors.length > 0 && (
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {candidate.authors.join(", ")}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => applyReview(item, candidate)}
                              disabled={applying !== null}
                              className={`${primaryButtonClass} w-full px-2 py-1.5 text-xs`}
                            >
                              {applying === candidateKey
                                ? t("applying")
                                : t("useCover")}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
