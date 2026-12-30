# Tsundoku

A self-hosted web application for cataloguing books, magazines, and other printed media — with collections, series, wishlists ("To Acquire"), sell/exchange listings, author management, statistics, and CSV export.

Built around a **family library**: one shared catalogue per family, with an invitation-based membership flow.

See [spec.md](./spec.md) for the full functional specification and [GLOSSARY.md](./GLOSSARY.md) for the domain vocabulary. Architectural decisions live in [`docs/adr/`](./docs/adr/).

## Tech Stack

- **Next.js 16** (App Router, Turbopack) + **TypeScript**
- **Tailwind CSS v4**
- **PostgreSQL** via **Prisma**
- **better-auth** (families = organizations, invitation flow)
- **next-intl** — English & Bulgarian
- **@zxing/library** — browser barcode scanning (planned, Milestone 5)
- **dnd-kit** — series slot drag & drop (planned, Milestone 3)
- **Vitest** + **Playwright** — testing

## Getting Started

### Prerequisites

- Node.js 20+
- Docker & Docker Compose (for PostgreSQL and the reference deployment)
- pnpm (recommended) or npm

### Local Development

```bash
# 1. Install dependencies (postinstall generates the Prisma client)
pnpm install

# 2. Configure environment
cp .env.example .env
# then set AUTH_SECRET, e.g. `openssl rand -base64 32`

# 3. Start PostgreSQL
docker compose up -d db

# 4. Apply the database migrations
pnpm db:migrate

# 5. Run the dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### First Run

1. **Create an account** at `/sign-up`.
2. **Create your family** on the onboarding screen — you become its Owner.
3. Invite members from **Settings → Family**.

If `REGISTRATION_INVITE_CODE` is set, new accounts must enter that code on the sign-up screen.

Invitations are emailed when SMTP is configured; otherwise the invitation link is printed to the server console, and invitees can accept pending invitations from the onboarding screen after signing up with the invited email address.

> Camera-based barcode scanning (Milestone 5) requires a secure context — use HTTPS or `localhost`.

### Environment Variables

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Secret for better-auth sessions (32+ random bytes) |
| `NEXT_PUBLIC_APP_URL` | Public base URL of the app |
| `REGISTRATION_INVITE_CODE` | Optional; when set, sign-up requires this invitation code |
| `APP_ADMIN_EMAILS` | Optional comma-separated account emails that can switch the active family to any family in the app |
| `IMAGES_DIR` | Directory for cover/gallery images (default `./data/images`) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Optional SMTP for invitation emails |
| `GOOGLE_BOOKS_API_KEY` | Google Books API key (Google Books metadata mode) |
| `SERPER_API_KEY` | Serper.dev API key (Serper + AI mode) |
| `OPENAI_API_KEY` | OpenAI API key for metadata extraction (Serper + AI mode) |
| `OPENAI_MODEL` | Extraction model (default `gpt-4o-mini`) |
| `OPENAI_BASE_URL` | Optional OpenAI-compatible base URL (e.g. a local model) |

### Production (Docker Compose)

```bash
docker compose up -d
```

Brings up PostgreSQL and the standalone Next.js server with persistent database and image volumes. The app container runs `prisma migrate deploy` from its entrypoint before starting. Set `AUTH_SECRET` in `.env` first.

### Deploy to Docker Swarm (Portainer or CLI)

The stack lives in [`stack.yml`](./stack.yml) and is self-contained: the app container applies migrations on startup, so a Portainer stack update/redeploy needs no separate migration step.

**Portainer:**
1. Stacks → Add stack → Repository (this repo) with compose path `stack.yml`, or paste `stack.yml` into the web editor.
2. Environment variables:
   - `PUBLIC_URL=https://your-domain.example`
   - `GOOGLE_BOOKS_API_KEY=<key>`
   - `SERPER_API_KEY=<key>`
   - `OPENAI_API_KEY=<key>`
   - optionally `OPENAI_MODEL`, `OPENAI_BASE_URL`
   - `REGISTRATION_INVITE_CODE=<code>` (optional; restricts sign-up)
   - `APP_ADMIN_EMAILS=<emails>` (optional; comma-separated app administrators)
   - optionally `APP_PORT`, `DB_NODE`, `APP_NODE`, `APP_IMAGE`
   - `DB_NODE`/`APP_NODE` must be **Swarm node hostnames** from `docker node ls` (e.g. `dev`), not DNS names like `dev.house.local` — a mismatch leaves Postgres Pending.
3. The external secrets `tsundoku_db_password` and `tsundoku_auth_secret` must exist (deploy once with `./deploy.sh`, or create them with `docker secret create`).
4. To ship code changes: run `BUILD_ONLY=1 ./deploy.sh` (or a CI build) to push a new `:latest` image, then use Portainer's **Re-pull image and redeploy**.

**CLI:**

```bash
./deploy.sh
```

Creates the secrets on first run, builds and pushes the app image, deploys `stack.yml`, and smoke-tests `/sign-in`. Overrides: `STACK`, `IMAGE_BASE`, `TAG`, `APP_PORT` (default `3005`), `PUBLIC_URL` (default `http://localhost:3005`), `DB_NODE`, `APP_NODE` (both default `dev`), `GOOGLE_BOOKS_API_KEY`, `REGISTRATION_INVITE_CODE`.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Start the production server |
| `pnpm lint` | Lint the codebase |
| `pnpm test` | Run unit tests (Vitest) |
| `pnpm test:e2e` | Run end-to-end tests (Playwright) |
| `pnpm db:generate` | Regenerate the Prisma client |
| `pnpm db:migrate` | Create/apply migrations in development |
| `pnpm db:deploy` | Apply existing migrations (production) |
| `pnpm db:studio` | Open Prisma Studio |

### Testing Notes

- **Unit tests (87):** ISBN normalization/validation, CSV escaping, duplicate matching, form validation, metadata/cover matching, cover download fallback/errors, book change diffs, usage summaries, storage rules, and app-admin configuration.
- **E2E tests (20):** smoke (EN/BG), catalogue create/edit/view modes, book change log and cover picker (including blocked-source errors), cover fetch, series slots, wishlist promotion/sell groups, scan page, profile cleanup, app admin switching, statistics/export/backup. Playwright runs against the production build (`pnpm build && pnpm start`) with auth rate limiting disabled via `E2E_DISABLE_RATE_LIMIT=1`.
- E2E tests need a running database and Playwright browsers:
  `pnpm exec playwright install chromium`, then `pnpm test:e2e`.
- Camera capture cannot be exercised headlessly; the scan e2e covers the page and manual-search UI instead.

## Features

- Family library with invitation-based membership (Owner/Member), with optional invite-code-gated registration.
- **App administrator family switcher:** accounts listed in `APP_ADMIN_EMAILS` can switch the active family to any family in the app from the sidebar family menu, Settings, or the onboarding screen.
- Books, magazines, comics: full metadata, condition, shelf location, signed/read state, acquisitions, cover upload/auto-fetch.
- Collections, series with contiguous slots and drag-and-drop reordering, wishlists with promotion, sell/exchange listings.
- Authors with aliases and merge.
- Catalogue search, filters, sort, pagination.
- Barcode scanning (ZXing) with single/batch queue, ISBN validation, duplicate detection, and metadata lookup via **Serper + OpenAI** (default, per-user) or **Google Books**, with Open Library fallback and AI-selected covers. Batch items stay queued after saving one and can be created in bulk. The camera viewfinder shows live scan feedback, beeps on detection, and offers a flashlight toggle on supported devices.
- **Cover photo search:** photograph a cover and have OpenAI vision read the title/author/ISBN, then run the same metadata lookup; the photo is cached by image hash so it's only read once. It needs Serper + OpenAI keys.
- **Complete AI metadata:** Serper + OpenAI lookups always return publisher, publication year, page count, language and a cover URL (estimates when sources omit facts; deterministic language/cover fallbacks), with one retry for incomplete responses. Existing cached entries are refreshed on next lookup.
- **Cobiss-style catalogue fields:** subtitle (separate field), place of publication, dimensions, genre, notes and list price are extracted via Serper + OpenAI when a Cobiss/publisher record provides them, and appear in the form and book page.
- **Clean up books (Profile):** family owners/admins can delete all books in the family after a confirmation dialog; authors, collections, series, wishlist lists and archived books are kept.
- **Restore from archive:** archived books can be restored to the active library from the Archive page with their snapshot metadata, cover, status, author names and change history.
- **Book change log:** each book detail page ends with a newest-first log of creation, field edits, cover changes/removal, archive/restore, and collection/series/wishlist/sell-group membership changes, each with the user and date/time. History is preserved through archive/restore and JSON backup.
- **Suggest covers:** a button on the book detail page offers up to 5 ranked cover candidates (including alternatives to a confidently auto-fetched cover) and applies the one the user picks. If a source blocks automated downloads (e.g. Cloudflare 403), the app tries an accessible image-search alternative and otherwise explains the exact reason while keeping alternatives, Open image, and manual-upload links available.
- **Searchable book picker:** Collections, series slots, wishlist lists and sell/exchange groups use a fuzzy combobox (case/diacritic-insensitive, typo-tolerant) matching title, author or ISBN instead of a long native dropdown.
- **Manual title search:** returns up to 10 distinct matches using Serper + AI list extraction, topped up with Google Books/Open Library; switching between ISBN and Title clears the field.
- **To Acquire lookup:** Adding a new wishlist book starts with ISBN/title search through the existing Serper + AI (or Google Books) lookup pipeline with prefilled review, plus a manual-entry option; existing catalogue books can be added to a wishlist via the fuzzy picker.
- **Per-user AI usage (Profile):** all-time OpenAI token totals split by model + Serper search/images request counts, and a query log showing each call's provider/model/token breakdown for that user.
- **To Sell/Exchange groups:** default "To sell" and "To exchange" groups (plus custom groups) where existing catalogue books are picked and added; removing returns the book to the catalogue.
- Home **Recent additions** rows show covers and link straight to each book.
- Statistics with catalogue filters; CSV export; owner-only JSON backup/restore.
- English and Bulgarian UI; system/light/dark theme.

## Project Structure

```
├── app/
│   ├── [locale]/          # Localized routes (en / bg)
│   │   ├── (auth)/        # Sign-in / sign-up
│   │   ├── (app)/         # Protected shell: home, catalogue, settings, …
│   │   └── onboarding/    # Create or join a family
│   ├── api/auth/          # better-auth handler
│   └── globals.css
├── components/            # UI components (shell, auth, settings, …)
├── i18n/                  # next-intl routing, navigation, request config
├── lib/                   # Auth, Prisma, family context, ISBN, CSV
├── messages/              # en.json / bg.json translations
├── prisma/                # Schema + migrations
├── tests/                 # unit/ and e2e/
├── proxy.ts               # Next 16 proxy (locale routing)
├── spec.md                # Functional specification
└── GLOSSARY.md            # Domain vocabulary
```

## Milestone Status

- **M1 — Foundation:** done (scaffold, schema, auth + families, shell, i18n, theming).
- **M2 — Core Catalogue:** done (manual book CRUD with archive, authors + aliases + merge, collections, catalogue search/filter/sort).
- **M3 — Series:** done (series CRUD, contiguous slots, drag-and-drop reordering, total management).
- **M4 — Lists & Marketplace:** done (wishlists with promotion, sell/exchange listings, archive view, archive-on-dispose).
- **M5 — Scanning & Metadata:** done (camera scanning with ZXing, ISBN validation/normalization, Google Books API with Open Library fallback, duplicate detection, batch queue, manual ISBN/title search, cover auto-fetch and upload).
- **M6 — Analytics & Data:** done (statistics with catalogue filters, CSV export, owner-only JSON backup/restore, bulk missing-cover fetch with review candidates).
- **M7 — Release Prep:** done (loading/error states, scan shortcut, validation tests, documentation).

## Known Limitations

- Serper + AI requires `SERPER_API_KEY` and `OPENAI_API_KEY`; results (including the chosen cover URL) are cached in the `metadata_cache` table so each ISBN is only billed once.
- Google Books mode needs `GOOGLE_BOOKS_API_KEY`; some Bulgarian editions have transliterated Latin titles in that mode.
- Cobiss remains unsupported directly: its catalogue is behind an Anubis bot challenge and cannot be scraped server-side.
- Camera scanning requires HTTPS (or localhost); plain-HTTP origins do not expose `getUserMedia`.
- Batch scanning queues items for one-at-a-time review or a bulk **Create all books** action; saving one item keeps the rest of the queue intact. Bulk creation skips duplicate ISBNs and items without metadata.
- Fetch covers (sidebar Data) opens the catalogue in tile selection mode filtered to books without covers, fetches covers through the configured metadata provider (Serper + AI by default), and presents ambiguous matches for review. Runs are capped at 20 books each and show the estimated API usage before starting.
- Backup covers database records, active book change logs, and archived change-log snapshots; image files stay in `IMAGES_DIR`.
- **Archive & restore:** archived books can be restored from the Archive page back into the library with their snapshot fields, cover, status and authors.

## License

*To be decided.*
