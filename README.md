# Rupiya

Your earnings, in your own words.

Rupiya is a single-shop demo ledger for recording sales, collecting udhaar and reviewing UPI statement rows. Each browser receives its own fictional shop. The demo starts with Ayush owing ₹500, two customers named Ramesh, and a ₹450 UPI receipt from Meena.

## Start with Docker

Install Docker Engine or Docker Desktop with Compose v2 and run this command in the repository root.

```sh
docker compose up --build
```

Open **http://localhost:3000**. The application serves the Next.js production export and the Express API on the same origin. PostgreSQL stays on the internal Compose network. The application waits for database health, applies versioned migrations, and seeds a merchant when the browser first requests a session. No API key or .env file is needed.

| Setting | Default | Purpose |
| --- | --- | --- |
| PORT | 3000 | Host port in Compose, listening port when running Node directly |
| POSTGRES_PASSWORD | rupiya_local_demo | Local Compose database password |
| PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD | Compose supplies the connection | Native PostgreSQL client settings outside Compose |
| COOKIE_SECURE | false on local HTTP | Set to true behind your own HTTPS reverse proxy |
| RUPIYA_LOCAL_DB | unset | Optional PGlite data directory for local development |

`.env.example` contains local demo defaults. Compose binds to loopback. The HTTP-only session cookie expires after 30 days. Clearing cookies loses access to that browser’s shop. Export or delete the demo first if needed.

## Walk through the demo

1. Open **Voice assistant**. Choose **Use Ayush’s sample transaction**, or dictate the sample below. Review the proposed payment, credit purchase and closing balance. No entry appears in the ledger until confirmation.
2. The sample proposes ₹200 by UPI and ₹100 more on credit. **Confirm and save** produces ₹400 outstanding. To test editing, use a fresh demo and change 200 to 300 *before* confirmation. The proposed balance becomes ₹300. **Cancel draft** discards the local proposal without creating a financial entry.
3. Try “Ramesh ne 300 cash diye.” Choose Station Road or Temple Lane. For unsupported wording or an uncertain amount, edit the transcript or use **Manual entry**. Manual entry supports credit sales, paid sales, payments and expenses.
4. Open **Customers** and select a name to see its khata. **Transactions** provides date, customer, type and payment-method filters. Correct a saved entry by selecting it under **Correct a saved entry**, entering a reason and confirming its reversal.
5. Open **Reconciliation**, download **Sample CSV**, then choose the downloaded file. The rows include a reference match, an unmatched payment and two possible duplicates. Review the reason and explicitly link or reject the row. Resolution changes append to the decision history.
6. Open **Reminders & reports**, choose a customer and generate a draft. Review or edit the text before approving the system share sheet or text download.
7. Use **Settings** for available speech voices, playback speed, larger type, read-back privacy, full JSON export or deletion of your demo.

### Supported voice examples

- Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka samaan udhaar le gaya.
- Ramesh ne 300 cash diye.
- Cash sale of 120 rupees.
- UPI expense of 90 rupees.
- Ayush ne 100 ka samaan udhaar liya.
- Aaj kitna paisa aaya?
- Kiska paisa baaki hai?
- Ayush ka poora hisaab batao.
- Aaj ka UPI statement match karo.

The local parser matches explicit Romanized Hindi phrases. Amounts use digits and up to two fractional places. A spoken opening balance is checked against the recorded balance. Browser recognition may require a network connection and may return another script. Microphone access requires localhost or HTTPS, a compatible browser, and permission. No server audio storage, local OCR, bank connection, advanced noise cancellation or external language model is configured. Use the typed input on unsupported devices. Browser recognition confidence comes from the speech API. Parser acceptance means a supported deterministic pattern matched.

## Accounting and privacy

Amounts are INR integer paise. A credit sale adds to sales and receivables. A paid sale adds to sales and collections. A credit payment adds to collections and reduces the customer balance, including into an advance. Expenses are independent. The outstanding total sums positive customer balances. Daily totals use Asia/Kolkata. Reversals offset the original amounts on the correction date.

Each transaction confirmation uses its server-issued proposal UUID as its idempotency key. The API locks the merchant, checks for stale balances, inserts all entries and verifies the persisted IDs within the same database transaction. Retries return the same entries. All record lookups include the merchant derived from the hashed session token. Composite foreign keys enforce ownership. The API expects a same-origin custom request header for mutations and uses strict cookies, security headers, parameterized queries, body validation and rate limits.

Draft transcripts and reviewed proposal IDs can be recovered within the same browser tab. Explicitly reviewed proposals are retained in the server audit trail until demo deletion. Offline confirmation requires a deliberate retry after reconnecting. No background posting occurs. Reconciliation suggestions use integer amount and IST date, then compare reference and customer when available. A match records a merchant decision only. Imported rows preserve the source field values. Link and rejection history is included in JSON export.

## Development and tests

Use Node.js 22.13+ and npm. Install locked dependencies, then run the checks.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

With an existing PostgreSQL database, set the PG connection variables and run `npm start` after building. For a local demo, **`npm run dev`** builds the interface and starts the application on port 3000 using an embedded PostgreSQL ledger in `.local/ledger`. To reuse the built interface and choose a data directory in PowerShell:

```powershell
$env:RUPIYA_LOCAL_DB = '.local'
npm start
```

PGlite runs PostgreSQL in-process and is installed with development dependencies. The default Docker runtime uses the pg driver and an independent PostgreSQL service. Unit tests exercise paise calculations, advance balances, expenses, duplicate names, parsing and matching. HTTP integration tests run the migrations and exercise cookie isolation, confirmation retries, reversal, reconciliation, export and deletion.

### Stop, resume and reset

`docker compose down` stops the services and retains the named ledger volume. Use `docker compose up` to resume. For a single-shop reset, use **Settings → Delete my demo ledger**. To permanently erase *every* demo in this Compose project, run `docker compose down -v` and start again. Preserve your browser cookie across restarts to reopen the same merchant.

## Source layout

| Path | Responsibility |
| --- | --- |
| frontend/app | Responsive React screens, speech adapter, editable transcript, confirmation UI |
| shared/ledger.ts | Request and response types, money input validation, INR and IST formatting |
| backend/app.ts | Same-origin Express API, sessions, merchant authorization and writes |
| backend/ledger.ts | Derived customer balances and daily totals |
| backend/parser.ts | Deterministic phrase parser and future provider interface |
| backend/reconciliation.ts | Strict CSV import, matching and resolution views |
| backend/store.ts | Transaction boundary, PostgreSQL/PGlite adapters and migration runner |
| database | Schema constraints and deterministic demo scenarios |
| tests | Domain and HTTP integration tests |

### HTTP API

All routes use the `/api` prefix. Send JSON and `X-Rupiya-Request: 1` for mutations. Start a demo session and retain its cookie for ledger routes.

| Method and path | Result |
| --- | --- |
| GET /health, /ready | Process liveness and database readiness |
| POST /session | Start or resume an isolated demo |
| GET /book | Dashboard totals, customers and recent-first ledger |
| GET /customers, /customers/:id | Customer directory or ledger |
| GET /transactions | Filter with date, customer UUID, kind or method |
| POST /proposals | Submit transcript, optional selected customer UUID or validated manual fields. Returns a question, query answer or reviewable proposal |
| POST /proposals/:id/confirm | Requires confirm equal to save. Returns verified record IDs and refreshed book |
| POST /transactions/:id/reverse | Requires reason and confirm equal to reverse |
| GET /reconciliation | Statement rows, suggestions and current decisions |
| POST /reconciliation/import | Submit filename and CSV text, max 100 KB and 500 rows |
| POST /reconciliation/:id | Submit action link with a payment UUID, or action reject |
| POST /reports | Submit customer UUID and kind reminder or statement |
| GET /export | Merchant-scoped JSON including drafts and audit history |
| DELETE /data | Requires confirm equal to delete my demo |

## Verification

The production export, TypeScript check, lint and 17 automated tests passed on Windows. The disk-backed test closes and reopens PGlite and checks the saved payment. A headless Edge walkthrough exercised the typed speech fallback, ambiguous names, cancellation, correction before confirmation, a lost confirmation response followed by a safe retry, CSV review, statement drafting and mobile navigation. Physical microphone capture and audible playback still need a device check.

The development host has no Docker executable. The clean Compose launch, container restart and named-volume persistence still require verification on a Docker-enabled machine. This prototype is for fictional records and local review. It does not provide multi-staff identity, automated settlement verification, bulk production operations or a public deployment.
