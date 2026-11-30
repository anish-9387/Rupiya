# Rupiya

Your earnings, in your own words.

Rupiya is a prototype voice-led ledger for small shops: say what happened, hear it read back, confirm, and it is in the khata. It records credit sales (udhaar), payments, counter sales and expenses, keeps each customer's balance, and helps compare a UPI statement with the ledger.

Everything in it is sample data. Each browser gets its own fictional shop, seeded with Ayush owing ₹500, two customers both named Ramesh, and a ₹450 UPI payment from Meena. There is no bank or payment-provider connection of any kind.

## Deploy the hosted demo

Use the same Git commit and repository root for both projects. The browser calls `/api/*` on Vercel. Vercel forwards those requests to Render, so the browser keeps its secure, HTTP-only session cookie on the frontend domain. Render stores the ledger in managed PostgreSQL and applies migrations on startup.

### 1. Prepare the release

Commit the deployment changes to your release branch and push it to the public GitHub repository. Keep the real `.env` ignored. Both providers need `package.json`, the lockfile, `shared/`, and the deployment manifests at the repository root. The steps below assume the production branch is `main`.

### 2. Create the Render backend and database

1. In Render, select **New → Blueprint**, connect `anish-9387/Rupiya`, select the release branch and use `render.yaml` from the root.
2. Enter **`APP_ORIGIN`** when prompted. Use your stable Vercel production origin if known. If this is the first deploy and the domain is unknown, enter `https://setup.invalid` temporarily. The API can start and pass its database readiness check while you set up Vercel. Replace this value in step 4.
3. Review and apply the Blueprint. It creates the `rupiya-api` **Node web service** and `rupiya-ledger` **PostgreSQL 16** database on free plans in **Singapore**. The database permits internal connections and has an empty external IP allowlist.
4. For optional Groq interpretation, open **rupiya-api → Environment**, add `GROQ_API_KEY` as a secret, and save and deploy the change. The key-free voice demo works with the built-in parser.
5. Copy the API's actual public HTTPS origin from its Render dashboard. Visit `/api/ready` on it and expect `{"ready":true}`. The API-only service has no home page. A 404 at its root is expected.

| Render web service setting | Value |
| --- | --- |
| Root directory | Leave blank (repository root) |
| Runtime / Node version | Node / 22 |
| Build command | `npm ci --omit=dev` |
| Start command | `npm run start:api` |
| Health check path | `/api/ready` |
| Pre-deploy command | Leave blank. Startup runs migrations. |

The free service can take time to wake up. Free Render PostgreSQL expires 30 days after creation. Choose the database plan and creation date to cover judging. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Free-instance limits](https://render.com/docs/free)

### 3. Create the Vercel frontend

1. In Vercel, select **Add New → Project**, import the same repository, and select the release branch as the production branch.
2. Use the settings below. Choose **Other** because Rupiya builds a static Next.js export and packages the routing manifest for Vercel itself.
3. Add **`RENDER_API_ORIGIN`** to the **Production** environment. Paste the API origin from step 2, for example `https://your-api.onrender.com`. Use just the origin, without `/api`, a trailing slash, credentials or a query string.
4. Deploy and copy the stable domain under **Project → Settings → Domains**, such as `https://your-project.vercel.app`. A commit-specific deployment URL has a different origin.

| Vercel project setting | Value |
| --- | --- |
| Root directory | Repository root (`.`) |
| Framework preset | **Other** |
| Node.js version | **22.x** |
| Install command | `npm ci --include=dev` (from `vercel.json`) |
| Build command | `npm run build:vercel` (from `vercel.json`) |
| Output directory | Leave the override **off**. The build emits `.vercel/output`. |
| Production environment variable | `RENDER_API_ORIGIN` = actual Render HTTPS origin |
| Public access | Verify the production URL opens for a signed-out reviewer. |

Redeploy Vercel after changing its API origin, because the rewrite is generated at build time. For interactive branch previews, supply a Preview-scoped API origin pointing to a separate backend configured for the exact preview frontend origin. [Vercel Build Output API](https://vercel.com/docs/build-output-api) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

### 4. Connect the production domain and verify

Set `APP_ORIGIN` on the Render web service to the exact Vercel production HTTPS origin from step 3, without a trailing slash. Save and deploy the change. After attaching a custom domain, repeat this step for the domain merchants will actually use.

1. Open `/api/ready` **on Vercel**. A ready response there verifies the frontend rewrite can reach Render and the migrated database.
2. Open Vercel's home page in a fresh private window. Use the Hindi/Hinglish Ayush example: ₹500 initially owed, ₹200 paid by UPI and ₹100 bought on credit. Review, confirm, reload the same tab, and verify **₹400** in Ayush's khata.
3. Check `/api/capabilities` on Vercel. An `ai` value of `null` means key-free mode. An interpreter name indicates Groq is configured. Only a successful interpretation exercises the live provider.
4. Submit the stable public Vercel URL and public source repository. Check **Hackathon Docker demo** in GitHub Actions for the submitted commit. This is independent of the hosted deployment.

### Complete environment reference

**Vercel only needs `RENDER_API_ORIGIN`.** The following variables belong to Render or local development. A fresh Render Blueprint needs one typed value, `APP_ORIGIN`; the database connection and service settings are supplied automatically. Add your private Groq key only if desired.

| Render variable | Value / source | Set by |
| --- | --- | --- |
| `APP_ORIGIN` | Exact production Vercel HTTPS origin | You |
| `GROQ_API_KEY` | Private Groq key, or leave unset for the core demo | You, optional |
| `DATABASE_URL` | Internal connection string from `rupiya-ledger` | Blueprint database binding |
| `NODE_VERSION` / `NODE_ENV` | `22` / `production` | Blueprint |
| `RUPIYA_BIND` | `0.0.0.0` | Blueprint |
| `COOKIE_SECURE` / `TRUST_PROXY_HOPS` | `true` / `1` | Blueprint |
| `PORT` / `RENDER` | Render-assigned port / `true` | Render platform |

These app defaults are loaded from the tracked `.env.example`. Set a Render environment override only when you need a different value.

| Optional Render override | Default | Purpose |
| --- | --- | --- |
| `SESSION_DAYS` | `30` | Session lifetime in days |
| `RATE_WINDOW_MS` | `60000` | Rate-limit window in milliseconds |
| `API_RATE_LIMIT` | `180` | API requests per window per limiter key |
| `SESSION_RATE_LIMIT` | `20` | Session endpoint requests per window per limiter key |
| `JSON_BODY_LIMIT_BYTES` | `163840` | JSON request size limit |
| `SHUTDOWN_TIMEOUT_MS` | `5000` | Grace period for in-flight requests |
| `DB_CONNECT_TIMEOUT_MS` | `5000` | PostgreSQL connection timeout |
| `GROQ_MODEL` | `openai/gpt-oss-20b` | Model supporting strict structured outputs |
| `GROQ_ENDPOINT` | `https://api.groq.com/openai/v1/chat/completions` | Groq API endpoint |
| `GROQ_TIMEOUT_MS` | `20000` | Interpreter request timeout |
| `GROQ_MAX_COMPLETION_TOKENS` | `4096` | Model output token budget |

The remaining settings are for local or Compose operation. Leave these out of both hosting dashboards when using the Blueprint.

| Local variable | Default / behavior |
| --- | --- |
| `PORT` / `RUPIYA_BIND` | `3000` / `127.0.0.1` for local access |
| `CONTAINER_BIND` | `0.0.0.0` for the Compose app container |
| `LOCAL_DB_DIRECTORY` | `.local/ledger` for the local embedded demo |
| `RUPIYA_LOCAL_DB` | Empty; an explicit embedded directory is supported locally |
| `PGHOST` / `PGPORT` | `127.0.0.1` / `5432`; Compose uses its internal `db` hostname |
| `PGDATABASE` / `PGUSER` | `rupiya` / `rupiya` |
| `POSTGRES_PASSWORD` / `PGPASSWORD` | Local demo password from `.env.example`; optional `PGPASSWORD` overrides it |

### Common deployment failures

| Symptom | Check |
| --- | --- |
| Vercel build asks for `RENDER_API_ORIGIN` | Add it to the environment being built and redeploy. |
| Render is ready, but Vercel's `/api/ready` fails | Check the Render origin used by the Vercel build. Allow time for a cold start. |
| Readiness works but a session or save returns 403 | Open the stable frontend URL and compare the browser's origin with Render's `APP_ORIGIN`. Redeploy Render after correcting it. |
| Render reports missing `DATABASE_URL` or cannot connect | Check the Blueprint's internal database binding, database status, region, and free-plan expiry. |
| A deployment opens for you but asks judges to sign in | Check Vercel production deployment protection and use the stable production URL. |

## Hackathon submission

Submit the public repository and Vercel production URL. The hosted deployment supplements the required root-level Compose launch. The **Hackathon Docker demo** GitHub Actions job starts the app from a clean checkout without a private env file or AI credentials, checks the home screen, confirms Ayush's sample transaction, restarts the stack, and verifies the persisted balance. Check the job result for the exact submission commit before claiming clean-start verification. The original-code timing requirement needs the team's hackathon commit history.

## Start with Docker

You need Docker Engine or Docker Desktop with Compose v2.20.0 or newer.

```sh
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API key are needed.

Compose starts PostgreSQL, waits for it to be healthy, then starts the app, which applies the migrations in `database/migrations` before listening. The app serves both the interface and the API on the configured port; PostgreSQL is reachable only inside the Compose network. A shop is seeded the first time a browser opens the page.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Host port in Compose; listening port when running Node directly |
| `POSTGRES_PASSWORD` | `rupiya_local_demo` | Password for the local Compose database |
| `PGHOST` `PGPORT` `PGDATABASE` `PGUSER` `PGPASSWORD` | set by Compose | Standard PostgreSQL client settings when running outside Compose |
| `COOKIE_SECURE` | unset | Set to `true` behind your own HTTPS proxy |
| `RUPIYA_BIND` | `127.0.0.1` | Address the server listens on (`0.0.0.0` inside the container) |
| `RUPIYA_LOCAL_DB` | unset | Directory for an embedded database instead of PostgreSQL |
| `GROQ_API_KEY` | unset | Optional. Enables the AI interpreter for languages the built-in rules cannot read (see below) |

The checked-in `.env.example` supplies shared defaults. Set overrides in the ignored root `.env`; exported process variables take precedence. Set `GROQ_API_KEY` there to enable Groq, then restart Node or recreate the app container with `docker compose up -d`. The browser only receives the interpreter name. To change the address, set `PORT` once for the listener, published port and readiness probe.

The Groq adapter uses the chat completions API with strict JSON Schema. `GROQ_MODEL` must support strict structured outputs. The default is `openai/gpt-oss-20b`. The endpoint, request deadline, output token budget, database port, connection timeout and shutdown deadline are configurable in the same file. See [Groq's structured outputs reference](https://console.groq.com/docs/structured-outputs).

### Stop, resume and reset

- `docker compose down` stops everything and keeps the ledger volume. `docker compose up` resumes with the same data.
- **Settings → Delete my demo ledger** erases one shop and opens a fresh one.
- `docker compose down -v` erases every shop in this Compose project.

A shop belongs to the browser's session cookie, which lasts 30 days by default (SESSION_DAYS). Clearing cookies loses access to that shop, so export it first if you want the data.

## Demo walkthrough

1. **Voice assistant → Start listening**, and say the sentence below. Without a microphone, press **Use Ayush’s sample transaction** and then **Review details**.

   > Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka samaan udhaar le gaya.

   Rupiya shows and reads back a ₹200 UPI payment, a ₹100 credit sale and a new balance of ₹400. Nothing is in the ledger yet. **Confirm and save** stores it and then announces the saved balance.
2. **Correct before saving.** In a fresh demo, review the sentence, change 200 to 300 in the text, and review again. The first proposal is withdrawn, the new one shows ₹300, and only that is saved.
3. **Same name.** Say or type “Ramesh ne 300 cash diye.” Rupiya asks which Ramesh, showing Station Road and Temple Lane.
4. **Unclear amount.** “Ayush ne around 300 cash diye” gets the question “How many rupees did Ayush pay?” and keeps the rest. “Ayush ne 300 diye” gets “cash or UPI?”.
5. **Cancel.** **Cancel draft** on any proposal leaves the ledger untouched.
6. **Ask.** “Aaj kitna paisa aaya?”, “Kiska paisa baaki hai?”, “Ayush ka poora hisaab batao.”
7. **Customers** → pick a name for the khata: every entry oldest first with the balance after it.
8. **Transactions** filters by date, customer, type and method. **Correct a saved entry** adds a reversal with a reason; the original stays visible.
9. **Reconciliation → Download sample CSV**, then choose that file. One row is a suggested match, one is unmatched and two are possible duplicates. Nothing is linked until you press a link button.
10. **Reminders & reports** drafts text for a customer. It goes nowhere until you press the share button.
11. **Settings** has speech language and speed, larger text, read-back on or off, export and deletion.

**Manual entry** on the assistant screen records the same four kinds of entry by touch, with no speech at all.

## What the voice assistant understands

Hindi is written into the text box in Latin letters, as Hinglish: saying “आयुष ने आज 200 कैश दिए” shows **Ayush ne aaj 200 cash diye**. That text is what you review, correct and confirm.

**Settings → Language you speak** chooses what the browser listens for: Hindi (the default), English/Hinglish, Bengali, Marathi, Gujarati, Punjabi, Tamil, Telugu, Kannada, Malayalam or Urdu. Whether the browser transcribes a language well is up to the browser; Rupiya says so rather than promising it.

Two interpreters can read the transcript:

| | Built-in phrase rules | AI interpreter (optional) |
| --- | --- | --- |
| Needs | Nothing | `GROQ_API_KEY` on the server |
| Languages | Hindi, English/Hinglish, and regional ledger templates for the other nine listed languages | Any language the browser can transcribe |
| Where words go | Stay on this server | Sent to Groq. The request contains the transcript, which can include spoken names and amounts |
| When used | Always, first | Only for sentences the rules could not read |

Whichever reads the words, the result goes through the same checks: amounts are re-parsed as integer paise, names are matched against real customers with a question when unsure, missing fields are asked for, and nothing is saved without **Confirm and save**. The proposal says which interpreter read it. If the AI service fails or times out, the merchant is told so and can use manual entry; nothing is guessed. Select a language and use the sample in the assistant to try a local phrase. Regional transcripts retain their original script.

### The built-in rules

The phrase rules live in `backend/parsing/local-parser.ts`. They are not an AI model and the interface says so. Devanagari is first converted to Roman spellings (`backend/parsing/devanagari.ts`): known words from a dictionary, names letter by letter ("रमेश" → "ramesh"). They read Hindi and simple English, tolerates fillers, repeated words, missing punctuation, `₹`/`Rs`/`rupaye`, and the spellings Chrome's speech-to-text tends to produce (“dia”, “udhar”, “saman”, “baki”). Amounts may be digits or digits with *sau*, *hazar* or *lakh* (“3 sau”, “1.5 lakh”).

Listening continues through short pauses, with the words shown as you speak. It finishes after 2.5 seconds of quiet or when you press **I’m done**.

| Say | Result |
| --- | --- |
| Ramesh ne 300 cash diye · रमेश ने 300 कैश दिए · Ramesh paid 300 by UPI | Payment received |
| Ayush ne 100 ka samaan udhaar liya · Ayush ko 100 ka udhaar diya | Credit sale |
| Cash sale of 120 rupees · UPI expense of 90 rupees | Counter sale or expense, no customer |
| Ayush ka 500 baaki tha, … | Checks the stated balance against the khata first |
| Ramesh ne kal 300 cash diye | Dated yesterday (shown before saving) |
| Aaj kitna paisa aaya? · Kiska paisa baaki hai? · Ayush ka poora hisaab batao · Aaj ka UPI statement match karo | Answered from the ledger; nothing is recorded |

It asks rather than guesses:

- A missing, approximate (“around 300”), spelled-out (“teen sau”) or repeated amount is asked for.
- A missing payment method is asked for.
- A shared name, a name that only sounds similar (“Aayush”), or no name gets a list to choose from.
- Any sentence with a word outside its vocabulary is not interpreted at all, and the reply names the word, so you can correct it in the text box. That is what stops “Ramesh ne 300 cash **nahi** diye” from becoming a payment.

Two different numbers are shown and must not be confused: the percentage under the transcript is the browser's confidence that it heard the words correctly, and the note on the proposal says how those words were then read.

## How money is handled

- Amounts are INR integer paise from input to database. There is no floating-point arithmetic on money.
- The ledger is append-only. A credit sale adds to sales and to what the customer owes. A paid sale adds to sales and collections. A payment adds to collections and reduces what the customer owes, into an advance if it exceeds the dues. Expenses are separate. No profit figure is shown because the ledger holds no cost data.
- Balances and totals are derived from the transaction log by `backend/domain/ledger.ts` on every read. The browser and the parser never supply a balance.
- A correction is a new entry that reverses an earlier one, with a required reason. Nothing is edited or deleted.
- Daily totals use the Asia/Kolkata calendar day; all times are shown in IST.

**Saving exactly once.** Reviewing creates a proposal with a server-issued id. Confirming requires that id and the literal word `save`. Inside one database transaction the server locks the merchant, checks the customer's balance is still the one the merchant approved, writes the entries, and reads them back before answering. A repeated or concurrent confirmation of the same proposal returns the entries written the first time. If the connection drops, the screen says “Pending sync” and pressing **Confirm and save** again is safe.

## Security and privacy

- The merchant is identified only by an HTTP-only, SameSite=Strict session cookie whose hash is stored server-side. Every query is scoped to that merchant, and composite foreign keys make cross-merchant references impossible at the database level. Another shop's ids answer 404.
- State-changing requests must carry a custom header and a matching Origin, which blocks cross-site form posts. There is no CORS allowance.
- Request bodies, query strings, path ids and uploaded CSVs are validated with Zod schemas shared with the client (`shared/contracts.ts`). SQL is parameterised throughout.
- Helmet sets security headers including a Content-Security-Policy that allows only the built scripts. API routes are rate-limited.
- Transcripts and files are treated as data. The parser has no notion of instructions, and only the confirm endpoint can write to the ledger.
- Audio never reaches the server. The submitted transcript is stored with its proposal and is part of the export. The server logs no transcripts or amounts.
- **Settings** exports all of a shop's data as JSON or deletes it.

## Known limitations

- The public Docker workflow passed its key-free clean start, confirmation and volume-persistence checks on commit `6de15eb`. Verify the same job on the final submission commit. [Passing GitHub Actions run](https://github.com/anish-9387/Rupiya/actions/runs/46397172907)
- Speech recognition and read-back come from the browser. Chrome and Edge support listening; Firefox does not, and the assistant falls back to typing. Recognition quality for any language or accent is the browser's and is not promised. The browser may send audio to its own speech service.
- All 11 listed languages have key-free payment coverage. Regional templates cover cash and UPI receipts, credit purchases, cash sales and expenses, and today?s collections. They accept native digits and a limited vocabulary of number words. Free-form phrasing can use the optional Groq interpreter.
- Selecting a listening language also selects its read-back language. Proposals, saved balances and common clarification prompts use the selected language when a matching device voice exists. Other free-form server messages use English. Missing recognition or playback is reported in the assistant.
- Noise suppression and silence detection are whatever the browser's recogniser does. Rupiya adds none of its own.
- Amounts fully in words (“teen sau”) are asked for again as digits.
- Customers come from the seed data; there is no screen to add one.
- Voice entries can be dated today or yesterday only. Manual entries are dated now.
- Statement import is CSV only. Reading screenshots or photos is not implemented.
- One merchant per browser, no staff accounts, no passwords, no multi-device access.
- A reconciliation link is the merchant's own note. Rupiya does not verify settlement, connect to UPI apps or move money.

## Development

Node.js 22.13 or newer.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run dev      # builds, then serves http://localhost:3000 with an embedded database in .local/ledger
```

`npm run dev` uses PGlite, PostgreSQL compiled to run in-process, so no database server is needed. `npm start` after a build uses a real PostgreSQL through the `PG*` variables, or PGlite if `RUPIYA_LOCAL_DB` names a directory.

### Layout

| Path | Responsibility |
| --- | --- |
| `shared/` | Request schemas and response types used by both sides; money parsing and formatting; IST dates |
| `backend/app.ts` | Composition only: middleware order and route groups |
| `backend/http/` | Routes (validate, call one service, return), session cookie, security middleware, error mapping |
| `backend/services/` | Use cases: propose and confirm, corrections, reconciliation, reports, demo account |
| `backend/domain/` | Pure rules: balances and totals, customer name matching, statement matching |
| `backend/config.ts` | Loads and validates runtime settings with environment overrides |
| `backend/parsing/` | The interpreter interface, the local phrase parser, Groq adapter, model output validation and CSV reader |
| `backend/db/` | Transaction boundary, migrations runner and all SQL |
| `database/` | Migrations and the deterministic demo seed |
| `frontend/app/screens/` | One file per screen; the assistant has its own folder |
| `frontend/app/lib/` | API client, speech adapter, settings, navigation types |
| `tests/` | Unit tests for the rules and HTTP integration tests |

A request flows one way: route → service → domain and db. The parser returns an *intent* with unknown fields left empty and never sees the ledger; `backend/services/understanding.ts` matches the customer, asks for what is missing and validates. A language model could later implement the same `Interpreter` interface and would be subject to the same checks.

### HTTP API

All paths are under `/api`. Send JSON, and `X-Rupiya-Request: 1` on anything that is not a GET. Call `POST /session` first and keep its cookie.

| Method and path | Result |
| --- | --- |
| `GET /health`, `GET /ready` | Liveness; readiness (database reachable and migrated) |
| `POST /session` | Starts or resumes this browser's demo shop |
| `GET /book` | Today's totals, customers with balances, all entries newest first |
| `GET /customers` | Customers with balances |
| `GET /customers/:id` | One customer's khata, oldest first, with the balance after each entry |
| `GET /transactions` | Entries filtered by `date`, `customer`, `kind`, `method` |
| `GET /capabilities` | `{"ai": null}`, or the AI interpreter's name when one is configured |
| `POST /proposals` | Body: `transcript`, and optionally `language` (a listed recognition locale), `selected` (customer id), `answers` (replies to questions) or `manual` (form fields). Returns a proposal, one question, or an answer. Writes nothing to the ledger |
| `POST /proposals/:id/confirm` | Body `{"confirm":"save"}`. Returns the stored entry ids and the refreshed book |
| `POST /transactions/:id/reverse` | Body `{"confirm":"reverse","reason":"…"}` |
| `GET /reconciliation` | Statement rows with status, confidence, reason and candidate payments |
| `POST /reconciliation/import` | Body `filename`, `csv`. Headers `date,amount,reference,customer`; up to 100 KB and 500 rows |
| `POST /reconciliation/:id` | Body `{"action":"link","payment":"…"}` or `{"action":"reject"}` |
| `POST /reports` | Body `customer`, `kind` (`reminder` or `statement`). Returns draft text |
| `GET /export` | Everything stored for this shop, including proposals, decisions and audit events |
| `DELETE /data` | Body `{"confirm":"delete my demo"}` |

## Multilingual verification

Run `npm test` for recording, read-back, clarification and confirmed-payment checks driven by simulated browser speech events. The suite covers every language in the selector. To repeat the live Groq text checks, run `node --import tsx scripts/check-groq-languages.ts` with your server key configured. This submits fictional transactions and uses Groq quota. Pass locale codes to check a subset. On 30 November 2026, all 198 automated tests passed. Headless Edge also completed a confirmed INR 200 payment in each of the 11 languages using simulated recognition and synthesis. The live Groq interpreter passed a fictional free-form payment in every listed language. Physical microphone accuracy and audible playback depend on the device, browser and installed voices.

## Verification

The latest local deployment checks passed on 30 November 2026: 200 tests, lint, TypeScript, and the Vercel production packaging command. The generated site contained its HTML entry point and the expected test upstream route. Live Vercel and Render URLs still require verification after account deployment.

Deployment checks run on Windows on 29 November 2026:

- `npm run lint`, `npm run typecheck` and `npm run build` pass.
- `npm test`: 175 tests pass, including Groq request construction, response validation, provider failure recovery and runtime configuration. Unit tests cover paise arithmetic, partial and advance payments, reversals, daily totals, IST day boundaries, the parser (accepted phrasings, fields left open, and sentences it must refuse), name matching, clarification answers, CSV validation and statement matching. HTTP tests run the real app and migrations against in-process PostgreSQL and cover confirmation, the correction-before-saving flow, retried and concurrent confirmations, wrong confirmation words, clarifying questions end to end, backdated entries, manual entry validation, reversals, cross-merchant access, reconciliation, export and deletion.
- The Vercel build completed with a test upstream origin. Its static assets, script hashes and API destination were checked. The Render Blueprint passed validation against Render?s published schema. An HTTP integration test exercised the approved frontend origin, rejected a foreign origin and reopened an isolated ledger with the secure session cookie.

Earlier prototype verification:

- The built app was driven in headless Chrome through the plan's scenarios with 43 checks: the ₹400 and ₹300 results, the two Rameshes, an unclear amount, cancelling, a confirmation whose response was dropped and then retried (one entry), CSV classification, no speech recognition, a denied microphone, and silence. Speech input was simulated by a stand-in for the browser recogniser.
- The server was stopped and restarted on the same embedded database directory; saved entries and the session were intact.

Not verified:

- A fresh Docker run for unpushed changes on this development machine. GitHub Actions tests each pushed revision.
- A real microphone and audible read-back on a physical device.
