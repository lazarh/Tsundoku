# Tsundoku — Functional Specification 

* **Document Version:** v1.2 (28/11/2026) + agreed clarifications
* **Package / App ID:** `com.lazarh.tsundoku`
* **App Name:** Tsundoku
* **Min SDK:** 26 (Android 8.0)
* **UI Language:** English and Bulgarian *(Note: Phase 1 Settings restricted to English only; see Section 6)*
* **Storage:** Local DB with backup/restore included

---

## 1. Goals

An application for cataloguing books, magazines, and other printed media, supporting collections, series, wishlists ("To Acquire"), sell/exchange listings, author management, statistics, and XLSX export. 

* **Offline First:** Manual entry, browsing, statistics, and exports always work offline.
* **Connectivity Required:** Barcode scanning lookups and online metadata searches require an active internet connection.

---

## 2. Tech Stack

> **Status:** *To do*

---

## 3. Permissions

* **Camera (Runtime):** Required for barcode scanning and capturing cover/gallery photos.
* **Storage:** None required (export and backup/restore are handled via Android's Storage Access Framework (SAF)).

---

## 4. Data Model

### Entities

#### `Book`

| Field | Type / Enum | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | Primary Key | Required |
| `title` | String | **Required** |
| `edition` | String | Optional |
| `isbn` | String | Optional |
| `issn` | String | Optional |
| `publicationYear` | Int | Optional |
| `numPages` | Int | Optional |
| `format` | Enum | Optional (`Paperback`, `Hardcover`, `Leather Bound`, `Spiral-bound`, `Special`) |
| `publisher` | String | Optional |
| `language` | String | **Required** |
| `acquisitionDate` | Date / Long | Optional |
| `acquisitionPrice` | Decimal / Float | Optional |
| `readStatus` | Boolean | Optional |
| `signed` | Boolean | Optional |
| `condition` | Enum | Optional (`Poor`, `OK`, `Good`, `Very Good`, `Near Great`, `Great`, `Mint`) |
| `conditionNotes` | String | Optional |
| `shelfLocation` | String | Optional (e.g., `"Living room, shelf 3"`) |
| `coverPath` | String | Optional, relative file path |
| `status` | Enum | Required (`CATALOGUE`, `WISHLIST`, `FOR_SALE`) |
| `createdAt` | Timestamp | Required |

#### `BookImage` (Gallery)
* `id` (PK)
* `bookId` (FK)
* `path` (String, relative path)
* `createdAt` (Timestamp)
* *Note:* Supports multiple images per book. The primary cover is stored separately in `Book.coverPath`; gallery images are for additional photos.

#### `Collection`
* `id` (PK)
* `name` (String)
* `createdAt` (Timestamp)

#### `BookCollection` (Join Table)
* `bookId` (FK) — *Composite PK*
* `collectionId` (FK) — *Composite PK*

#### `Series`
* `id` (PK)
* `name` (String)
* `totalBooks` (Int, manually defined)
* `createdAt` (Timestamp)

#### `SeriesSlot`
* `id` (PK)
* `seriesId` (FK)
* `position` (Int, `1..N` contiguous)
* `bookId` (FK, nullable)
* *Note:* Owned count equals slots with a non-null `bookId`. Missing slots act as placeholders (`bookId` is `null`).

#### `WishlistList`
* `id` (PK)
* `name` (String)
* `createdAt` (Timestamp)

#### `WishlistItem` (Join Table)
* `listId` (FK) — *Composite PK*
* `bookId` (FK) — *Composite PK*

#### `Author`
* `id` (PK)
* `name` (String)

#### `AuthorAlias`
* `authorId` (FK) — *Composite PK*
* `alias` (String) — *Composite PK*

#### `BookAuthor` (Join Table)
* `bookId` (FK) — *Composite PK*
* `authorId` (FK) — *Composite PK*

### Relationships
* **Book ↔ Collection:** Many-to-many
* **Book ↔ Series:** Many-to-many (via `SeriesSlot`; a book may occupy one slot per series)
* **Book ↔ Author:** Many-to-many
* **Slot Integrity:** `SeriesSlot` positions must remain contiguous (`1..N`) upon adding, removing, or reordering items.

---

## 5. Navigation

* **Bottom Navigation Bar:**
  * `Home` | `Collections` | `Series` | `To Acquire` | `To Sell/Exchange` | `Authors` | `Settings`
* **Overflow / Menu:**
  * `Statistics` | `Export` | `Backup/Restore` | `Profile`

---

## 6. Screens & Features

### Home / Dashboard
* Display total items and item counts broken down by status.
* **Quick Actions:** Scan Barcode, Manual Add, Export, Statistics.
* **Recent Additions:** List of the last 10 added items.
* Shortcuts to primary modules.

### Add Book
* **Scan Barcode (CameraX + ML Kit):**
  * **Modes:** Single scan and continuous/batch scan (scan multiple books in sequence, queue results, and review before saving).
  * **Validation:** Validate EAN/ISBN checksums; normalize ISBN-10 → ISBN-13; reject non-book barcodes.
  * **Duplicate Detection:** Check by ISBN/ISSN or Title + Author. If already in catalogue, prompt *"already in catalogue"* with options to view/edit the existing record or add anyway.
  * **Results Handling:** Execute search chain. If multiple results return, display a selection list (`title`, `author`, `publisher`, `year`).
    * *Accept:* Open prefilled, editable `Book` form; auto-fetch cover from Open Library/Google Books if available (user may override with a camera photo).
    * *Reject / No Result:* Fall back to manual entry.
* **Manual Search (by Title / ISBN / ISSN):**
  * Uses the same ISBN validation/normalization and duplicate detection rules.
* **Manual Create Book Form:**
  * Includes all `Book` fields, `shelfLocation`, cover photo (from camera, gallery, or auto-fetched), multiple gallery images, and assignment to collections/series.

### Catalogue (Browse / Search / Filter / Sort)
* **Global Search:** Search across `title`, `author`, `publisher`, `ISBN/ISSN`, and `shelfLocation`.
* **Filters:** Author, publication year, publisher, collection, condition, read status, language, format, and status (`CATALOGUE`, `WISHLIST`, `FOR_SALE`).
* **Sort Options:** Title, author, publication year, date added, condition, and read status.
* **List Item UI:** Displays cover thumbnail, title, author, year, and collection badges.

### Collections
* **Overview:** Create collection (by name); display as grid tiles showing name and book count.
* **Detail View:** List items in collection; move items to another collection; delete book (with confirmation); add an existing catalogue book or create a new one.

### Series
* **Overview:** Create, delete, or rename series; list displays name, total count, and owned count.
* **Detail View:** Ordered list of slots (owned books + empty placeholders). Supports adding a book to a slot, removing a book (reverting the slot to a placeholder), reordering slots, and updating `totalBooks` (auto-adjusting slots).

### To Acquire (Wishlist)
* **Overview:** Create, delete, or rename wishlists.
* **Detail View:** List of books; add book (full record), delete book (with confirmation), rename list.
* **Promotion:** Promote a wishlist book directly to `CATALOGUE` status and assign it to collections/series.

### To Sell / Exchange
* Flat list of physical copies with status `FOR_SALE`.
* Add book (full record) + attach camera photos (stored as local files).
* Delete listing (with confirmation).

### Authors
* **Overview:** List all authors (searchable by both primary name and aliases).
* **Detail View:** View all owned books associated with the author.
* **Edit:** Update author name and add aliases/pseudonyms.
* **Merge:** Merge two authors together (relink all associated books to the primary author and remove the duplicate record).

### Statistics
* Display counts for total items, broken down by publication year, author, language, and publisher.
* Supports filtering; works completely offline.

### Export
* Generate a single-sheet `.xlsx` file (text only).
* **Columns:** All `Book` fields + comma-joined collection names + comma-joined series names.
* Saved to user-selected location via SAF; works completely offline.

### Settings
* **Language:** English only *(Phase 1)*.
* **Theme:** System / Light / Dark toggle (persisted).

### User Profile
* Minimal profile featuring an editable display name and basic user statistics.

---

## 7. Search & Barcode Logic

### Barcode Scan Flow
1. **Scan:** Capture barcode via ML Kit (supports `EAN-13`, `EAN-8`, `UPC-A`, `UPC-E`, `Code-128`, `Code-39`).
2. **Validate & Normalize:** Verify ISBN checksum; convert ISBN-10 → ISBN-13. Reject invalid barcodes.
3. **Duplicate Check:** Check local DB by ISBN/ISSN or Title + Author. If found, prompt user to view/edit existing entry or proceed anyway.
4. **Provider Lookup Chain:**
   * **If prefix is `978954` or `978619` (Bulgarian ISBNs):**
     1. Cobiss (HTML parsing via Jsoup)
     2. Open Library *(fallback)*
     3. Google Books *(fallback)*
   * **Else (All other prefixes):**
     1. WorldCat Search API *(if WSKey is configured)*
     2. Open Library
     3. Google Books
5. **Selection & Creation:**
   * Multiple results → Show selection list (`title`, `author`, `publisher`, `year`).
   * Accept → Open prefilled `Book` form + auto-fetch cover (Open Library/Google Books).
   * Reject / No results → Fall back to manual entry.

### Manual Search Flow
* Search by Title, ISBN, or ISSN using the same provider chain (Title searches primarily query Open Library and Google Books).

### Offline Handling
* Detect network state via `ConnectivityManager`.
* When offline: Disable barcode lookup and online search actions, and display an offline status banner.
* Keep manual entry, browsing, statistics, and export fully functional.

---

## 8. Image Handling

* **Cover Photos:** Stored in app-private storage; the database stores only the relative path (`coverPath`).
* **Gallery Images:** Stored in app-private storage and referenced via the `BookImage` table (multiple allowed per book).
* **Processing & Export:** Images are saved without compression and are excluded from XLSX exports.


## 9. Condition Help Text

* Use the exact help text defined in the specification for the `Condition` dropdown menu.

---

## 10. Backup & Restore

* **Backup:** Export the local database file to a user-chosen destination via SAF.
* **Restore:** Import a user-selected database file via SAF. Requires a confirmation dialog and triggers an app restart upon completion.

---

## 11. Error Handling & UX Rules

* **Confirmations:** Display confirmation dialogs for all delete actions.
* **Constraints:** No bulk operations and no undo functionality.
* **Form Validation:** Enforce required fields (`Title`, `Author(s)`, and `Language`) before saving.
* **Search Fallbacks:** Exhaust the provider fallback chain on search failures; if all providers fail, gracefully fall back to manual entry.

---

## 12. Testing

* **Unit Tests:** Repositories, series slot positioning/reordering logic, and author merge logic.
* **Instrumented Tests:** Room database migrations and DAO queries.
* **Manual Test Matrix:** Barcode scan flows (single & batch), online search fallbacks, offline mode behavior, and XLSX export formatting.

---

## 13. Milestones *(Proposed — To Confirm)*

1. **Foundation:** Project scaffold, Room database schema, and core navigation shell.
2. **Core Catalogue:** Manual book CRUD, author management, collections, and catalogue search/filter/sort.
3. **Series:** Series management with contiguous slot logic and drag/drop reordering.
4. **Lists & Marketplace:** Wishlist ("To Acquire") with promotion flow + "To Sell/Exchange" listings.
5. **Scanning & Metadata:** Single/batch barcode scanning, provider search integration, duplicate detection, and cover auto-fetch.
6. **Analytics & Data:** Statistics screen and offline XLSX export via SAF.
7. **Release Prep:** Database backup/restore, dark mode theming, UI polish, and automated/manual testing.

