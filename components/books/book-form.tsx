"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { saveBook, type BookActionState } from "@/lib/actions/books";
import { LANGUAGES } from "@/lib/languages";
import {
  CONDITION_OPTIONS,
  FORMAT_OPTIONS,
  MEDIA_TYPE_OPTIONS,
  STATUS_OPTIONS,
} from "@/lib/options";

export type BookFormInitial = {
  id?: string;
  title?: string;
  subtitle?: string;
  mediaType?: string;
  edition?: string;
  isbn?: string;
  issn?: string;
  publicationYear?: number | null;
  numPages?: number | null;
  dimensions?: string;
  format?: string | null;
  publisher?: string;
  placeOfPublication?: string;
  genre?: string;
  languageCode?: string;
  languageOther?: string;
  notes?: string;
  acquisitionDate?: string | null;
  acquisitionPriceMinor?: number | null;
  listPriceMinor?: number | null;
  readStatus?: boolean | null;
  signed?: boolean | null;
  condition?: string | null;
  conditionNotes?: string;
  shelfLocation?: string;
  status?: string;
  authorsText?: string;
  collectionIds?: string[];
  coverUrl?: string;
  coverPath?: string | null;
};

type CollectionOption = { id: string; name: string };

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";
const labelClass = "mb-1 block text-sm font-medium";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function BookForm({
  locale,
  initial,
  collections,
  listId,
  defaultStatus,
  stayOnPage = false,
  onSaved,
}: {
  locale: string;
  initial?: BookFormInitial;
  collections: CollectionOption[];
  listId?: string;
  defaultStatus?: string;
  stayOnPage?: boolean;
  onSaved?: (id: string) => void;
}) {
  const t = useTranslations("book");
  const enums = useTranslations("enums");
  const [state, formAction, pending] = useActionState(
    async (previous: BookActionState, formData: FormData) => {
      const result = await saveBook(previous, formData);
      if (result.ok && result.id) onSaved?.(result.id);
      return result;
    },
    {} as BookActionState,
  );
  const [mediaType, setMediaType] = useState(initial?.mediaType ?? "BOOK");

  const errorMessages: Record<string, string> = {
    authors: t("errorAuthors"),
    language: t("errorLanguage"),
    invalid: t("errorInvalid"),
    session: t("errorSession"),
    notfound: t("errorNotFound"),
  };
  const errorMessage = state.error
    ? (errorMessages[state.error] ?? t("errorInvalid"))
    : null;

  const triStateValue = (value?: boolean | null) =>
    value === true ? "true" : value === false ? "false" : "";

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {stayOnPage && <input type="hidden" name="stayOnPage" value="true" />}
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      {listId && <input type="hidden" name="listId" value={listId} />}
      {initial?.coverUrl && (
        <input type="hidden" name="coverUrl" value={initial.coverUrl} />
      )}

      <Section title={t("sections.identity")}>
        <div className="sm:col-span-2">
          <label htmlFor="title" className={labelClass}>
            {t("fields.title")} *
          </label>
          <input
            id="title"
            name="title"
            required
            maxLength={500}
            defaultValue={initial?.title ?? ""}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="subtitle" className={labelClass}>
            {t("fields.subtitle")}
          </label>
          <input
            id="subtitle"
            name="subtitle"
            maxLength={300}
            defaultValue={initial?.subtitle ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="mediaType" className={labelClass}>
            {t("fields.mediaType")}
          </label>
          <select
            id="mediaType"
            name="mediaType"
            value={mediaType}
            onChange={(event) => setMediaType(event.target.value)}
            className={inputClass}
          >
            {MEDIA_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`mediaType.${option.key}`)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="edition" className={labelClass}>
            {t("fields.edition")}
          </label>
          <input
            id="edition"
            name="edition"
            maxLength={200}
            defaultValue={initial?.edition ?? ""}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="authors" className={labelClass}>
            {t("fields.authors")} *
          </label>
          <input
            id="authors"
            name="authors"
            required
            defaultValue={initial?.authorsText ?? ""}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("authorsHelp")}
          </p>
        </div>

        <div>
          <label htmlFor="isbn" className={labelClass}>
            {t("fields.isbn")}
          </label>
          <input
            id="isbn"
            name="isbn"
            maxLength={20}
            defaultValue={initial?.isbn ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="issn" className={labelClass}>
            {t("fields.issn")}
          </label>
          <input
            id="issn"
            name="issn"
            maxLength={20}
            defaultValue={initial?.issn ?? ""}
            className={inputClass}
          />
        </div>
      </Section>

      <Section title={t("sections.publication")}>
        <div>
          <label htmlFor="publisher" className={labelClass}>
            {t("fields.publisher")}
          </label>
          <input
            id="publisher"
            name="publisher"
            maxLength={300}
            defaultValue={initial?.publisher ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="placeOfPublication" className={labelClass}>
            {t("fields.placeOfPublication")}
          </label>
          <input
            id="placeOfPublication"
            name="placeOfPublication"
            maxLength={200}
            defaultValue={initial?.placeOfPublication ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="languageCode" className={labelClass}>
            {t("fields.language")} *
          </label>
          <select
            id="languageCode"
            name="languageCode"
            required
            defaultValue={initial?.languageCode ?? "en"}
            className={inputClass}
          >
            {LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="languageOther" className={labelClass}>
            {t("fields.languageOther")}
          </label>
          <input
            id="languageOther"
            name="languageOther"
            maxLength={100}
            defaultValue={initial?.languageOther ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="publicationYear" className={labelClass}>
            {t("fields.publicationYear")}
          </label>
          <input
            id="publicationYear"
            name="publicationYear"
            type="number"
            min={1}
            max={2100}
            defaultValue={initial?.publicationYear ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="numPages" className={labelClass}>
            {t("fields.numPages")}
          </label>
          <input
            id="numPages"
            name="numPages"
            type="number"
            min={1}
            defaultValue={initial?.numPages ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="dimensions" className={labelClass}>
            {t("fields.dimensions")}
          </label>
          <input
            id="dimensions"
            name="dimensions"
            maxLength={100}
            defaultValue={initial?.dimensions ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="genre" className={labelClass}>
            {t("fields.genre")}
          </label>
          <input
            id="genre"
            name="genre"
            maxLength={120}
            defaultValue={initial?.genre ?? ""}
            className={inputClass}
          />
        </div>

        {mediaType === "BOOK" && (
          <div>
            <label htmlFor="format" className={labelClass}>
              {t("fields.format")}
            </label>
            <select
              id="format"
              name="format"
              defaultValue={initial?.format ?? ""}
              className={inputClass}
            >
              <option value="">—</option>
              {FORMAT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {enums(`format.${option.key}`)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="notes" className={labelClass}>
            {t("fields.notes")}
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={4000}
            defaultValue={initial?.notes ?? ""}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("notesHelp")}
          </p>
        </div>
      </Section>

      <Section title={t("sections.acquisition")}>
        <div>
          <label htmlFor="status" className={labelClass}>
            {t("fields.status")}
          </label>
          <select
            id="status"
            name="status"
            defaultValue={initial?.status ?? defaultStatus ?? "CATALOGUE"}
            className={inputClass}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`status.${option.key}`)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="acquisitionDate" className={labelClass}>
            {t("fields.acquisitionDate")}
          </label>
          <input
            id="acquisitionDate"
            name="acquisitionDate"
            type="date"
            defaultValue={initial?.acquisitionDate ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="acquisitionPrice" className={labelClass}>
            {t("fields.acquisitionPrice")}
          </label>
          <input
            id="acquisitionPrice"
            name="acquisitionPrice"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={
              initial?.acquisitionPriceMinor !== null &&
              initial?.acquisitionPriceMinor !== undefined
                ? (initial.acquisitionPriceMinor / 100).toFixed(2)
                : ""
            }
            className={inputClass}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("priceHelp")}
          </p>
        </div>

        <div>
          <label htmlFor="listPrice" className={labelClass}>
            {t("fields.listPrice")}
          </label>
          <input
            id="listPrice"
            name="listPrice"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={
              initial?.listPriceMinor !== null &&
              initial?.listPriceMinor !== undefined
                ? (initial.listPriceMinor / 100).toFixed(2)
                : ""
            }
            className={inputClass}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("listPriceHelp")}
          </p>
        </div>

        <div>
          <label htmlFor="readStatus" className={labelClass}>
            {t("fields.readStatus")}
          </label>
          <select
            id="readStatus"
            name="readStatus"
            defaultValue={triStateValue(initial?.readStatus)}
            className={inputClass}
          >
            <option value="">{enums("readState.unknown")}</option>
            <option value="true">{enums("readState.read")}</option>
            <option value="false">{enums("readState.unread")}</option>
          </select>
        </div>

        <div>
          <label htmlFor="signed" className={labelClass}>
            {t("fields.signed")}
          </label>
          <select
            id="signed"
            name="signed"
            defaultValue={triStateValue(initial?.signed)}
            className={inputClass}
          >
            <option value="">{enums("readState.unknown")}</option>
            <option value="true">✓</option>
            <option value="false">—</option>
          </select>
        </div>
      </Section>

      <Section title={t("sections.condition")}>
        <div>
          <label htmlFor="condition" className={labelClass}>
            {t("fields.condition")}
          </label>
          <select
            id="condition"
            name="condition"
            defaultValue={initial?.condition ?? ""}
            className={inputClass}
          >
            <option value="">—</option>
            {CONDITION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {enums(`condition.${option.key}`)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="shelfLocation" className={labelClass}>
            {t("fields.shelfLocation")}
          </label>
          <input
            id="shelfLocation"
            name="shelfLocation"
            maxLength={200}
            defaultValue={initial?.shelfLocation ?? ""}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="conditionNotes" className={labelClass}>
            {t("fields.conditionNotes")}
          </label>
          <textarea
            id="conditionNotes"
            name="conditionNotes"
            rows={3}
            maxLength={2000}
            defaultValue={initial?.conditionNotes ?? ""}
            className={inputClass}
          />
        </div>
      </Section>

      <Section title={t("sections.organisation")}>
        <div className="sm:col-span-2">
          <p className={labelClass}>{t("fields.collections")}</p>
          {collections.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("fields.collections")}: —</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {collections.map((collection) => (
                <label
                  key={collection.id}
                  className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="collectionIds"
                    value={collection.id}
                    defaultChecked={initial?.collectionIds?.includes(collection.id)}
                  />
                  {collection.name}
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="cover" className={labelClass}>
            {t("fields.cover")}
          </label>
          {(initial?.coverPath || initial?.coverUrl) && (
            <img
              src={
                initial.coverPath
                  ? `/api/images/${initial.coverPath}`
                  : initial.coverUrl
              }
              alt=""
              className="mb-2 h-32 w-auto rounded-md border border-border object-cover"
            />
          )}
          {initial?.id && initial?.coverPath && (
            <label className="mb-2 flex items-center gap-2 text-sm">
              <input type="checkbox" name="removeCover" value="true" />
              {t("removeCover")}
            </label>
          )}
          <input
            id="cover"
            name="cover"
            type="file"
            accept="image/*"
            className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-sm"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {t("coverHelp")}
          </p>
        </div>
      </Section>

      {errorMessage && <p className="text-sm text-red-600">{errorMessage}</p>}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link
          href={initial?.id ? `/catalogue/${initial.id}` : "/catalogue"}
          className="text-sm text-muted-foreground hover:underline"
        >
          {t("backToCatalogue")}
        </Link>
      </div>
    </form>
  );
}
