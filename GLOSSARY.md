# Tsundoku

The domain vocabulary for Tsundoku — a family-shared library of books, magazines, and other printed media.

## Family & Accounts

**Family**:
A group of users sharing one library. Created by the first user, who becomes its **Owner**; additional users join by invitation.

**Owner**:
The **Family** member who created it. Invites and removes members and runs backup/restore.

**Member**:
A user who accepted an invitation into a **Family**. Has full access to the family library but cannot invite/remove members or restore backups.

**Invitation**:
A single-use, expiring offer to join a **Family**, sent by email and accepted by the recipient.

## Library

**Book**:
Any catalogued item of printed media (a book, magazine, comic, or other). A record with a required title, language, and at least one author.

**Media Type**:
The kind of printed media a **Book** is (`BOOK`, `MAGAZINE`, `COMIC`, `OTHER`). Determines whether binding **Format** applies.

**Catalogue**:
The browsable family library — all **Book** records, regardless of **Status**.

**Status**:
A **Book**'s lifecycle state: `CATALOGUE` (owned), `WISHLIST` (wanted), or `FOR_SALE` (a physical copy offered for sale/exchange).

**Wishlist**:
A named list of wanted **Book** records (`WISHLIST` status). A wishlist book may belong to zero or more wishlists.

**Promotion**:
Moving a **WISHLIST** book to `CATALOGUE`: flips its **Status**, removes it from its wishlists, and assigns collections/series.

**Listing**:
A **Book** record with **Status** `FOR_SALE`, representing one physical copy offered for sale or exchange. Multiple copies of the same title are separate records.

**Archive**:
The permanent resting place of disposed records. Archiving a **Book** copies its snapshot (with a reason: `SOLD`, `ARCHIVED`, `LOST`, `OTHER`) into the archive table and removes it from the active library.

**Collection**:
A named grouping of **Book** records a family curates by its own logic (e.g., "Favourites"). Many-to-many with books.

**Series**:
A named, ordered sequence of positions (`1..N`) that a family fills with **Book** records; empty positions are placeholders.

**Slot**:
One position inside a **Series**, either filled by a book or empty. Slots stay contiguous when books are added, removed, or reordered.

**Author**:
The canonical named creator of a **Book**, linked many-to-many with books.

**Alias**:
An alternative name (pseudonym, variant spelling) under which an **Author** may be searched or matched.

**Merge**:
Combining two **Author** records: all book links and **Alias**es move to the surviving author.

## Metadata & Media

**Cover**:
The single primary image of a **Book** (uploaded or auto-fetched from a metadata provider), referenced by a relative path.

**Gallery Image**:
An additional photo of a **Book** beyond its **Cover**.

**Provider**:
An external metadata source consulted during barcode/manual search (Cobiss, Open Library, Google Books).

**Condition**:
A seven-level rating of a physical copy's state, from `Poor` to `Mint`, with fixed help text shown in the UI.
