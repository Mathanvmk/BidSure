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
├── sample/                               # Tuned "Sharma Constructions" demo dataset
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
│   │   ├── db.py                         # SQLite default (./bidsure.db) + Supabase Postgres/Storage fallback
│   │   ├── engine/financial_engine.py    # Deterministic 13-week & BG decision engine
│   │   ├── routers/
│   │   │   ├── portfolio.py              # /health, /sample-data/load, /dashboard, /alerts, CRUD, /import/csv
│   │   │   └── tenders.py                # /tender/*, /simulate*, /decision/*, /report/*/pdf
│   │   ├── services/
│   │   │   ├── extractor.py              # PyMuPDF + Gemini 2.5 Flash + rapidfuzz quote verifier
│   │   │   ├── importer.py               # CSV / XLSX parser & rapidfuzz column mapper
│   │   │   ├── alerts.py                 # BG <30d, RA unpaid >=60d, CC/OD >85%, overdue retention
│   │   │   ├── portfolio_repo.py         # Repository layer
│   │   │   └── pdf_report.py             # Branded ReportLab Decision Report PDF
│   │   └── seed/sample_data.py           # Sharma Constructions seed bundle
│   └── tests/
│       ├── test_engine.py                # 10 deterministic engine unit tests
│       └── test_api.py                   # 10 FastAPI extraction, gating & integration tests
└── frontend/                             # React 18 + Vite + TypeScript + Tailwind CSS
    ├── vite.config.ts                    # Proxies /api -> http://127.0.0.1:8000 & /uploads
    └── src/
        ├── api/client.ts                 # Typed API client (supports VITE_USE_MOCK=true fallback)
        ├── lib/verification.ts           # Strict 5-key-field Analyze gating & status transitions
        ├── test/analyzeGating.test.tsx   # Vitest Analyze-gating test suite
        ├── pages/
        │   ├── DashboardPage.tsx         # KPIs, Locked Cash, Bank Headroom, Profit chart, Upload
        │   ├── ProjectsDataPage.tsx      # Projects, RA Bills, Bank Facilities, BG Register CRUD + CSV/XLSX import
        │   ├── NewProjectPage.tsx        # Dropzone PDF upload + split Human Verification Gate
        │   ├── ResultsPage.tsx           # DecisionBanner, ReasonCards, 13-week chart, Sliders, Reverse mode, Fix-It, PDF export
        │   └── AlertsPage.tsx            # Severity-coded liquidity & compliance alerts
        └── components/                   # Reusable dark-navy & gold-orange UI components
```

### Decision Engine Rules (`backend/app/engine/financial_engine.py`)

1. **BG Headroom Check:** `bg_headroom = bg_limit - bg_used - new_pbg_amount`. Negative headroom triggers `RENEGOTIATE` (if lowering PBG to 5% or tweaking terms resolves it) or `DEFER`.
2. **13-Week Weekly Cash Projection:** Simulated twice (baseline portfolio vs. portfolio + new tender), accounting for opening cash, RA bill receipts (with `client_payment_lag_days + delay_days` and retention deductions), mobilisation advance, weekly project costs (`monthly_cost_pct / 4.33 * (1 + cost_overrun_pct)`), EMD, BG FD margin, and BG commission.
3. **CC/OD Headroom & Stress Checks:**
   - Peak funding gap `> cc_od_headroom` → **`DEFER`**
   - Remaining CC/OD buffer `< 20%` of `cc_od_headroom` OR 60-day payment delay stress test breaches CC/OD headroom / minimum cash buffer → **`REASSESS`**
   - All checks pass → **`PROCEED`**
4. **Reverse & Fix-It Modes:** Binary search computes the maximum safe contract value that passes `PROCEED`; Fix-It tests actionable renegotiation levers (`Try 5% PBG instead of 10%`, `Try 30-day payment terms`, `Try 10% mobilisation advance`).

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

## 2-Minute Hackathon Demo Script (Sharma Constructions)

1. **Baseline Portfolio (0:00 – 0:25):**
   - Open `http://localhost:5173/` and click **Load sample data**.
   - Highlight the live liquidity snapshot: **₹1.1 Cr** cash in hand, **₹3.7 Cr / ₹5.5 Cr** CC/OD (₹1.8 Cr headroom), **₹2.6 Cr / ₹5 Cr** BG (₹2.4 Cr headroom), **₹1.3 Cr** locked in retention & BG FD margins, and the **Profit & Cost Trend** across Sharma Constructions' 5 projects.
2. **Upload & Human Verification Gate (0:25 – 0:55):**
   - Click **Evaluate a new project** and upload `sample/LOA_New_Project_20Cr.pdf` (₹20 Cr NH-52 Six-Lane Elevated Corridor LOA).
   - Point out that verified clauses show verbatim page quotes (`Quote match: 100%`, clause labels, highlighted Page Text / PDF Preview) and **Analyze** enforces strict 5-key-field gating: editing any key field immediately locks **Analyze** with a clickable missing-items checklist until re-verified.
   - Click **Analyze**.
3. **Deterministic Decision & Fix-It Flip (0:55 – 1:35):**
   - Show the **REASSESS** banner: Week 13 peak funding gap hits **₹1.6 Cr** against **₹1.8 Cr** CC/OD headroom (leaving less than the 20% safety buffer), with **₹63 L** locked upfront in Week 1 (₹20 L EMD + ₹40 L BG margin + ₹3 L commission, 5% mob advance).
   - Point out **Max Safe Contract Value** (reverse binary search) and drag a **What-If Slider** (Payment Delay / Cost Overrun) to show instant recalculation.
   - Click **"Try 30-day payment terms"** (or **"Try 5% PBG instead of 10%"**) — watch the decision flip from **REASSESS → PROCEED** in real time.
4. **CA Sign-Off, PDF Export & Guardrail Alerts (1:35 – 2:00):**
   - Toggle **Mark verified by CA** and click **Export PDF Report** to generate a downloadable ReportLab Decision PDF.
   - Open **Alerts** to show proactive warnings: SBI BG expiring in **18d**, RA-05 unpaid for **68 days**, SBI CC/OD at **87.1%**, and **₹38 L** overdue retention.
