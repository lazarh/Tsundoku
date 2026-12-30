# Tsundoku — Functional Specification

* **Document Version:** v2.0 (28/11/2026) — platform pivot from Android to web; incorporates all agreed clarifications
* **App Name:** Tsundoku
* **Platform:** Web application (Next.js, self-hosted)
* **UI Languages:** English and Bulgarian (both available from Phase 1)
* **Data:** PostgreSQL, self-hosted, multi-user with family-based shared libraries

---

## 1. Goals

An application for cataloguing books, magazines, and other printed media, supporting collections, series, wishlists ("To Acquire"), sell/exchange listings, author management, statistics, and CSV export.

* **Family Library:** All data lives in a shared **Family** library. Multiple users belong to one family; the family owner invites new members by email.
* **Camera Scanning:** Barcode scanning runs in the browser via the device camera (requires HTTPS; localhost is exempt).
* **Always Online:** The app is a server-rendered web application. Manual entry, browsing, statistics, and exports require the server to be reachable but never depend on third-party services; barcode lookups and online metadata searches additionally require internet access to the metadata providers.

---

## 2. Tech Stack

| Concern | Choice |
| :--- | :--- |
| Framework | Next.js (App Router) + TypeScript |
| Styling | Tailwind CSS |
| Database | PostgreSQL via Prisma ORM |
| Auth & Families | better-auth (organizations plugin; **Family** = organization) |
| i18n | next-intl (English default, Bulgarian) |
| Barcode Scanning | `@zxing/library` + `getUserMedia()` webcam feed |
| Drag & Drop | dnd-kit (series slot reordering) |
| Forms & Validation | react-hook-form + zod |
| Metadata APIs | Serper (web search) + OpenAI (extraction); Google Books; Open Library |
| CSV Export | Hand-rolled writer (no third-party library) |
| Tests | Vitest (unit) + Playwright (e2e) + Prisma integration |
| Deployment | Docker Compose (app + PostgreSQL + data volume) |

---

## 3. Permissions & Environment

* **Camera (Browser):** Camera access via `getUserMedia()` for barcode scanning. Requires a secure context (HTTPS or localhost). The user grants/revokes permission through the browser; a denied permission disables scanning with an explanatory message.
* **Server Storage:** The server needs a writable directory for cover and gallery images (configurable via environment variable, default `./data/images`).
* **No client-side storage, no Android permissions, no SAF.** All persistence is server-side.

---

## 4. Accounts & Families

* **Registration/Login:** Email + password via better-auth. (OAuth deferred.) When `REGISTRATION_INVITE_CODE` is configured, sign-up requires the matching invitation code; otherwise registration is open.
* **Family:** A better-auth *organization*. The first registered user creates a family (optionally naming it) and becomes its **Owner**. A user belongs to exactly one family in Phase 1.
* **App administrator:** Account emails listed in the deployment's `APP_ADMIN_EMAILS` environment variable (comma-separated) can choose and switch the active family to any family in the app, including families they are not a member of. They get a family menu in the sidebar, a **Switch family** section in Settings, and a family picker on Onboarding when no family is active; the selection is stored on their session and applies across the app. They count as owner/admin for family cleanup.
* **Invitations:** The Owner invites another user by email. The invitation is `PENDING` until the recipient registers (or logs in) and accepts; expired or revoked invitations cannot be accepted. On acceptance the user becomes a **Member** of the family.
* **Roles:**
  * **Owner:** Invite/remove members, backup/restore, all regular actions.
  * **Member:** All regular actions; cannot invite/remove members or run restore.
  * **App administrator:** May switch to any family in the app; sees the same family UI/data for the selected family.
* **Scope:** All library data (books, collections, series, wishlists, listings, authors, archive) is family-scoped and shared equally among members. Nothing is user-private except the profile display name.
* **Profile:** Editable display name plus basic personal statistics (e.g., items added by that user). Family owners/admins also get a **Clean up books** action that permanently deletes all books in the family (catalogue, wishlist, for sale) after a confirmation dialog; authors, collections, series, wishlist lists and archived books are kept, and unreferenced cover files are removed.

---

## 5. Data Model

All library entities carry a `familyId` foreign key. Audit fields: `createdAt` (required); records store `createdById` for personal statistics. `updatedAt` where meaningful.

### Entities

#### `Book`

| Field | Type / Enum | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | Primary Key | Required |
| `familyId` | FK → Family | Required |
| `title` | String | **Required** |
| `subtitle` | String | Optional — separate from `title` |
| `mediaType` | Enum | Required, default `BOOK` (`BOOK`, `MAGAZINE`, `COMIC`, `OTHER`) |
| `edition` | String | Optional |
| `isbn` | String | Optional |
| `issn` | String | Optional |
| `publicationYear` | Int | Optional |
| `numPages` | Int | Optional |
| `dimensions` | String | Optional (e.g., `"21 см"`) |
| `format` | Enum | Optional (`Paperback`, `Hardcover`, `Leather Bound`, `Spiral-bound`, `Special`); meaningful only for `mediaType = BOOK` |
| `publisher` | String | Optional |
| `placeOfPublication` | String | Optional (e.g., `"София"`) |
| `genre` | String | Optional (content type / literary genre, e.g., `"роман"`) |
| `languageCode` | String | **Required** — ISO 639-1 code from a fixed list |
| `languageOther` | String | Optional — free text used when `languageCode = "other"` |
| `notes` | String | Optional — catalogue record notes (e.g., series/volume), separate from `conditionNotes` |
| `acquisitionDate` | Date | Optional |
| `acquisitionPriceMinor` | Int | Optional — minor units (stotinki); single implicit currency (BGN) |
| `listPriceMinor` | Int | Optional — printed/list price in minor units, separate from what was paid |
| `readStatus` | Boolean? | Optional (`null` = not set) |
| `signed` | Boolean? | Optional |
| `condition` | Enum | Optional (`Poor`, `OK`, `Good`, `Very Good`, `Near Great`, `Great`, `Mint`) |
| `conditionNotes` | String | Optional |
| `shelfLocation` | String | Optional (e.g., `"Living room, shelf 3"`) |
| `coverPath` | String | Optional, relative path |
| `status` | Enum | Required (`CATALOGUE`, `WISHLIST`, `FOR_SALE`) |
| `createdById` | FK → User | Required |
| `createdAt` | Timestamp | Required |

#### `BookImage` (Gallery)
* `id` (PK), `bookId` (FK), `path` (String, relative path), `createdAt` (Timestamp)
* Multiple images per book. The primary cover is stored separately in `Book.coverPath`; gallery images are additional photos.

#### `BookChange` (Audit Log)
* `id` (PK), `bookId` (FK), `userId` (FK, nullable if the user is later removed), `action` (`created`, `updated`, `added`, `removed`, `cover_added`, `cover_changed`, `cover_removed`, `archived`, `restored`), `field` (nullable), `before`, `after`, `createdAt`.
* One row per changed field or membership move; archived books snapshot their log so history survives restore.

#### `ArchivedBook`
* `id` (PK), `familyId` (FK), `reason` (Enum: `SOLD`, `ARCHIVED`, `LOST`, `OTHER`), `archivedAt`, `archivedById`
* Plus a **snapshot of every `Book` field** copied at archive time (title, mediaType, ISBN, condition, coverPath, …).
* *Archiving a book copies the record into this table and removes the original. Archive is the only way a book leaves the library — nothing is hard-deleted from book data.*

#### `Collection`
* `id` (PK), `familyId` (FK), `name` (String), `createdAt`

#### `BookCollection` (Join Table)
* `bookId` (FK) — *Composite PK*, `collectionId` (FK) — *Composite PK*

#### `Series`
* `id` (PK), `familyId` (FK), `name`, `totalBooks` (Int, manually defined), `createdAt`

#### `SeriesSlot`
* `id` (PK), `seriesId` (FK), `position` (Int, `1..N` contiguous), `bookId` (FK, nullable)
* Owned count equals slots with a non-null `bookId`. Null slots are placeholders.

#### `WishlistList`
* `id` (PK), `familyId` (FK), `name`, `createdAt`

#### `WishlistItem` (Join Table)
* `listId` (FK) — *Composite PK*, `bookId` (FK) — *Composite PK*

#### `SellGroup`
* `id` (PK), `familyId` (FK), `name`, `createdAt`
* Represents a sell/exchange group (default groups: To sell, To exchange; created lazily per family).

#### `SellGroupItem` (Join Table)
* `groupId` (FK) — *Composite PK*, `bookId` (FK) — *Composite PK*

#### `Author`
* `id` (PK), `familyId` (FK), `name` (String)

#### `AuthorAlias`
* `authorId` (FK) — *Composite PK*, `alias` (String) — *Composite PK*

#### `BookAuthor` (Join Table)
* `bookId` (FK) — *Composite PK*, `authorId` (FK) — *Composite PK*

### Relationships
* **Book ↔ Collection:** Many-to-many
* **Book ↔ Series:** Many-to-many via `SeriesSlot`; a book may occupy at most one slot per series, but may appear in multiple series
* **Book ↔ Author:** Many-to-many
* **Slot Integrity:** `SeriesSlot` positions remain contiguous (`1..N`): removing a book reverts its slot to a placeholder and renumbers; adding a book fills a slot; reordering swaps positions; changing `totalBooks` up appends empty slots, down truncates and refuses if it would drop occupied slots.

---

## 6. Navigation

Web layout: **sidebar navigation** (desktop) / **drawer** (mobile), with a top app bar.

* **Primary:** `Home` | `Catalogue` | `Collections` | `Series` | `To Acquire` | `To Sell/Exchange` | `Authors` | `Archive`
* **Secondary:** `Statistics` | `Export` | `Backup/Restore`
* **User menu (avatar):** `Profile` | `Settings` | `Sign out`

---

## 7. Screens & Features

### Home / Dashboard
* Family-wide totals and counts broken down by `status`.
* **Quick Actions:** Scan Barcode, Manual Add, Export, Statistics.
* **Recent Additions:** Last 10 items added by the family, each linking to the book with its cover thumbnail (or placeholder).
* Shortcuts to primary modules.

### Add Book
* **Scan Barcode (browser camera + ZXing):**
  * **Modes:** Single scan and continuous/batch scan (scan multiple books in sequence, queue results, review before saving).
  * **Camera UX:** Live viewfinder with an animated scan line and "Scanning…" indicator; each successful decode flashes the ISBN with a beep/vibration. Devices with a torch get a flashlight toggle, and the stream requests 1080p with continuous autofocus. A low-light hint appears if nothing is detected for 10 seconds.
  * **Batch Review:** Saving a reviewed item keeps the scan queue on screen and removes only that item. The queue can also be created in one action ("Create all books"), which skips duplicate ISBNs and items without metadata.
  * **Validation:** Validate EAN/ISBN checksums; normalize ISBN-10 → ISBN-13; reject non-book barcodes.
  * **Duplicate Detection:** Check by ISBN/ISSN or Title + Author within the family. If already catalogued, prompt *"already in catalogue"* with options to view/edit the existing record or add anyway.
  * **Results Handling:** Execute the provider search chain. Multiple results → selection list (`title`, `author`, `publisher`, `year`).
    * *Accept:* Open prefilled, editable `Book` form; auto-fetch cover from Open Library/Google Books if available (user may override with an uploaded photo).
    * *Reject / No Result:* Fall back to manual entry.
* **Cover Photo Search:** Take or choose a photo of a book cover (preview with retake before searching). OpenAI vision extracts title, authors, ISBN and language from the photo (cached by image hash); the normal lookup runs by ISBN, or by title + author when no ISBN is visible. Requires Serper + OpenAI keys. If nothing matches, the manual form opens prefilled from the extracted cover details.
* **Manual Search (by Title / ISBN / ISSN):** Same ISBN validation/normalization and duplicate detection rules. Title search returns up to 10 distinct results (Serper + AI list extraction, topped up from Google Books/Open Library when needed). Switching between ISBN and Title clears the field and previous results. Selecting one result and saving it keeps the result list so more books can be added without searching again.
* **Manual Create Book Form:** All `Book` fields, `shelfLocation`, cover upload (file picker or auto-fetched), multiple gallery images, and assignment to collections/series. Required: `title`, at least one author, `languageCode`.

### Catalogue (Browse / Search / Filter / Sort)
* **Global Search:** `title`, `author` (primary name or alias), `publisher`, ISBN/ISSN, `shelfLocation`.
* **Filters:** Author, publication year, publisher, collection, condition, read status, language, format, media type, cover state (`missing`, `with cover`), and status (`CATALOGUE`, `WISHLIST`, `FOR_SALE`).
* **Sort Options:** Title, author, publication year, date added, condition, read status.
* **List Item UI:** Cover thumbnail, title, author, year, collection badges.
* **View Mode:** Cover tiles are the default; switch to list rows with the List/Tiles toggle. The chosen view is saved on the user's account (`catalogueView`) and restored on later visits. `view=list|tiles` in the URL overrides it for that request (e.g. shared links). Tile view shows cover/placeholder, title, status, author/year and publisher. The current view is preserved across filtering, sorting, pagination and reset.

### Book Detail
* Shows all catalogue fields, authors, collections, cover, an Edit action, a **Suggest covers** action, and the Archive action.
* **Suggest covers:** Opens a picker listing up to 5 ranked cover candidates for that specific book (including confident matches already applied automatically), using the user's metadata mode (Serper + AI or Google Books/Open Library). Picking a cover downloads it safely, replaces the current cover, removes the old image file, and records a cover change in the log. If the source site blocks server downloads (e.g. Cloudflare HTTP 403), the app retries with an accessible Serper image-search alternative; if that also fails, the picker stays open with the exact HTTP/network/format reason, an Open image link, a manual-upload link, and the other candidates still selectable.
* **Change log:** The last section lists the book's history newest-first: creation, every field added/changed/removed, cover added/changed/removed, archive/restore, and collection/series/wishlist/sell-group membership changes (including automatic status changes). Each entry shows the user and date/time; archived books keep their history and restore it. Existing books start logging when the feature is deployed.
* **Cover removal:** Editing a book with a cover offers a "Remove current cover" checkbox, which clears and deletes the image and records the removal.

### Collections
* **Overview:** Create, rename or delete collections; grid tiles showing name and book count.
* **Detail View:** List items in collection; move items to another collection; archive book (with confirmation); add an existing book through the searchable fuzzy book picker. Rename and delete (danger zone) sections match Series.
* **Consistency:** Collections and Series share the same create form (labelled input + button), rename section and bottom delete section with confirmation.

### Series
* **Overview:** Create, delete, or rename series; list shows name, total count, and owned count.
* **Detail View:** Ordered list of slots (owned books + empty placeholders). Supports adding a book to a slot via the searchable fuzzy book picker, removing a book (slot reverts to placeholder), drag-and-drop reordering of slots, and updating `totalBooks` (auto-adjusting slots). Rename and delete sections match Collections.

### To Acquire (Wishlist)
* **Overview:** Create, rename or delete wishlists; cards show book counts.
* **Detail View:** List of books; add an existing book through the searchable fuzzy picker (catalogue books or wishlist books not yet in this list); remove from list; promote a book to the catalogue; rename/delete list (danger zone).
* **Add New Book:** Search by ISBN or title using the existing Serper + AI / Google Books lookup pipeline (with results list and "Use"), opening the review form prefilled with metadata — or choose "Enter manually" for the full blank book form. Saved books are attached to the wishlist as `WISHLIST`; saving stays on the lookup page with the previous results preserved so more books can be added without another search.
* **Promotion:** Promote a wishlist book directly to `CATALOGUE`: flips `status`, removes it from its wishlist(s), and offers collection assignment.
* **Membership rules:** A `WISHLIST` book may belong to 0..n wishlists. Adding an existing `CATALOGUE` book to a wishlist sets its status to `WISHLIST`; removing it from its last list (or deleting that list) returns it to `CATALOGUE`. Books created as `WISHLIST` stay `WISHLIST` (unlisted) when removed from a list.

### To Sell / Exchange
* **Groups:** Books are organised into sell/exchange groups with two defaults created lazily per family — "To sell" and "To exchange" (localised on first creation). Users can create, rename and delete additional groups like collections/series.
* **Group Detail:** List of books in the group with remove, move-to-another-group, and archive (sold/archived/lost/other, with confirmation). Add existing books through the searchable fuzzy book picker (title/author/ISBN).
* **Book status:** Adding an existing `CATALOGUE` book to a group sets its status to `FOR_SALE`; removing it from its last group or deleting that group returns it to `CATALOGUE`. Books can belong to at most one group at a time.
* **Legacy data:** Existing `FOR_SALE` books without a group are attached to the default "To sell" group on first visit; creating a book with status `FOR_SALE` elsewhere attaches it to the default group.
* **Disposal:** When a copy is sold/archived/lost/etc., archive it: the record is copied to `ArchivedBook` with a reason (`SOLD`, `ARCHIVED`, `LOST`, `OTHER`) and removed from the active tables (with confirmation).

### Archive
* List of all archived copies with their snapshot data, reason, and archive date.
* **Restore:** Each archived record has a Restore action that recreates the book in the active library from the snapshot (including metadata, cover, status, archived author names, and the preserved change log) and removes the archive entry. Restored `FOR_SALE` books are attached to a sell/exchange group.

### Authors
* **Overview:** List all authors (searchable by primary name and aliases).
* **Detail View:** All family books associated with the author.
* **Edit:** Update author name; add aliases/pseudonyms.
* **Merge:** Merge two authors — relink all associated books to the primary author, merge alias lists, remove the duplicate record.

### Statistics
* Counts for total items, broken down by publication year, author, language, and publisher.
* Filters match the catalogue filter set (status, author, publisher, language, format, condition, publication-year range).
* Works without any third-party services.

### Export
* Generate a single CSV file (text only), hand-rolled with correct quoting/escaping.
* **Columns:** All `Book` fields + comma-joined collection names + comma-joined series names.
* One row per active `Book`; archived books excluded; images excluded.
* Downloaded via the browser; no third-party library.

### Fetch Covers
* **Entry:** Sidebar Data → Fetch covers opens `/catalogue?cover=missing&view=tiles&select=1`: tile view filtered to books without a cover, with all matching books selected across pages.
* **Selection:** Selection persists across filtering, sorting and pagination via browser session storage. Users can deselect individual books, select all shown, clear the selection, and switch the cover filter to `with cover` or all to include books that already have covers.
* **Lookup:** Each selected book is looked up via the existing metadata pipeline (ISBN first, otherwise title + authors), respecting the user's metadata mode (Serper + AI default, Google Books/Open Library when selected). Lookups are logged to the user's AI usage with kind `cover`; cached lookups make no external calls.
* **Matching:** ISBN match or strong title + author match downloads and saves the cover automatically via the SSRF-safe image downloader. Ambiguous results are not written; up to 5 ranked candidate covers are returned for manual review. Books with no results are reported as no match.
* **Guardrails:** A confirmation dialog shows the selected count and estimated external calls. Each run processes at most 20 books in chunks of 5, with progress and cancel between chunks; remaining selected books can be continued in further runs.
* **Review:** A drawer lists uncertain books with candidate cover thumbnails; the user can apply a candidate or skip. Applied candidates are downloaded and saved as the book's cover.
* **Per-book cover alternatives:** From a book's detail page, **Suggest covers** runs a targeted lookup (ISBN when available plus title + author) and offers up to 5 distinct ranked covers — even when the book already received a confident cover from bulk fetch — so the user can choose another edition's cover.
* **Cover filter exposures:** The catalogue `cover=missing|with` filter can also be used outside selection mode for normal browsing.

### Settings
* **Language:** English / Български (persisted per user).
* **Theme:** System / Light / Dark toggle (persisted per user).
* **Switch family (app administrators):** Searchable list of all families in the app with current-family marker and one-click switching. App administrators also get a family dropdown in the sidebar and a family picker on Onboarding when no family is active.

### User Profile
* Editable display name and basic personal statistics (e.g., items added by the user).
* **AI usage:** Per-user all-time totals of OpenAI tokens (prompt/completion, grouped by model) and Serper requests (search/images), plus a log of the latest 50 lookup queries with each call split by provider, operation, model and token cost. Cached/free-fallback lookups are logged with no external calls. Serper and OpenAI calls are attributed to the signed-in user who triggered the lookup or cover scan.

---

## 8. Search & Barcode Logic

### Barcode Scan Flow
1. **Scan:** Capture barcode from the webcam feed via ZXing (`EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, `Code-128`, `Code-39`).
2. **Validate & Normalize:** Any payload from any supported symbology that passes the ISBN checksum is accepted (covers ISBNs printed as Code-128/39); ISBN-10 is converted to ISBN-13. Everything else is rejected with "Not a book barcode".
3. **Duplicate Check:** Check the family library by ISBN/ISSN or normalized Title + Author. If found, prompt to view/edit the existing record or proceed anyway.
4. **Metadata Lookup (per-user setting, Profile):**
   * **Serper + AI (default):** Serper web search for the ISBN (or title), then OpenAI extraction into structured metadata (title, subtitle, authors, publisher, place of publication, year, language, pages, dimensions, genre, notes, list price) using the original script — Cyrillic for Bulgarian books. Core fields are required: when the sources don't state publisher/year/pages, the model supplies its best bibliographic estimate; missing/invalid language and cover fall back deterministically (ISBN/script detection and the first image candidate, including an Open Library ISBN cover when Serper has no images). Extra Cobiss-style catalogue fields (subtitle, place of publication, dimensions, genre, notes, list price) are extracted when stated by a Cobiss/publisher record and otherwise left null; invalid values are dropped without discarding the book. Incomplete responses are retried once.
   * **Google Books:** Google Books API with Open Library fallback.
   * Serper + AI falls back to Google Books when keys are missing or the lookup fails. Results are cached in the database by ISBN/query (cache versioned, so older sparse entries are refreshed on next lookup).
5. **Selection & Creation:**
   * Multiple results → selection list (`title`, `author`, `publisher`, `year`).
   * Accept → prefilled `Book` form + auto-fetched cover (Open Library/Google Books).
   * Reject / No results → manual entry.

### Manual Search Flow
* Search by Title, ISBN, or ISSN using the same providers (Title searches query Google Books and Open Library).

### Duplicate Matching Rules
* ISBN/ISSN: exact match after ISBN-10 → ISBN-13 normalization.
* Title + Author: title normalized (case-insensitive, whitespace collapsed, punctuation stripped) AND author matching primary name or any alias.
* No fuzzy matching in Phase 1. Scoped to the current family.

---

## 9. Image Handling

* **Cover Photos:** Stored in the server's configurable images directory (`IMAGES_DIR`, default `./data/images`); the database stores only the relative path (`coverPath`).
* **Gallery Images:** Same storage, referenced via `BookImage` (multiple per book).
* **Processing & Export:** Images are saved without compression and are excluded from CSV exports.
* **Archive:** `ArchivedBook` retains the snapshot paths; files are kept on disk (no orphan cleanup in Phase 1). Restoring reuses the stored files.

---

## 10. Condition Help Text

The `Condition` dropdown shows the following descriptions verbatim:

* **Poor** — Heavy wear: missing pages, torn or loose cover/spine, writing, or stains. Completeness not guaranteed.
* **OK** — Significant wear; complete and intact, but with creases, scuffs, notes, markings, or repairs.
* **Good** — Average used copy; complete with no missing pages; moderate wear; may have markings or minor damage.
* **Very Good** — Lightly used; minor wear; no highlighting or notes; spine intact.
* **Near Great** — Almost like new; only very minor shelf wear; no defects.
* **Great** — Like new; no visible wear or defects; read once or unread, without being crisp.
* **Mint** — Immaculate, as new; never read; no imperfections whatsoever.

---

## 11. Backup & Restore

* **Backup:** The server generates a JSON snapshot of the family library (books, authors, collections, series, wishlists, and archived records) and downloads it. Owner role only. Cover and gallery image files are not included; they remain in the server image directory.
* **Restore:** The Owner uploads a backup JSON file. The server validates it, replaces that family's library data in a single transaction, and refreshes the app. Requires a confirmation dialog; invalid or foreign backup files are rejected with a clear message.

---

## 12. Error Handling & UX Rules

* **Confirmations:** Display confirmation dialogs for all destructive actions (delete collection/series/wishlist/listing, archive, author merge, restore).
* **Constraints:** No bulk operations outside the batch-scan queue ("Create all books") and the capped cover-fetch workflow (max 20 books per run, with confirmation), and no undo functionality.
* **Form Validation:** Enforce required fields (`Title`, at least one `Author`, `Language`) before saving.
* **Search Fallbacks:** Exhaust the provider fallback chain on search failures; if all providers fail, gracefully fall back to manual entry.
* **Invitations:** Expired or revoked invitations show a clear "invitation no longer valid" state; invitations are single-use.
* **Camera:** Denied or unavailable camera shows an explanatory message and offers manual entry.

---

## 13. Testing

* **Unit Tests (Vitest):** Repositories, series slot positioning/reordering logic, author merge logic, ISBN validation/normalization, CSV quoting/escaping.
* **Integration Tests:** Prisma migrations and DAO queries against a test database.
* **E2E (Playwright):** Registration, family invitation flow, catalogue CRUD, promotion flow, archive flow.
* **Manual Test Matrix:** Barcode scan flows (single & batch), online search fallbacks, and CSV export formatting.

---

## 14. Milestones

1. **Foundation:** Next.js scaffold, Docker Compose, PostgreSQL + Prisma schema and migrations, better-auth with families and invitation flow, app shell with sidebar navigation, i18n setup (English + Bulgarian), theme toggle.
2. **Core Catalogue:** Manual book CRUD, author management (incl. merge), collections, catalogue browse/search/filter/sort.
3. **Series:** Series management with contiguous slot logic and drag/drop reordering.
4. **Lists & Marketplace:** Wishlists with promotion flow + "To Sell/Exchange" listings + archive flow.
5. **Scanning & Metadata:** Single/batch barcode scanning, provider search integration, duplicate detection, cover auto-fetch.
6. **Analytics & Data:** Statistics screen, CSV export, and backup/restore.
7. **Release Prep:** UI polish, automated and manual testing, documentation.
