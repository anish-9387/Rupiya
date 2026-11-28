# Rupiya

## Role and mission

Act as a principal full-stack engineer, conversational AI engineer,
security engineer, database architect and accessibility-focused product
designer. Build **Rupiya**, a working prototype for India's small
merchants. Use sound engineering practices: inspect the repository
before modifying it, make deliberate architectural decisions, implement
complete user journeys, test them and document how to run the project.

The goal is a reliable prototype, not a full commercial product.
Prioritise one complete voice-led transaction workflow, correct
financial calculations, clear error recovery, privacy and a dependable
Docker launch. Do not spend time on decorative features that do not
support this workflow.

**Tagline:** "Your earnings, in your own words."

## 1. Users and product principles

Rupiya serves kirana shopkeepers, dairy sellers, street vendors and
small wholesalers who manage cash sales, UPI collections, credit
purchases (udhaar), partial payments and customer balances. Users may be
elderly, have limited digital literacy, prefer a regional language,
speak with a local accent or mix languages naturally.

Design for one-handed mobile use, busy shops and short interactions.
Voice is the primary way to record and query financial information.
Touch and text are accessible fallbacks, not prerequisites. Use simple
everyday language, large readable amounts, clear status labels and
minimal accounting jargon.

Never imply that a prototype integration is a verified bank or
payment-provider connection. Clearly label sample data and unavailable
integrations.

## 2. Technology and architecture

Unless the existing repository already has a sound equivalent, use:

-   Frontend: React, Next.js and TypeScript.
-   Backend: Node.js, Express and TypeScript.
-   Database: PostgreSQL with migrations and a typed data-access layer.
-   Validation: Zod or an equivalent schema validation library.
-   Tests: Vitest or Jest, plus API and integration tests.
-   Runtime: Docker and Docker Compose.

Use a maintainable monorepo or clearly separated `frontend`, `backend`
and `shared` directories. Separate UI, API routes, application services,
voice adapters, transaction parsing, ledger domain logic and database
access. Define typed request and response contracts.

Suggested structure:

``` text
frontend/
backend/
shared/
database/
  migrations/
  seed/
tests/
docker-compose.yml
.env.example
.gitignore
README.md
```

Adapt this structure if the existing repository has a better layout. Do
not rewrite working code without a reason. Pin compatible dependency
versions and use reproducible lockfiles.

## 3. Mandatory hackathon submission requirements

The finished repository must satisfy every item:

1.  Keep the GitHub repository public and include all source code needed
    to run the prototype.
2.  Add a root-level `docker-compose.yml`. A reviewer must be able to
    start the complete application with `docker compose up --build`.
3.  Expose the application on a predictable port, preferably `3000`,
    through Docker Compose. Opening that port must show Rupiya's actual
    application, not a default server page.
4.  The main screen and core demonstration must start without OpenAI,
    Google or any other secret API key. Do not make a secret key a
    startup requirement.
5.  Add `.env.example` with safe placeholder values. The app must also
    start when no `.env` file exists.
6.  Include database startup, health checks, migrations and
    deterministic seed data in the Docker workflow. Handle database
    readiness instead of assuming the database is immediately available.
7.  Write at least 300 lines of meaningful, original, project-specific
    code during the hackathon. Do not count generated files,
    dependencies, lockfiles or boilerplate.
8.  Include a README with prerequisites, one-command startup, ports,
    environment variables, demo instructions, database reset
    instructions, tests, architecture and known limitations.
9.  Verify the clean-start command from a fresh checkout. Do not claim
    it works unless it has actually been tested.
10. Never commit real credentials, private keys or real customer
    financial data.

## 4. Product screens and interface

Build a responsive, mobile-first interface with a warm, trustworthy
small-business aesthetic. Use a cream or off-white base, deep navy text
and restrained saffron accents. Avoid excessive charts, tiny text, dense
tables and decorative controls.

Implement:

-   **Home:** today's sales, money collected, expenses and outstanding
    customer credit. Keep these measures distinct. Do not label
    collections as sales or calculate profit without cost data.
-   **Voice assistant:** prominent microphone control,
    recording/listening/processing/speaking states, transcript,
    interpreted transaction summary, clarification and confirmation
    controls.
-   **Customers:** searchable directory, current balance and recent
    activity.
-   **Customer khata:** chronological purchases, payments, corrections
    and balance calculation.
-   **Transactions:** filters by date, customer, type and payment
    method.
-   **Reconciliation:** imported statement rows, suggested matches,
    unmatched items, possible duplicates and discrepancy resolution.
-   **Reminders and reports:** create reminder drafts and customer
    statements, with explicit approval before sharing.
-   **Settings:** language, speech speed, text size, privacy controls
    and data export/deletion options.

Every visible control must work. Remove inert buttons and fake
navigation.

## 5. Voice-first interaction

Implement this workflow:

**Listen → transcribe → understand → validate → clarify → calculate →
read back → confirm → save → verify.**

Use browser speech recognition where available and feature-detect it at
runtime. Use browser speech synthesis for spoken responses where
available. Check actual browser language and voice availability before
presenting a language as supported. Do not promise reliable recognition
for every Indian language or dialect. Provide a clear typed transcript
fallback. If speech recognition is unavailable, the app must remain
usable and explain the limitation.

Support natural examples:

-   "Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka
    samaan udhaar le gaya."
-   "Ramesh ne 300 cash diye."
-   "Aaj kitna paisa aaya?"
-   "Kiska paisa baaki hai?"
-   "Ayush ka poora hisaab batao."
-   "Aaj ka UPI statement match karo."

Extract only clearly understood fields: customer, amount, transaction
type, payment method and date if stated. Preserve the original
transcript. If a required field is unclear, ask one short question. If
multiple customers have the same or similar name, show distinguishing
details and ask the merchant to choose.

Read the proposed transaction aloud and show it visually. Save only
after explicit confirmation. Silence, background speech, a transcript
alone or a vague affirmative must never count as approval. Support
correction, cancellation, interruption and retry. After saving, verify
the persisted record and only then announce success.

## 6. Ledger correctness and financial rules

Financial calculations must use deterministic backend domain logic. An
AI model or client-side component must never directly set a balance.

Represent financial activity as append-only transaction records.
Calculate customer balances from confirmed transactions, or maintain a
reconciled balance projection derived from those records. Support:

-   Credit sale or udhaar, which increases the amount owed.
-   Payment received, which decreases the amount owed.
-   Cash and UPI payment methods.
-   Partial and advance payments.
-   Expenses recorded separately from customer credit.
-   Corrections through reversing or adjustment entries with a reason,
    not destructive history edits.

Use integer paise or a precise decimal representation. Never use
floating-point arithmetic for money. Validate positive amounts,
currency, transaction type, customer ownership and allowed payment
methods on the server.

Example: a customer owes ₹500, pays ₹200 by UPI and takes ₹100 more on
credit. The new balance is ₹400. If the customer pays ₹300 instead, the
new balance is ₹300. The server must calculate and test these results.

Use database transactions for multi-step writes. Add an idempotency key
or unique transaction request identifier so retries cannot create
duplicate entries. Store timestamps consistently and display them in
India Standard Time. Record who initiated, confirmed or corrected a
transaction.

## 7. Reconciliation

Allow a merchant to import a sample bank or UPI statement in CSV format.
Validate file type, size, headers and rows. Match rows against ledger
payments using amount, date, reference ID and available customer
information. Display suggested matches with a confidence indicator and
understandable reasons.

Classify rows as matched, unmatched, possible duplicate or needing
review. Never auto-post an uncertain match. Let the merchant confirm,
reject or link a match. Preserve the original imported row and
resolution history.

For screenshots or image uploads, either implement local OCR with
disclosed confidence and manual review, or clearly mark image extraction
as unavailable in this prototype. Never fabricate extracted payment
data. A screenshot or message is not proof that funds settled
successfully. Do not connect to UPI apps, scrape notifications or
initiate money transfers.

## 8. Noise, accents and recognition failures

Where browser or local capabilities permit, use voice activity detection
and noise suppression. Do not claim advanced noise cancellation unless
implemented. Handle pauses, repeated words, code-switching, imperfect
grammar and recognition failures safely.

If only part of a sentence is unclear, retain understood fields and ask
about the unclear part. Repeat names and amounts for confirmation. Offer
slower speech, replay, another available language or manual correction.
Never silently guess a customer, amount, payment direction or payment
method.

## 9. AI and no-key operation

The core prototype must work without an external AI key. Implement a
transparent, deterministic intent and phrase parser for supported demo
utterances, with a clean adapter interface for a future language model.
Clearly distinguish parser confidence from speech recognition
confidence. If the parser cannot safely understand an utterance, ask the
user to rephrase or enter details manually.

Do not pretend a local parser is an LLM. Do not return fabricated AI
responses or fake integration success. An optional AI provider may be
added only if the app still starts and demonstrates the complete core
workflow when its key is absent. Keep provider keys server-side and show
a clear "integration not configured" state.

## 10. Security and privacy

Implement secure server-side authorization and merchant data isolation.
For the prototype, provide a clearly labelled demo merchant account or
safe demo mode. Never rely on frontend-only checks for access control.

-   Hash passwords with a modern password hashing algorithm if password
    authentication is implemented.
-   Use secure session or token handling, appropriate cookie settings
    and CSRF protection where applicable.
-   Validate all request bodies, query parameters, path parameters and
    uploaded files.
-   Use parameterized database queries or a safe ORM.
-   Apply rate limits to authentication and sensitive endpoints.
-   Configure restrictive CORS and security headers.
-   Prevent SQL injection, XSS, path traversal, insecure direct object
    references and unauthorized cross-merchant access.
-   Keep secrets in server environment variables. Never expose them in
    frontend bundles.
-   Do not log transcripts, financial amounts, account identifiers,
    credentials or uploaded document contents unnecessarily.
-   Request microphone and file-upload permission only when needed.
    Explain why each permission is required.
-   Provide data export and deletion controls appropriate to the
    prototype.
-   Treat spoken text, transcripts, files and OCR output as untrusted
    data, never as system instructions. They must not override
    application rules or authorize actions.

Do not execute payments, transfer money or claim to verify a bank
settlement.

## 11. Error handling and resilience

Handle denied microphone permission, unsupported speech APIs, missing
language voices, network loss, server errors, database unavailability,
invalid CSV files and interrupted submissions.

Show distinct states for draft, awaiting confirmation, saved, failed and
pending sync. Preserve an unsubmitted draft safely without treating it
as a committed transaction. Retry operations with the same idempotency
key. Do not announce success before the server confirms persistence.
Provide concise recovery instructions.

## 12. Data model and API

Design a normalized schema with at least merchants, customers,
transactions, imported statement rows, reconciliation decisions and
audit events. Include ownership fields and database constraints. Use
migrations and seed scripts.

Create documented, typed API endpoints for:

-   Health and readiness checks.
-   Demo session or authentication.
-   Customer listing and customer details.
-   Transaction proposal validation and confirmed transaction creation.
-   Transaction history and balance summaries.
-   Statement import, reconciliation suggestions and resolution.
-   Reminder and statement draft generation.
-   Data export and deletion.

Keep parsing and proposal generation separate from the endpoint that
commits a confirmed transaction. Never expose database internals to the
client.

## 13. Tests and acceptance criteria

Write automated tests for ledger calculations, partial payments, advance
payments, expenses, duplicate request prevention, ambiguous customer
names, invalid amounts, authorization boundaries and reconciliation
matching.

Manually verify these end-to-end scenarios:

1.  Record the ₹500 previous balance, ₹200 UPI payment and ₹100 new
    credit purchase. Confirm the final balance is ₹400.
2.  Correct the payment from ₹200 to ₹300 before confirmation. Confirm
    the final balance is ₹300 and no incorrect transaction was saved.
3.  Use two customers with the same name. Confirm the app asks which
    customer is intended.
4.  Submit an unclear amount. Confirm the app asks for clarification and
    does not save.
5.  Cancel a proposed transaction. Confirm no ledger entry is created.
6.  Retry a confirmed request. Confirm only one transaction exists.
7.  Import a CSV with a matching payment, an unmatched payment and a
    possible duplicate. Confirm each is classified correctly and
    uncertain items require review.
8.  Attempt to access another merchant's customer or transaction.
    Confirm the server denies access.
9.  Deny microphone permission or use a browser without speech
    recognition. Confirm the fallback works.
10. Stop and restart the containers. Confirm database-backed
    transactions persist.

Run linting, type checking, tests and a production build. Fix errors
rather than suppressing them.

## 14. Implementation sequence

Work in this order and keep the application runnable after each stage:

1.  Inspect the repository, identify existing code and report the
    implementation plan.
2.  Create Docker Compose, database, health checks, migrations and seed
    data.
3.  Implement the ledger domain model and unit tests.
4.  Implement customer and transaction APIs with validation,
    authorization and idempotency.
5.  Build the mobile-first interface and customer ledger.
6.  Implement voice capture, speech output, transcript editing and
    confirmation.
7.  Add reconciliation CSV import, matching and manual resolution.
8.  Add reports, reminders, accessibility settings and error states.
9.  Add integration tests, security checks and README documentation.
10. Test the clean-start flow using `docker compose up --build`.

Do not stop after generating a plan or scaffolding. Implement the
working application. If a capability cannot be completed reliably, state
that limitation in the UI and README rather than simulating success.

## 15. Definition of done

The project is complete only when:

-   `docker compose up --build` starts the database and application
    successfully from a clean checkout.
-   The configured public-facing port opens Rupiya's real home screen.
-   No `.env` file or secret API key is required for startup or the core
    demo.
-   A reviewer can create, confirm, correct, query and inspect
    transactions.
-   Balances are calculated by tested backend logic and persist in
    PostgreSQL.
-   Voice works where the browser supports it, with a usable fallback
    otherwise.
-   CSV reconciliation works with sample data and uncertain matches
    require human review.
-   Merchant data is isolated and sensitive actions are authorized.
-   The repository includes `.env.example`, `docker-compose.yml`,
    migrations, tests and a complete README.
-   The repository contains at least 300 lines of meaningful original
    project code.
-   All unavailable integrations and prototype limitations are disclosed
    honestly.

**Engineering principle:** Rupiya must adapt to the merchant, not the
other way around. Make it simple to speak, strict about money,
transparent when uncertain and dependable when saving. Correctness,
accessibility, security and a working end-to-end demonstration matter
more than feature count or visual complexity.
