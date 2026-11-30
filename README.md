# Rupiya

**Your earnings, in your own words.**

![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

Rupiya is a voice-first financial companion for India's neighbourhood merchants. Say what happened in your own language, review what Rupiya understood, confirm it, and get back to running your shop.

No complicated accounting terminology. No unnecessary forms. Just your business, your language, and your khata.

## Why we built Rupiya

Growing up in our respective hometowns, we saw our families and local shopkeepers rely on *udhaar* — the familiar practice of buying goods on credit and settling the account later.

While this system is built on trust, keeping track of purchases, partial payments and outstanding balances isn't always easy.

Through preliminary surveys and conversations with shopkeepers in our hometowns and surrounding localities, more than **85% of participating merchants acknowledged the problem**, according to our team's findings. Merchants also told us that although existing digital bookkeeping applications are available, they can be difficult to use and do not always adapt to their everyday working habits.

We wanted to build something that adapts to merchants, rather than expecting merchants to adapt to technology.

> A shopkeeper shouldn't have to choose between protecting their earnings and preserving customer trust.

## What Rupiya can do

- **Voice-led bookkeeping** — Record credit sales, repayments, counter sales and expenses using everyday language.
- **11 language settings** — Hindi, English/Hinglish, Bengali, Marathi, Gujarati, Punjabi, Tamil, Telugu, Kannada, Malayalam and Urdu.
- **Customer khata** — View outstanding balances, advances and transaction histories.
- **Intelligent clarification** — Resolve unclear amounts, missing payment methods and customers with the same name.
- **UPI reconciliation** — Import CSV statements and review suggested matches, unmatched payments and possible duplicates.
- **Daily business summaries** — Understand collections, sales, expenses and outstanding dues.
- **Customer reminders** — Generate payment reminders and customer statements.
- **Accessible interface** — Spoken read-back, manual entry, adjustable speech speed and larger text.
- **Data ownership** — Export or delete your demo ledger.

## Getting started

You can run Rupiya locally with or without Docker. No paid API or AI subscription is required for the core experience.

### Option 1: Docker (recommended)

**Prerequisites:**

- Git
- Docker Desktop or Docker Engine
- Docker Compose v2.20 or newer

Clone the repository and start the application:

```bash
git clone https://github.com/anish-9387/Rupiya.git
cd Rupiya
docker compose up --build
```

Open **[http://localhost:3000](http://localhost:3000)**.

That's it! Docker automatically starts PostgreSQL, runs database migrations and launches the application.

No `.env` file, API key or separate database configuration is required.

### Option 2: Run without Docker

**Prerequisites:**

- Git
- Node.js 22.13 or newer
- npm

```bash
git clone https://github.com/anish-9387/Rupiya.git
cd Rupiya
npm ci
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)**.

Local development uses PGlite, an embedded PostgreSQL database stored in `.local/ledger`. You do not need to install or configure a separate database server.

### Optional: Enable AI interpretation

Rupiya works with its built-in phrase parser by default. For broader natural-language understanding, you can enable the optional Groq interpreter.

1. Get an API key from the [Groq Console](https://console.groq.com/keys).
2. Create a `.env` file in the repository root.
3. Add the following variables:

```env
GROQ_API_KEY=your_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
```

You can refer to `.env.example` for additional configuration options.

Restart the development server or recreate the Docker application container:

```bash
docker compose up -d
```

The API key remains on the server and is never exposed to the frontend.

Never commit your `.env` file.

## Try Rupiya

Every new browser session starts with its own fictional shop and sample customer records, so you can explore the application without entering personal financial information.

Open the voice assistant and say:

> Ayush ka 500 rupaye baaki tha, aaj 200 UPI se diya aur 100 ka samaan udhaar le gaya.

Rupiya interprets the statement and prepares a transaction proposal:

| Description | Amount |
| :--- | ---: |
| Previous outstanding balance | ₹500 |
| UPI repayment | − ₹200 |
| New credit purchase | + ₹100 |
| **Updated outstanding balance** | **₹400** |

Rupiya reads the result back to you. Review it and select **Confirm and save**.

Nothing is committed to the ledger until you confirm.

Don't have a microphone? Select **Use Ayush’s sample transaction** and then **Review details**, or simply type your transaction.

### More things to try

| Say or do | Rupiya's response |
| :--- | :--- |
| Ramesh ne 300 cash diye | Asks which Ramesh you mean |
| Ayush ne around 300 cash diye | Asks for the exact amount |
| Ayush ne 300 diye | Asks whether the payment was cash or UPI |
| Aaj kitna paisa aaya? | Shows today's collections |
| Kiska paisa baaki hai? | Shows outstanding customer dues |
| Ayush ka poora hisaab batao | Retrieves Ayush's transaction history |
| Cancel a draft | Leaves the ledger unchanged |
| Import the sample CSV | Identifies suggested matches and possible discrepancies |

## How it works

Rupiya is designed around a simple principle: understanding a financial transaction and executing it are two different responsibilities.

```mermaid
flowchart TD
    A["Speak or type a transaction"] --> B["Built-in phrase parser"]
    B --> C{"Understood?"}
    C -->|Yes| E["Validate transaction intent"]
    C -->|No| D["Optional AI interpreter"]
    D -->|Valid intent| E
    D -->|Unavailable or invalid| M["Retry or manual entry"]
    M --> E
    E --> F{"Anything unclear?"}
    F -->|Yes| G["Ask a clarification"]
    G --> E
    F -->|No| H["Calculate and read back proposal"]
    H --> I{"Merchant confirms?"}
    I -->|Yes| J["Save to ledger"]
    I -->|Cancel| K["Discard draft"]
    J --> L["Show updated balance"]

    classDef verified fill:#d1fae5,stroke:#059669,color:#064e3b;
    classDef review fill:#fef3c7,stroke:#d97706,color:#78350f;
    class J,L verified;
    class F,H,I review;
```

### What makes Rupiya different?

Rupiya is not simply a speech-to-text interface attached to a digital ledger.

Its core design combines conversational accessibility with deterministic financial execution.

- **Local rules first:** Common transactions can be understood without an external AI model.
- **AI as an interpreter, not an accountant:** The model proposes transaction details but never calculates authoritative balances or writes directly to the database.
- **Confirmation-first workflow:** Uncertain financial information is clarified and reviewed before saving.
- **Deterministic calculations:** All monetary amounts are represented as integer paise, avoiding floating-point rounding errors.
- **Duplicate prevention:** Retrying a confirmed proposal does not create duplicate transactions.
- **Transparent corrections:** Corrections append reversal entries instead of silently changing transaction history.
- **Merchant-centric accessibility:** The experience is designed around familiar language and everyday shopkeeping practices.

Our goal is to make digital bookkeeping not only available, but genuinely usable and trustworthy.

## System architecture

```mermaid
flowchart LR
    U["Merchant"] <--> F["Next.js frontend"]
    F <-->|"Same-origin API"| A["Node.js / TypeScript API"]
    A --> S["Services and validation"]
    S --> P["Local phrase parser"]
    P -. "Optional fallback" .-> G["Groq AI"]
    S --> L["Deterministic ledger engine"]
    L <--> D[("PostgreSQL / PGlite")]

    classDef frontend fill:#dbeafe,stroke:#2563eb,color:#1e3a8a;
    classDef backend fill:#ede9fe,stroke:#7c3aed,color:#4c1d95;
    classDef storage fill:#d1fae5,stroke:#059669,color:#064e3b;
    class F frontend;
    class A,S,P,G backend;
    class L,D storage;
```

The browser handles speech recognition and synthesis. The backend validates transaction intents, resolves customer identities, calculates balances and manages persistence.

Financial logic remains independent of the language interpreter.

### Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js, TypeScript |
| Backend | Node.js 22, TypeScript |
| Database | PostgreSQL, PGlite |
| Validation | Zod |
| Speech recognition | Web Speech API |
| Speech synthesis | SpeechSynthesis API |
| Optional AI | Groq — GPT-OSS 20B |
| Containerization | Docker, Docker Compose |
| Deployment | Vercel, Render |
| Continuous integration | GitHub Actions |

## Project structure

```text
Rupiya/
├── frontend/       # User interface and speech integration
├── backend/
│   ├── http/       # API routes and middleware
│   ├── services/   # Application workflows
│   ├── domain/     # Financial rules and ledger calculations
│   ├── parsing/    # Local parser and optional AI interpreter
│   └── db/         # Database access and transactions
├── shared/         # Shared types, schemas and money utilities
├── database/       # Migrations and fictional seed data
├── tests/          # Unit and integration tests
├── scripts/        # Build and verification utilities
├── .env.example    # Environment configuration reference
├── render.yaml     # Render deployment configuration
└── vercel.json     # Vercel deployment configuration
```

## Deploy your own demo

Rupiya supports a hosted deployment using Vercel for the frontend and Render for the backend and PostgreSQL database.

```mermaid
flowchart LR
    A["Merchant's browser"] --> B["Vercel frontend"]
    B -->|"/api/*"| C["Render backend"]
    C --> D[("PostgreSQL")]
    C -. "Optional" .-> E["Groq API"]
```

Use the same repository, branch and Git commit for both hosting projects.

### 1. Deploy the backend on Render

- Open [Render](https://render.com/).
- Create a new Blueprint using the repository's `render.yaml`.
- Configure `APP_ORIGIN` with your Vercel production URL. If you haven't deployed the frontend yet, temporarily use `https://setup.invalid`.
- Optionally configure `GROQ_API_KEY`.
- Deploy and copy the backend's public HTTPS origin.

Check the backend's `/api/ready` endpoint.

Expected response:

```json
{"ready": true}
```

### 2. Deploy the frontend on Vercel

- Import the repository into [Vercel](https://vercel.com/).
- Select **Other** as the framework preset.
- Use Node.js **22.x**.
- Keep the repository root as the root directory.
- Leave the output-directory override disabled.
- Configure `RENDER_API_ORIGIN` using your Render backend's HTTPS origin.

The checked-in Vercel configuration handles the installation, build and routing.

### 3. Connect both services

Update Render's `APP_ORIGIN` with the exact production Vercel HTTPS origin, without a trailing slash, and redeploy the backend.

Visit `/api/ready` on your Vercel domain to verify the connection.

### Environment variables

| Variable | Environment | Description |
| :--- | :--- | :--- |
| `APP_ORIGIN` | Render | Approved frontend origin |
| `DATABASE_URL` | Render | PostgreSQL connection, supplied by Blueprint |
| `RENDER_API_ORIGIN` | Vercel | Render backend origin |
| `GROQ_API_KEY` | Backend / Local | Optional AI interpreter key |
| `GROQ_MODEL` | Backend / Local | Optional model override |
| `PORT` | Local | Application port, defaults to 3000 |

The Render API root may return a 404. Use `/api/ready` to check its status instead.

Free hosting plans may introduce cold starts and database expiration. See [Render's free-instance limits](https://render.com/docs/free).

## Development and testing

Run the following commands to check your local installation:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

The project records **200 passing automated tests** and successful lint, TypeScript and Vercel packaging checks as of 30 November 2026.

Test coverage includes:

- Financial arithmetic and balance calculations
- Partial payments and advance payments
- Ambiguous transaction clarification
- Duplicate and concurrent confirmations
- Transaction reversals
- Merchant data isolation
- CSV reconciliation
- Simulated multilingual speech interactions
- Data export and deletion

An earlier [Docker CI workflow](https://github.com/anish-9387/Rupiya/actions/runs/46397172907) also verified clean startup, transaction confirmation and database persistence.

Check the workflow results for your exact checkout before deployment.

### Stopping and resetting

```bash
# Stop the application while preserving data
docker compose down

# Restart with existing data
docker compose up

# Completely reset the demo database
docker compose down -v
```

The last command permanently deletes the project's local Docker ledger data.

You can also reset an individual fictional shop through **Settings → Delete my demo ledger**.

## Security and privacy

Financial records deserve careful handling, even in a prototype.

- Merchant sessions are isolated using HTTP-only session cookies.
- Requests and uploaded CSV files are validated.
- Database queries are parameterized and merchant-scoped.
- Financial calculations happen on the server.
- AI interpreters cannot directly modify the ledger.
- Transcripts and financial amounts are excluded from application logs.
- Audio is not sent to Rupiya's server, although the browser may use its own speech service.
- When optional AI interpretation is enabled, submitted transcripts may be processed by Groq.
- Merchants can export or delete their demo data.

## Current limitations

Rupiya is a functional prototype, and we're transparent about what still needs work.

- All customer records are fictional seed data.
- Production authentication, customer creation, account recovery and multi-device access are not implemented yet.
- Speech accuracy depends on the browser, device, language and accent.
- Chrome or Edge is recommended for voice interaction.
- Physical microphone and audible read-back testing still need broader validation.
- Statement imports currently support CSV files only.
- Fully offline speech recognition and ledger synchronization are not implemented.
- Rupiya does not connect to banks or UPI providers, independently verify payment settlement or transfer money.

Please use fictional data when exploring the prototype.

## What's next?

We're working towards making Rupiya more practical, accessible and useful for everyday merchants.

- [ ] Real-world merchant usability testing
- [ ] Secure merchant accounts and customer onboarding
- [ ] Improved regional dialect and mixed-language understanding
- [ ] Offline transaction drafts and safe synchronization
- [ ] Notebook and payment screenshot extraction with merchant review
- [ ] Interactive customer settlement statements
- [ ] Outstanding-dues and collection insights
- [ ] Expanded financial reporting

Our long-term vision is to help small merchants manage their businesses independently, without language or technical barriers.

## Meet the team

Built by:

- **Aashi Soni**
- **Ayush Kesarwani**
- **Anish Mall**

**Track:** Livelihoods and Small Business

Rupiya began with our own experiences and conversations with neighbourhood merchants. We hope to turn those experiences into technology that genuinely makes everyday business easier.

## Feedback

Have a suggestion, found a bug, or want to share how bookkeeping works in your neighbourhood?

We'd love to hear from you.

Feel free to open an [issue](https://github.com/anish-9387/Rupiya/issues) on GitHub.

---

<div align="center">

### Rupiya

**Your earnings, in your own words.**

Technology that adapts to the merchant, not the other way around.

Made with care, for Bharat.

</div>
