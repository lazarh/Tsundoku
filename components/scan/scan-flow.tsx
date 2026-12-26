"use client";

import { Camera, Flashlight, FlashlightOff, ImageUp, Loader2, RotateCcw, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { BookForm, type BookFormInitial } from "@/components/books/book-form";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import {
  createScannedBooks,
  type ScanBulkState,
  type ScannedBookInput,
} from "@/lib/actions/scan";
import { normalizeIsbn } from "@/lib/isbn";

type ScanResult = {
  source: "openlibrary" | "googlebooks" | "serper";
  title: string;
  subtitle?: string;
  authors: string[];
  publisher?: string;
  placeOfPublication?: string;
  publicationYear?: number;
  isbn?: string;
  languageCode?: string;
  numPages?: number;
  dimensions?: string;
  genre?: string;
  notes?: string;
  listPriceMinor?: number;
  coverUrl?: string;
};

type Duplicate = { id: string; title: string };
type QueueStatus = "loading" | "ready" | "none" | "duplicate" | "error";

type CoverExtraction = {
  isbn?: string;
  title?: string;
  authors: string[];
  languageCode?: string;
};

type QueueItem = {
  id: string;
  isbn: string;
  status: QueueStatus;
  results: ScanResult[];
  duplicate?: Duplicate;
};

type CollectionOption = { id: string; name: string };

type TorchCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
  exposureMode?: string[];
};

function initialFrom(isbn: string, result?: ScanResult): BookFormInitial {
  return {
    title: result?.title ?? "",
    subtitle: result?.subtitle,
    authorsText: result?.authors?.join(", ") ?? "",
    isbn: result?.isbn ?? isbn,
    publisher: result?.publisher,
    placeOfPublication: result?.placeOfPublication,
    publicationYear: result?.publicationYear ?? null,
    numPages: result?.numPages ?? null,
    dimensions: result?.dimensions,
    genre: result?.genre,
    notes: result?.notes,
    listPriceMinor: result?.listPriceMinor ?? null,
    languageCode:
      result?.languageCode ??
      (isbn.startsWith("978954") || isbn.startsWith("978619") ? "bg" : "en"),
    coverUrl: result?.coverUrl,
    status: "CATALOGUE",
  };
}

export function ScanFlow({
  locale,
  collections,
}: {
  locale: string;
  collections: CollectionOption[];
}) {
  const t = useTranslations("scan");
  const common = useTranslations("common");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<{ reset: () => void } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const handlerRef = useRef<(code: string) => void>(() => {});
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const coverPreviewRef = useRef<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [keepScanning, setKeepScanning] = useState(true);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [slowHint, setSlowHint] = useState(false);
  const [flashDetected, setFlashDetected] = useState(false);
  const [lastDetection, setLastDetection] = useState<{
    code: string;
    at: number;
  } | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [reviewing, setReviewing] = useState<QueueItem | null>(null);
  const [prefill, setPrefill] = useState<{
    isbn: string;
    result?: ScanResult;
    itemId?: string;
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [bulkState, bulkAction, bulkPending] = useActionState(
    async (previous: ScanBulkState, formData: FormData) => {
      const result = await createScannedBooks(previous, formData);
      if (result.ok) {
        setQueue([]);
        setReviewing(null);
        setPrefill(null);
        setMessage(null);
        setSuccess(
          t("createAllSuccess", {
            created: result.created ?? 0,
            skipped: result.skipped ?? 0,
          }),
        );
      }
      return result;
    },
    {} as ScanBulkState,
  );

  const [searchMode, setSearchMode] = useState<"isbn" | "title">("isbn");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ScanResult[] | null>(null);
  const [searchDuplicate, setSearchDuplicate] = useState<Duplicate | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [coverPhoto, setCoverPhoto] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverResults, setCoverResults] = useState<ScanResult[] | null>(null);
  const [coverExtraction, setCoverExtraction] = useState<CoverExtraction | null>(
    null,
  );
  const [coverDuplicate, setCoverDuplicate] = useState<Duplicate | null>(null);

  async function lookupItem(id: string, isbn: string) {
    try {
      const response = await fetch(
        `/api/scan/lookup?isbn=${encodeURIComponent(isbn)}&lang=${encodeURIComponent(locale)}`,
      );
      if (!response.ok) throw new Error();
      const data = (await response.json()) as {
        duplicate: Duplicate | null;
        results: ScanResult[];
      };
      setQueue((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: data.duplicate
                  ? "duplicate"
                  : data.results.length > 0
                    ? "ready"
                    : "none",
                results: data.results,
                duplicate: data.duplicate ?? undefined,
              }
            : item,
        ),
      );
    } catch {
      setQueue((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, status: "error" } : item,
        ),
      );
    }
  }

  function startSlowHintTimer() {
    if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    slowHintTimerRef.current = setTimeout(() => setSlowHint(true), 10_000);
  }

  function clearSlowHintTimer() {
    if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    slowHintTimerRef.current = null;
  }

  function playFeedback() {
    const context = audioRef.current;
    if (context) {
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = 1180;
        gain.gain.setValueAtTime(0.0001, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          context.currentTime + 0.12,
        );
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.13);
      } catch {
        // Audio feedback is best-effort.
      }
    }
    navigator.vibrate?.(50);
  }

  function handleCode(raw: string) {
    const isbn = normalizeIsbn(raw);
    if (!isbn) {
      setMessage(t("notBookBarcode"));
      return;
    }

    const now = Date.now();
    if (lastScanRef.current.code === isbn && now - lastScanRef.current.at < 2500) {
      return;
    }
    lastScanRef.current = { code: isbn, at: now };
    setMessage(null);
    setSuccess(null);
    setLastDetection({ code: isbn, at: now });
    setFlashDetected(true);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashDetected(false), 900);
    setSlowHint(false);
    startSlowHintTimer();
    playFeedback();

    const id = `${isbn}-${now}`;
    setQueue((previous) => [
      { id, isbn, status: "loading", results: [] },
      ...previous,
    ]);
    void lookupItem(id, isbn);

    if (!keepScanning) stopCamera();
  }

  useEffect(() => {
    handlerRef.current = handleCode;
  });

  async function startCamera() {
    if (startingRef.current || scanning) return;
    startingRef.current = true;
    setCameraError(false);
    setMessage(null);

    try {
      const { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } =
        await import("@zxing/library");

      const hints = new Map();
      hints.set(DecodeHintType.TRY_HARDER, true);
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
      ]);

      const reader = new BrowserMultiFormatReader(hints, 200);
      readerRef.current = reader;

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        return;
      }

      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as
        | TorchCapabilities
        | undefined;
      setTorchAvailable(Boolean(capabilities?.torch));

      try {
        const advanced: MediaTrackConstraintSet[] = [];
        if (capabilities?.focusMode?.includes("continuous")) {
          advanced.push({ focusMode: "continuous" } as MediaTrackConstraintSet);
        }
        if (capabilities?.exposureMode?.includes("continuous")) {
          advanced.push({
            exposureMode: "continuous",
          } as MediaTrackConstraintSet);
        }
        if (advanced.length > 0) await track.applyConstraints({ advanced });
      } catch {
        // Continuous autofocus/exposure is optional.
      }

      if (!audioRef.current) {
        const AudioContextClass =
          window.AudioContext ??
          (
            window as unknown as {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;
        if (AudioContextClass) audioRef.current = new AudioContextClass();
      }
      void audioRef.current?.resume();

      video.srcObject = stream;
      await video.play();
      setScanning(true);
      startSlowHintTimer();

      reader
        .decodeFromStream(stream, video, (result) => {
          if (result) handlerRef.current(result.getText());
        })
        .catch(() => {
          if (streamRef.current) {
            setCameraError(true);
            setScanning(false);
          }
        });
    } catch {
      setCameraError(true);
      setScanning(false);
    } finally {
      startingRef.current = false;
    }
  }

  function stopCamera() {
    readerRef.current?.reset();
    readerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
    setTorchOn(false);
    setTorchAvailable(false);
    setSlowHint(false);
    clearSlowHintTimer();
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;

    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }],
      } as unknown as MediaTrackConstraints);
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  useEffect(() => {
    return () => {
      readerRef.current?.reset();
      readerRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      clearSlowHintTimer();
      if (coverPreviewRef.current) {
        URL.revokeObjectURL(coverPreviewRef.current);
        coverPreviewRef.current = null;
      }
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  async function runSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchError(null);
    setSearchResults(null);
    setSearchDuplicate(null);
    setSearching(true);

    try {
      if (searchMode === "isbn") {
        const isbn = normalizeIsbn(searchQuery);
        if (!isbn) {
          setSearchError(t("invalidIsbn"));
          return;
        }
        const response = await fetch(
          `/api/scan/lookup?isbn=${encodeURIComponent(isbn)}&lang=${encodeURIComponent(locale)}`,
        );
        if (!response.ok) throw new Error();
        const data = (await response.json()) as {
          duplicate: Duplicate | null;
          results: ScanResult[];
        };
        setSearchDuplicate(data.duplicate ?? null);
        setSearchResults(data.results);
        if (data.results.length === 0 && !data.duplicate) {
          setSearchError(t("noResults"));
        }
      } else {
        const response = await fetch(
          `/api/scan/lookup?q=${encodeURIComponent(searchQuery)}&lang=${encodeURIComponent(locale)}`,
        );
        if (!response.ok) throw new Error();
        const data = (await response.json()) as { results: ScanResult[] };
        setSearchResults(data.results);
        if (data.results.length === 0) setSearchError(t("noResults"));
      }
    } catch {
      setSearchError(t("searchError"));
    } finally {
      setSearching(false);
    }
  }

  function review(item: QueueItem) {
    stopCamera();
    setReviewing(item);
    setPrefill(null);
    setSearchResults(null);
    setSearchError(null);
  }

  function resetCover() {
    if (coverPreviewRef.current) {
      URL.revokeObjectURL(coverPreviewRef.current);
      coverPreviewRef.current = null;
    }
    setCoverPhoto(null);
    setCoverPreview(null);
    setCoverBusy(false);
    setCoverError(null);
    setCoverResults(null);
    setCoverExtraction(null);
    setCoverDuplicate(null);
  }

  function applyResult(result: ScanResult, isbn: string, itemId?: string) {
    stopCamera();
    resetCover();
    setPrefill({ isbn: result.isbn ?? isbn, result, itemId });
    setReviewing(null);
    setSearchResults(null);
  }

  function manualEntry(isbn: string, itemId?: string) {
    stopCamera();
    resetCover();
    setPrefill({ isbn, itemId });
    setReviewing(null);
    setSearchResults(null);
  }

  function openCoverPicker() {
    stopCamera();
    setCoverError(null);
    coverInputRef.current?.click();
  }

  function handleCoverSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    resetCover();
    if (!file.type.startsWith("image/")) {
      setCoverError(t("coverErrorInvalid"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setCoverError(t("coverErrorTooLarge"));
      return;
    }

    const url = URL.createObjectURL(file);
    coverPreviewRef.current = url;
    setCoverPhoto(file);
    setCoverPreview(url);
  }

  function retakeCover() {
    if (coverBusy) return;
    openCoverPicker();
  }

  async function searchCover() {
    if (!coverPhoto || coverBusy) return;

    setCoverBusy(true);
    setCoverError(null);
    setCoverResults(null);
    setCoverExtraction(null);
    setCoverDuplicate(null);

    try {
      const body = new FormData();
      body.append("cover", coverPhoto);
      const response = await fetch(
        `/api/scan/cover?lang=${encodeURIComponent(locale)}`,
        { method: "POST", body },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        extraction?: CoverExtraction;
        duplicate?: Duplicate | null;
        results?: ScanResult[];
      } | null;

      if (!response.ok) {
        switch (data?.error) {
          case "ai_unavailable":
            setCoverError(t("coverErrorAi"));
            break;
          case "unreadable":
            setCoverError(t("coverErrorUnreadable"));
            break;
          case "too_large":
            setCoverError(t("coverErrorTooLarge"));
            break;
          case "invalid":
            setCoverError(t("coverErrorInvalid"));
            break;
          default:
            setCoverError(t("coverError"));
        }
        return;
      }

      setCoverExtraction(data?.extraction ?? null);
      setCoverDuplicate(data?.duplicate ?? null);
      setCoverResults(data?.results ?? []);
    } catch {
      setCoverError(t("coverError"));
    } finally {
      setCoverBusy(false);
    }
  }

  function addCoverManually() {
    const extraction = coverExtraction;
    if (!extraction) return;

    stopCamera();
    if (extraction.title) {
      setPrefill({
        isbn: extraction.isbn ?? "",
        result: {
          source: "serper",
          title: extraction.title,
          authors: extraction.authors,
          isbn: extraction.isbn,
          languageCode: extraction.languageCode,
        },
      });
    } else {
      setPrefill({ isbn: extraction.isbn ?? "" });
    }
    setReviewing(null);
    setSearchResults(null);
    resetCover();
  }

  const bulkItems: ScannedBookInput[] = queue.flatMap((item) => {
    const result = item.results[0];
    if (item.status !== "ready" || !result) return [];

    return [
      {
        isbn: result.isbn ?? item.isbn,
        title: result.title,
        subtitle: result.subtitle,
        authors: result.authors,
        publisher: result.publisher,
        placeOfPublication: result.placeOfPublication,
        publicationYear: result.publicationYear,
        numPages: result.numPages,
        dimensions: result.dimensions,
        genre: result.genre,
        notes: result.notes,
        listPriceMinor: result.listPriceMinor,
        languageCode: result.languageCode,
        coverUrl: result.coverUrl,
      },
    ];
  });

  if (prefill) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setPrefill(null)}
          className="text-sm text-muted-foreground hover:underline"
        >
          ← {t("backToScan")}
        </button>
        <BookForm
          locale={locale}
          collections={collections}
          initial={initialFrom(prefill.isbn, prefill.result)}
          stayOnPage
          onSaved={() => {
            if (prefill.itemId) {
              setQueue((previous) =>
                previous.filter((item) => item.id !== prefill.itemId),
              );
            }
            setReviewing(null);
            setPrefill(null);
            setMessage(null);
            setSuccess(t("savedOne"));
          }}
        />
      </div>
    );
  }

  const resultList = (results: ScanResult[], isbn: string, itemId?: string) => (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {results.map((result, index) => (
        <li
          key={`${result.title}-${index}`}
          className="flex flex-wrap items-center gap-3 px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{result.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {result.authors.join(", ")}
              {result.publisher ? ` · ${result.publisher}` : ""}
              {result.publicationYear ? ` · ${result.publicationYear}` : ""}
            </p>
            <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
              {t(`providers.${result.source}`)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => applyResult(result, isbn, itemId)}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
          >
            {t("use")}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t("subtitle")}</p>

      <section className="rounded-xl border border-border bg-card p-4">
        <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
          {!scanning && (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/70">
              {cameraError ? t("cameraError") : t("cameraIdle")}
            </div>
          )}

          {scanning && (
            <>
              <div className="pointer-events-none absolute inset-5 rounded-xl border border-white/25" />
              <div className="pointer-events-none absolute inset-5 overflow-hidden rounded-xl">
                <div className="scan-line absolute inset-x-0 top-1/2 h-0.5 bg-emerald-400 shadow-[0_0_14px_3px_rgba(52,211,153,0.65)]" />
              </div>
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                {t("scanning")}
              </div>
            </>
          )}

          {flashDetected && (
            <div className="pointer-events-none absolute inset-0 flex items-end justify-center bg-emerald-400/15 p-4">
              <p className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white shadow-lg">
                {t("detected", { isbn: lastDetection?.code ?? "" })}
              </p>
            </div>
          )}
        </div>

        {scanning && (
          <p
            className={`mt-2 text-xs ${
              slowHint ? "text-amber-600" : "text-muted-foreground"
            }`}
          >
            {slowHint ? t("lowLightHint") : t("pointAtBarcode")}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {scanning ? (
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              {t("stopCamera")}
            </button>
          ) : (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              <Camera className="h-4 w-4" />
              {t("startCamera")}
            </button>
          )}

          {scanning && torchAvailable && (
            <button
              type="button"
              onClick={toggleTorch}
              aria-pressed={torchOn}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium ${
                torchOn
                  ? "border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
                  : "border-border hover:bg-muted"
              }`}
            >
              {torchOn ? (
                <FlashlightOff className="h-4 w-4" />
              ) : (
                <Flashlight className="h-4 w-4" />
              )}
              {t("torch")}
            </button>
          )}

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={keepScanning}
              onChange={(event) => setKeepScanning(event.target.checked)}
            />
            {t("keepScanning")}
          </label>
          {lastDetection && (
            <p className="text-xs font-medium text-emerald-600">
              {t("lastDetected", { isbn: lastDetection.code })}
            </p>
          )}
          {message && <p className="text-sm text-red-600">{message}</p>}
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openCoverPicker}
              disabled={coverBusy}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
            >
              <ImageUp className="h-4 w-4" />
              {t("scanCover")}
            </button>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleCoverSelected}
            />
            {!coverPreview && (
              <p className="text-xs text-muted-foreground">
                {t("scanCoverHint")}
              </p>
            )}
          </div>

          {coverError && (
            <p className="mt-2 text-sm text-red-600">{coverError}</p>
          )}

          {coverPreview && coverPhoto && (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-start gap-4">
                <img
                  src={coverPreview}
                  alt={t("scanCover")}
                  className="h-32 w-24 rounded-md border border-border object-cover"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={searchCover}
                    disabled={coverBusy}
                    className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {coverBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    {coverBusy ? t("readingCover") : t("searchCover")}
                  </button>
                  <button
                    type="button"
                    onClick={retakeCover}
                    disabled={coverBusy}
                    className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    {t("retakeCover")}
                  </button>
                </div>
              </div>

              {coverExtraction && coverResults && coverResults.length === 0 && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-background p-3">
                  <p className="text-sm text-muted-foreground">
                    {t("coverNoResults", {
                      title:
                        coverExtraction.title ?? coverExtraction.isbn ?? "",
                    })}
                  </p>
                  <button
                    type="button"
                    onClick={addCoverManually}
                    className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    {t("manualAdd")}
                  </button>
                </div>
              )}

              {coverDuplicate && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20">
                  <p>
                    {t("alreadyInCatalogue", { title: coverDuplicate.title })}
                  </p>
                  <Link
                    href={`/catalogue/${coverDuplicate.id}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    {t("viewExisting")}
                  </Link>
                </div>
              )}

              {coverResults && coverResults.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("resultsTitle")}
                  </h3>
                  {resultList(coverResults, coverExtraction?.isbn ?? "")}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">{t("queueTitle")}</h2>
          {bulkItems.length > 0 && (
            <form action={bulkAction} className="flex items-center gap-2">
              <input
                type="hidden"
                name="items"
                value={JSON.stringify(bulkItems)}
              />
              <ConfirmSubmitButton
                message={t("createAllConfirm", { count: bulkItems.length })}
                disabled={bulkPending}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                {bulkPending
                  ? t("creatingAll")
                  : t("createAll", { count: bulkItems.length })}
              </ConfirmSubmitButton>
            </form>
          )}
        </div>

        {success && (
          <p className="mb-2 text-sm text-green-600">{success}</p>
        )}
        {bulkState.error && (
          <p className="mb-2 text-sm text-red-600">{t("bulkError")}</p>
        )}

        {queue.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {t("emptyQueue")}
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.isbn}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.status === "loading" && t("statusLoading")}
                    {item.status === "error" && t("statusError")}
                    {item.status === "none" && t("statusNone")}
                    {item.status === "duplicate" &&
                      t("alreadyInCatalogue", {
                        title: item.duplicate?.title ?? "",
                      })}
                    {item.status === "ready" && item.results[0]?.title}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={item.status === "loading"}
                  onClick={() => review(item)}
                  className="rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted disabled:opacity-50"
                >
                  {t("review")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQueue((previous) =>
                      previous.filter((entry) => entry.id !== item.id),
                    )
                  }
                  aria-label={common("remove")}
                  className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {reviewing && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {t("reviewTitle")}: {reviewing.isbn}
            </h2>
            <button
              type="button"
              onClick={() => setReviewing(null)}
              className="text-xs text-muted-foreground hover:underline"
            >
              {common("cancel")}
            </button>
          </div>

          {reviewing.duplicate && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="font-medium">
                {t("alreadyInCatalogue", { title: reviewing.duplicate.title })}
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                <Link
                  href={`/catalogue/${reviewing.duplicate.id}`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t("viewExisting")}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const first = reviewing.results[0];
                    if (first) {
                      applyResult(first, reviewing.isbn, reviewing.id);
                    } else {
                      manualEntry(reviewing.isbn, reviewing.id);
                    }
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t("addAnyway")}
                </button>
              </div>
            </div>
          )}

          {reviewing.status === "loading" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("statusLoading")}
            </p>
          ) : reviewing.results.length > 0 ? (
            resultList(reviewing.results, reviewing.isbn, reviewing.id)
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground">{t("statusNone")}</p>
              <button
                type="button"
                onClick={() => manualEntry(reviewing.isbn, reviewing.id)}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
              >
                {t("manualAdd")}
              </button>
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold">{t("manualSearchTitle")}</h2>
        <form onSubmit={runSearch} className="flex flex-wrap gap-2">
          <select
            value={searchMode}
            onChange={(event) =>
              setSearchMode(event.target.value as "isbn" | "title")
            }
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
          >
            <option value="isbn">{t("searchIsbn")}</option>
            <option value="title">{t("searchTitle")}</option>
          </select>
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            required
            placeholder={
              searchMode === "isbn" ? t("isbnPlaceholder") : t("titlePlaceholder")
            }
            className="min-w-56 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {searching ? t("searching") : t("search")}
          </button>
        </form>

        {searchError && <p className="mt-2 text-sm text-red-600">{searchError}</p>}

        {searchDuplicate && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/20">
            <p>
              {t("alreadyInCatalogue", { title: searchDuplicate.title })}
            </p>
            <Link
              href={`/catalogue/${searchDuplicate.id}`}
              className="text-xs font-medium text-primary hover:underline"
            >
              {t("viewExisting")}
            </Link>
          </div>
        )}

        {searchResults && searchResults.length > 0 && (
          <div className="mt-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("resultsTitle")}
            </h3>
            {resultList(searchResults, searchQuery)}
          </div>
        )}

        <button
          type="button"
          onClick={() => manualEntry("")}
          className="mt-3 text-sm text-muted-foreground hover:underline"
        >
          {t("manualEntry")}
        </button>
      </section>
    </div>
  );
}
