# BidSure — Working Capital & Bank Guarantee Decision Engine

BidSure helps Indian EPC and infrastructure contractors decide whether they can safely bid on or accept a new tender Letter of Acceptance (LOA) without running out of cash or breaching Cash Credit / Overdraft (CC/OD) and Bank Guarantee (BG) limits.

**Core Design Principle:**
- **Zero AI Math:** All 13-week cash-flow projections, BG headroom checks, 60-day payment delay stress tests, reverse max-safe-contract-value searches, and contract Fix-It simulations run in a deterministic pure-Python engine (`backend/app/engine/financial_engine.py`).
- **Human-Verified Extraction:** Tender/LOA PDFs are parsed with PyMuPDF and `google-genai` (`gemini-2.5-flash`, with regex/cached fallback), verified verbatim against page text via `rapidfuzz`, and gated behind mandatory human checkbox verification before simulation runs.

> **Disclaimer:** Decision support only. Not a credit score, lender approval or guaranteed bid recommendation.

---

## Architecture Overview

```text
BidSure/
├── .env.example                          # Backend environment configuration template
├── sample/                               # Optional sample CSVs & LOA PDFs (not imported by app)
│   ├── generate_sample.py                # Re-generates sample CSVs & sample LOA PDFs
│   ├── projects.csv
│   ├── ra_bills.csv
│   ├── bank_facilities.csv
│   ├── bank_guarantees.csv
│   ├── LOA_New_Project_20Cr.pdf          # Primary ₹20 Cr NH-52 LOA PDF (baseline REASSESS -> PROCEED)
│   ├── sharma_constructions_loa_20cr.pdf # Legacy ₹20 Cr NH-21 LOA PDF
│   └── TEST_Scanned_LOA_no_text.pdf      # Image-only scanned PDF test fixture (0 extractable text)
├── backend/                              # FastAPI + SQLAlchemy + ReportLab API
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                       # FastAPI app, CORS, /uploads static mount
│   │   ├── config.py                     # Engine & alert thresholds, default assumptions
│   │   ├── schemas.py                    # Pydantic v2 contracts
│   │   ├── db.py                         # SQLite default (./bidsure.db) + Postgres fallback, Users/Sessions/Contractors
│   │   ├── engine/financial_engine.py    # Deterministic 13-week & BG decision engine (PROCEED/REASSESS/DEFER/RENEGOTIATE/INCOMPLETE)
│   │   ├── routers/
│   │   │   ├── auth.py                   # /auth/signup, /auth/login, /auth/logout, /auth/me, /onboarding
│   │   │   ├── portfolio.py              # /health, /settings, /data/reset, /dashboard, /alerts (+dismiss/restore), CRUD, /import/csv
│   │   │   └── tenders.py                # /tender/*, /simulate*, /decisions*, /decision/*, /report/*/pdf
│   │   ├── services/
│   │   │   ├── auth.py                   # PBKDF2-HMAC-SHA256 password hashing & DB session validation
│   │   │   ├── extractor.py              # PyMuPDF + Gemini 2.5 Flash + rapidfuzz quote verifier
│   │   │   ├── importer.py               # CSV / XLSX parser & rapidfuzz column mapper
│   │   │   ├── alerts.py                 # BG <30d, RA unpaid >=60d, CC/OD >85%, overdue retention
│   │   │   ├── portfolio_repo.py         # Multi-tenant contractor-scoped repository layer
│   │   │   └── pdf_report.py             # Branded ReportLab Decision Report PDF
│   │   └── seed/sample_data.py           # Bundled sample LOA SHA-256 hash cache & test fixtures
│   └── tests/
│       ├── test_engine.py                # Deterministic financial engine unit tests
│       └── test_api.py                   # FastAPI auth, onboarding, extraction, decisions, alerts & gating tests
└── frontend/                             # React 18 + Vite + TypeScript + Tailwind CSS
    ├── vite.config.ts                    # Proxies /api -> http://127.0.0.1:8000 & /uploads
    └── src/
        ├── index.css                     # Light-first (#F8F9FB/#FFFFFF/#3157D5) & Dark CSS variable tokens
        ├── api/client.ts                 # Typed API client with Bearer session auth
        ├── lib/auth.tsx                  # AuthProvider, useAuth, ProtectedRoute
        ├── lib/theme.ts                  # Light / Dark / System + Accent persistence
        ├── lib/verification.ts           # Strict 5-key-field Analyze gating & status transitions
        ├── lib/decisionCopy.ts           # Plain-language verdicts, rule explanations & fix ranking
        ├── test/analyzeGating.test.tsx   # Vitest Analyze-gating test suite
        ├── pages/
        │   ├── LoginPage.tsx / SignupPage.tsx / ForgotPasswordPage.tsx
        │   ├── OnboardingPage.tsx        # 4-step guided setup for new contractors (CSV, PDF, manual)
        │   ├── DashboardPage.tsx         # Overview: one position strip, alerts, recent decisions, projects
        │   ├── ProjectsDataPage.tsx      # Projects, Receivables, Payables, Bank Facilities, BG Register
        │   ├── NewProjectPage.tsx        # Guided tender PDF upload + split Human Verification Gate
        │   ├── ResultsPage.tsx           # Verdict, 13-week cash graph, one recommended fix + plain "how we decided"
        │   ├── SavedDecisionsPage.tsx    # Searchable decision snapshots & CA notes
        │   ├── AlertsPage.tsx            # Dismiss/restore compliance & liquidity alerts
        │   └── SettingsPage.tsx          # Company profile, Light/Dark theme, Account, Data Reset
        └── components/                   # Reusable CSS-variable components + InteractiveDotBackdrop
```

### Decision Engine Rules (`backend/app/engine/financial_engine.py`)

1. **BG Headroom Check:** `bg_headroom = bg_limit - bg_used - new_pbg_amount`. Negative headroom triggers `RENEGOTIATE` (if lowering PBG to 5% or tweaking terms resolves it) or `DEFER`.
2. **13-Week Weekly Cash Projection:** Simulated twice (baseline portfolio vs. portfolio + new tender), accounting for opening cash, RA bill receipts (with `client_payment_lag_days + delay_days` and retention deductions), overdue unpaid RA receivables (`overdue_collection_days = 21` days default from `as_of_date`, plus `delay_days`, shown separately as `overdue_receipts`), retention releases falling inside the 13-week window, mobilisation advance, weekly project costs (`monthly_cost_pct / 4.33 * (1 + cost_overrun_pct)`), EMD, BG FD margin (weighted average from uploaded BG register when available, otherwise `20%` default estimate), and BG commission.
3. **CC/OD Headroom & Stress Checks:**
   - Peak funding gap `> cc_od_headroom` → **`DEFER`**
   - Remaining CC/OD buffer `< 20%` of `cc_od_headroom` OR 60-day payment delay stress test breaches CC/OD headroom / minimum cash buffer → **`REASSESS`**
   - All checks pass → **`PROCEED`**
4. **How to Close the Gap, Reverse & Fix-It Modes:** When outcome is not `PROCEED`, `POST /simulate/close-gap` (and `SimulationResult.close_gap`) re-runs the engine across 5 levers — minimum mobilisation advance % (0–20%), maximum payment terms (0–120d), additional CC/OD limit, additional BG limit, and a combined advance + payment-term option — reporting `"sufficient on its own"` vs `"not enough on its own"`, `"Risks that remain"`, and one-click `"Apply and re-run"`. Reverse binary search computes the maximum safe contract value that passes `PROCEED`, and Fix-It tests quick renegotiation levers (`Try 5% PBG instead of 10%`, `Try 30-day payment terms`, `Try 10% mobilisation advance`).

### Assumption Defaults
- `client_payment_lag_days`: `15` days (`estimate`)
- `overdue_collection_days`: `21` days (`estimate`, from `as_of_date` + scenario `delay_days`)
- `retention_release_months`: `12` months (`fact`)
- `monthly_cost_pct`: `5.0%` (`estimate`)
- `bg_margin_pct`: `20.0%` default (`estimate`), automatically overridden by weighted-average `margin_pct` (`from uploaded BG register`) when BGs are present
- `bg_commission_pct`: `1.5%` (`fact`)
- `min_cash_buffer_pct`: `5.0%` (`estimate`)

---

## Environment Variables

Copy `.env.example` to `.env` (optional for local demo — BidSure works out-of-the-box with local SQLite and deterministic fallback extraction when keys are unset):

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | *(empty)* | Google Gemini API key for LLM-assisted LOA clause extraction (falls back cleanly to cached/regex extraction if empty). |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model ID used by `extractor.py`. |
| `DATABASE_URL` | *(empty)* | Optional PostgreSQL / Supabase connection string. When empty, defaults to local SQLite (`./bidsure.db`). |
| `SUPABASE_URL` | *(empty)* | Optional Supabase project URL for cloud PDF storage. |
| `SUPABASE_KEY` | *(empty)* | Optional Supabase service/anon key. |
| `UPLOAD_DIR` | `./uploads` | Local directory for uploaded PDFs and temporary CSV/XLSX imports. |

Frontend optional env var (`frontend/.env`):
- `VITE_USE_MOCK=false` (default): Connects to the FastAPI backend via Vite's `/api` proxy. Set to `true` only for static offline UI demos without a backend.

---

## Setup & Run Locally

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Verify backend health at `http://127.0.0.1:8000/health`.

### 2. Frontend (React + Vite)

Open a second terminal in the workspace root:

```bash
cd frontend
npm install
npm run dev -- --port 5173
```

Open `http://localhost:5173` in your browser. Vite automatically proxies `/api/*` and `/uploads/*` to `http://127.0.0.1:8000`.

---

## Running Tests & Build Checks

**Backend unit & API integration tests (from workspace root):**

```bash
python -m pytest backend/tests/ -v
```

**Frontend TypeScript, production bundle & Analyze-gating tests (from `frontend/`):**

```bash
npx tsc --noEmit
npm run build
npm test
```

---

## 2-Minute Walkthrough

1. **Baseline Portfolio (0:00 – 0:25):**
   - Open `http://localhost:5173/`. On a fresh database, use the **Get Started** checklist to add or CSV-import **Bank facilities**, **BG register**, **Projects**, and **RA bills** (default company name `"My Company"`, editable in **Settings**).
   - Highlight the **Data as of** badge, **Data Readiness** card (5 portfolio categories with Provided/Missing status and last-updated dates), liquidity KPIs, **Locked Cash** breakdown tooltip, and **Profit & Cost Trend**.
2. **Upload & Human Verification Gate (0:25 – 0:55):**
   - Click **Evaluate a new project** and upload `sample/LOA_New_Project_20Cr.pdf` (₹20 Cr NH-52 Six-Lane Elevated Corridor LOA).
   - Point out that verified clauses show verbatim page quotes (`Quote match: 100%`, clause labels, highlighted Page Text / PDF Preview) and **Analyze** enforces strict 5-key-field gating: editing any key field immediately locks **Analyze** with a clickable missing-items checklist until re-verified.
   - Click **Analyze**.
3. **Decision, Graph & Recommended Fix (0:55 – 1:35):**
   - The report is deliberately short: a **verdict** in one sentence ("Possible, but your bank buffer gets too thin"), the **13-week cash graph** (with the amber 20% safety line and red CC/OD limit), and **one recommended fix** with a three-line justification (Problem · Why it works · Late payment).
   - Click **Apply and show on graph** — the line lifts above the safety line and the verdict flips **REASSESS → PROCEED**. Use the **What if the client pays late?** toggle (On time / +30 / +60 / +90 days) to stress the plan.
   - **How we decided** lists the four checks in plain words. Before/after numbers, cost overrun, assumptions and the week-by-week table sit in the collapsed **Full analysis** section.
4. **CA Sign-Off, PDF Export & Guardrail Alerts (1:35 – 2:00):**
   - Tick **Verified by CA** and click **Export PDF** — the scenario on screen is saved first, so the PDF matches what you see.
   - Open **Alerts** to show proactive warnings: SBI BG expiring in **18d**, RA-05 unpaid for **68 days**, SBI CC/OD at **87.1%**, and **₹38 L** overdue retention.
