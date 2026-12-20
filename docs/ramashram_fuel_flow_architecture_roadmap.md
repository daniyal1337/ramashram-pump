# Ramashram Petrol Pump Manager — Complete Feature Audit & Final System Architecture

> [!NOTE]
> **Basis of Design:** This document combines two complete exploration passes of `https://ramashram-fuel-flow.lovable.app` across all **18 sidebar routes**, **6 dynamic/utility routes**, **all 4 role views** (`Owner`, `Manager`, `Cashier`, `CA`), and **every modal, tab, dropdown, and printable sheet**, **plus 3 real owner documents** (stamped forecourt blueprint `10.11.2025`, `Day Sales` V1 workflow PDF, and 2-page scanned daily register dated ~`18–19/02/25`). Where the prototype diverges from the owner's real station data, **Part 1 §4 (Real Owner Source of Truth) takes precedence** for production design in Parts 2–6.

---

## Part 1: Exhaustive Observed System Behavior

### 1. Global Shell, Shift Context & Role Switching
* **Layout (`AppShell`):** Fixed navy left sidebar (`RAMASHRAM / PETROL PUMP MANAGER`, tagline *"Complete Control. Every Tank. / Every Pump. Every Transaction."*), top sticky header, main workspace, `Notifications alt+T` toast region, `Inter` + `JetBrains Mono` (`tabular-nums`), Lucide icons.
* **Header Bar:**
  * Station Name (`Ramashram Service Station`) & Date *(demo bug: displays `Thursday, 1 Jan 1970` in header while forms/ledgers use `6 Dec 2026`)*.
  * Live Shift Pill (`Open · Shift X running` — updates dynamically when switching shifts).
  * Global Shift Switcher (`S1 06:00–14:00`, `S2 14:00–22:00`, `S3 22:00–06:00`).
  * **Notifications Bell:** `12 unread` in S2 (`11 unread` in S1 when Shift 2 closing alert is omitted); popover with `Mark all read`, clickable alert links, and `RECENT ACTIVITY` timeline (`5:40 AM`–`1:30 PM`).
  * **Role Switcher:** `Owner · Owner`, `Manager · Rajesh Malhotra`, `Cashier · Harish Mehra`, `CA · Rakesh Bisht`, `Reset demo data`, `Sign out (demo)`. Switching roles stores state in memory, redirects to `/`, shows an amber preview banner, and renders `"Not available in {Role} view"` on restricted routes.

### 2. Observed Role Visibility & Scoping (All 4 Roles)

| Route / Capability | Owner | Manager (`Rajesh Malhotra`) | Cashier (`Harish Mehra`) | CA (`Rakesh Bisht`) |
|---|---|---|---|---|
| **Sidebar Routes Visible** | **18 / 18** | **15 / 18** *(hides `/cash`, `/employees`, `/settings`)* | **9 / 18** *(hides `/stock`, `/pumps`, `/assign`, `/purchases`, `/ca`, `/employees`, `/analytics`, `/upload`, `/settings`)* | **5 / 18** *(`/`, `/sales`, `/cash`, `My Profile` `/ca/ca11`, `/tasks`)* |
| **`/` Dashboard** | Full 8 KPIs + Analytics | Full (links to `/cash` hit guard) | Full (links to restricted pages hit guard) | Full (links to restricted pages hit guard) |
| **`/pumps` & `/assign`** | Full + Maintenance toggle | Full + Handover | Blocked (`Not available`) | Blocked (`Not available`) |
| **`/sales` Day Sales** | Full 5 tabs | Full 5 tabs | Full 5 tabs | Full 5 tabs rendered *(prototype gap: should be self-scoped)* |
| **`/cash` Cash & Deposits** | Full Drawer + CA Accounts | Blocked (`Not available`) | Full Drawer + CA Accounts | **Scoped:** Hides Drawer tab & 6 buttons; shows `Record CA Deposit` + own settlement row + today's deposits |
| **`/ca/:id` Profile** | Full + Leave/Salary/Upload | Full (no `/employees`) | Blocked (`Not available`) | **`My Profile`:** Read-only (hides `Mark on leave`, `Pay Salary`, `Upload` buttons) |
| **`/tasks` Daily Tasks** | Full + `Assign Task` | Full + `Assign Task` | Full + `Assign Task` | **Scoped:** Hides `Assign Task`; list filtered to self (`0/0`) |

### 3. Complete Route & Modal Inventory

* **`/` (Dashboard):** 8 clickable KPI cards, `Sales Analytics` chart with `Today` / `7 Days` / `30 Days` / `Custom` (`start`–`end` date pickers) × 5 modes (`Sales Trend` area, `MS vs XP95 vs HSD` grouped bar, `Shift-wise` bar, `CA Performance` bar, `Payment Split` donut), 5 liquid-fill Underground Tank cards, `Operational Alerts`, `Recent Activity`.
* **`/pumps` & `/pumps/:pumpId` (Forecourt Layout):**
  * 6 Dispensers (`RSS-DU-01`..`06`, Tokheim Quantium 510 & Gilbarco Encore 700), 24 Nozzles (`N1·2` Front, `N3·4` Back) across `Row 1 · Front Island` (`3, 2, 1`) and `Row 2 · Rear Island` (`6, 5, 4`), plus `UNDERGROUND TANK FARM` quick-links (`MS 1`, `MS 3`, `MS 2`, `XP95`, `HSD`).
  * **Pump 6 (`Maintenance`):** Status toggle flips `Maintenance` ↔ `Mark Active`; disables `Assign CA` buttons on both pairs while retaining earlier-shift sales (`₹72,655`).
  * **2-Tab Assignment Dialog:** `Edit Assignment` (Pump, Nozzle Pair, Shift, CA [13 active], Start/End time, overlap warning, `Remove`/`Update`) & `Change CA (Meter Handover)` (Outgoing → Incoming CA, Handover Time, per-nozzle Opening/Closing with `Outgoing Closing = Incoming Opening`, live `Sold L · ₹`, Note).
  * **`/pumps/:pumpId`:** Per-nozzle `Connected Tank` dropdown remapping (`MS Tank 1..3`, `XP95 Tank`, `HSD Tank`).
* **`/stock` & `/stock/:tankId`:** 5 tanks × `40,000 L` = `2,00,000 L` capacity; Refill Priority list with editable `Min alert (L)` (`1000`–`38000`); `Add Fuel / Tanker Receipt` modal (before/after capacity preview, supplier, tanker #, invoice #, qty, rate, invoice photo, notes); `/stock/:tankId` Book Stock formula + `Physical Dip Reconciliation` + delivery & 14-day history tables.
* **`/assign`:** `Visual Layout` vs `Assignment List` tabs; 5 filters (`Shift`, `Pump`, `CA`, `Fuel`, `Status`); Mid-shift handover log + Shift assignment history.
* **`/sales`:** 6-step Day Closing progress bar; 5 tabs:
  1. `Meter Closing (24)`: Editable Closing Meters, Confirm checkboxes, `Confirm Entered`, `Authorized correction` modal (`Opening`/`Closing`, Corrected Reading, Audit Reason).
  2. `CA Sales & Accounting`: Inline `UPI (₹)` & `Card (₹)` spinbuttons, live `Due`/`Settled` balance.
  3. `Testing`: Log + `Add Fuel Testing Entry` modal (Nozzle, auto Shift/CA/Fuel, Qty min `0.5 L`, Reason, Authorized By).
  4. `Cashier Accounting`: Today's Settlement Summary (`₹6,26,895` sales − UPI − Card − Credit vs Confirmed Cash − Expenses − Bank Deposits = `₹1,22,161` expected drawer) + Pending CA/Physical reconciliation links.
  5. `Final Confirmation` (`Day Open` pill): 6 closing readiness checks + `Confirm Day Closing`.
* **`/cash`:**
  * **Shared Polymorphic Drawer Entry Modal:** Triggered by `Add Cash` (`Cash Added`), `Withdraw Cash` (`Cash Withdrawn`), `Bank Deposit` (`Bank Deposit`), `Receive CA Cash` (`CA Cash Received`), `Cash Expense` (`Cash Expense`), `Transfer Cash` (`Cash Transfer`). Identical fields: Note/Coin breakdown (`₹500`, `₹200`, `₹100`, `₹50`, `₹20`, `₹10` notes + `₹5`, `₹2`, `₹1` coins → live `Total Pieces` & `Calculated Cash`), `Total Amount (₹)` (required, min `1`), `Note / Reference`.
  * Physical Cash Reconciliation Calculator + `Record CA Cash Deposit` modal (CA, Shift, Deposit Type [`Cash`, `Cash + Coins`, `Bank Transfer`], Amount, Notes, Cashier, Remarks, Photo) + Cashier `Confirm` queue.
* **`/credit` & `/credit/:customerId`:** 9 accounts, 17 vehicles, statuses (`Pending`, `Paid`, `Overdue`, `Limit exceeded`); `Add Credit Customer` modal; Dual-mode Transaction modal: `Credit Sale` (Fuel, Litres, Vehicle combobox, Pump, Shift, CA, live `Rate × Litres`) & `Payment` (`Payment Amount`, `Payment Method` [`UPI`, `Cash`, `Bank Transfer (NEFT)`, `Bank Transfer (IMPS)`, `Cheque`], `Reference / Cheque Number`, `Note`).
* **`/expenses`:** 8 categories, 4 payment methods, receipt tracking (`Attached`/`Missing`), `Add Expense` modal (file/PDF upload).
* **`/purchases`:** `Purchase Register` (`paid`/`partial`/`pending`, `Pay` action) + `Supplier Directory` (`Fuel`/`Services`); `Add Supplier` & `Record Supplier Payment` modals.
* **`/ca/:caId` & `/employees/:employeeId`:** Attendance/salary/incentives/deductions display (read-only in demo), 5 KYC doc slots + custom doc slots (`Add Employee`), `Mark on leave`, `Record Salary Payment` modal (`Bank Transfer`, `UPI`, `Cash`, `Cheque`), `Last 10 Shift Variances` chart.
* **`/daily-sheet`:** Full digitized `ॐ RAMASHRAM SERVICE STATION ॐ` register:
  * Nozzle grids: `MS-1`..`16`, `XP95-1`..`4`, `HSD-1`..`4`, `CNG-1`..`8`.
  * `BANK-I` / `BANK-II` / `BALANCE` / `TOTAL AMOUNT`, `TESTING SUMMARY`, `SUPPLY RECEIVED` (KL).
  * **36 Lube SKUs** across 2 side-by-side tables (`MG Super ½/1/5 Ltr`, `Pride 1/5 Ltr`, `2 T Supreme 40ml/60ml/½/1 Ltr`, `Gear Oil 1/5 Ltr`, `Servo 4T 1 Ltr`, `Servo Zoom 4T 900 ml`, `Super Power 1.2 Ltr`, `Futura 1 Ltr`, `Staring oil 1 Ltr`, `Cng oil 1 Ltr`, `4T green`, `CRDI`, `Grease ½/1 Kg`, `Pump Set Oil 3½ Ltr`, `CNG 1/3 Ltr`, `Break Oil ¼/½ Ltr`, `MGO 2/2½ Ltr`, `Staring Oil 1 Ltr`, `Colant 1/2 & 1 Ltr`, `Adon 5 ML`, `Bullet 2.5/3.5 Ltr`, `Hyper sport`, `Cng`). *(Audit note: raw register labels contain typos and duplicates—e.g. `Staring oil` twice, `Cng oil` / `CNG 1/3 Ltr` / `Cng`, `Break Oil`, `Colant`, `Adon`—to normalize before seeding; see Part 3.)*
  * **14 `SALES PARTICULARS` Rows (`Rs.`|`P.`):** `MS`, `XP-95`, `HSD`, `CNG`, `Lubes`, `P.U.C.`, `Last Balance`, `Customers Deposit / Tyre`, **`Total`**, `Credit Sales`, `Credit Card (from digital)` (auto-linked to `PAYTM + PAYTM CARD + AGS + PINELABS + XtraPower + OTHER`), `Expenses`, `Cash Deposit`, **`Bal. Next S.M`**.
  * **`Print Preview` ↔ `Edit Cells`:** Converts all inline inputs into crisp read-only cells for landscape A4 printing.
  * *(Audit note: `/daily-sheet` tracks **32 nozzle columns** including `CNG-1..8`, while `/pumps` and `/sales` in the prototype only model **24 liquid nozzles** and **5 liquid tanks** (`MS 1..3`, `XP95`, `HSD`), and `/analytics` filters only `All/MS/XP95/HSD`. Part 3 adds explicit CNG modeling.)*
* **`/reports`, `/analytics`, `/reminders`, `/tasks`, `/upload`, `/settings`, `/more`:**
  * `/reports`: 5-section A4 Daily Statement + 3-signature footer + CSV/PDF/`Close Day`.
  * `/analytics`: `7/30/60 days` × `All/MS/XP95/HSD` + 6 charts.
  * `/reminders`: 11 categories, priority, repeat (`None`/`Daily`/`Weekly`/`Monthly`/`Yearly`).
  * `/tasks`: 10-item checklist + `Assign Daily Task` + `Task Update` modal (`Comment` + verification photo).
  * `/upload`: 6 document categories, staging validation (`Row 14: closing reading lower than opening (P3-N2)`), `Approve`/`Reject`.
  * `/settings`: Business Info (GSTIN, Dealer Code, Oil Company), Fuel Prices, Shift Timings, Reset.
  * `/more`: Mobile/compact overflow navigation drawer exposing secondary routes not pinned in the bottom bar.

### 4. Verified Real Owner Data & Blueprint (Source of Truth — Overrides Prototype Assumptions)

> [!IMPORTANT]
> The items below come directly from the owner's physical station records (`Mangolpuri Ind. Area, Ph-1, Delhi`) and **override conflicting prototype defaults** when building the production database, seed scripts, and workflows.

#### A. Stamped Forecourt Blueprint (`RAMASHRAM 10.11.2025`)
All 6 liquid dispensers are dual-grade; `Row 1` (Pumps `1, 2, 3`) is closest to the `FRONT` arrow, and `Row 2` (Pumps `4, 5, 6`) is behind it:

| Pump | Row | Dispenser Grades | Connected Tanks (Exact) |
|---|---|---|---|
| **Pump 1** | Front | `MS / HSD` | `MS Tank 3` + `HSD Tank` |
| **Pump 2** | Front | `MS / XP95` | `MS Tank 2` + `XP95 Tank` |
| **Pump 3** | Front | `MS / HSD` | `MS Tank 1` + `HSD Tank` |
| **Pump 4** | Rear | `MS / XP95` | `MS Tank 1` + `XP95 Tank` |
| **Pump 5** | Rear | `MS / MS` | `MS Tank 3` + `MS Tank 2` |
| **Pump 6** | Rear | `MS / MS` | `MS Tank 2` + `MS Tank 1` |

* **Tank feed summary:** `MS Tank 1` → Pumps 3, 4, 6 · `MS Tank 2` → Pumps 2, 5, 6 · `MS Tank 3` → Pumps 1, 5 · `XP95 Tank` → Pumps 2, 4 · `HSD Tank` → Pumps 1, 3.
* **Tank farm note:** `HSD TANK` is drawn **~2× the footprint** of the individual MS/XP95 tanks. Confirm actual litre capacities of all 5 tanks with the owner before seeding (do not assume `5 × 40,000 L`).

#### B. Real Scanned Shift Register (`OKEN Scanner`, Page 1 — ~`18–19/02/25`)
* **Shifts & columns:** `SHIFT-1 (6–2)`, `SHIFT-2 (2–10)`, `SHIFT-3 (10–6)` — each with `NAME | OPENING | CLOSING | SALE | CASH | PAYTM | BAL`. Top-right summary: `MS`, `XP`, `HSD`, `CNG`. Bottom-right: `DUTY TIME`.
* **Actual liquid nozzle codes (24 nozzles — non-sequential!):**
  * **4 HSD:** `HSD 1, HSD 2, HSD 3, HSD 4`
  * **4 XP95:** `XP 1, XP 2, XP 3, XP 4`
  * **16 MS:** `MS 1, 2, 3, 4` and **`MS 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20`** (**`MS 5, 6, 7, 8` are skipped**)
  * Matches blueprint counts exactly: 2× `MS/HSD` (`4 HSD + 4 MS`), 2× `MS/XP95` (`4 XP + 4 MS`), 2× `MS/MS` (`8 MS`).
* **Actual CNG nozzle rows (6 rows — not 8):** Printed as `CNG-1, CNG-2, CNG-3, CNG-4, CNG-1, CNG-2` (2-decimal kg readings, e.g. `161971.69 → 162183.36 = 211.67`), using the exact same `CASH | PAYTM | BAL` accounting columns.
* **Operational nuance:** Multiple nozzles remain blank on a shift while one CA operates adjacent machines/nozzles concurrently; the **`BAL`** column carries short/excess balance forward between `SHIFT-1` and `SHIFT-2`.

#### C. Owner's `Day Sales` V1 Workflow & Scope (Flowchart PDF)
* **Official 6-step order:** `1. ADD STOCK` (*+ Daily Sale Rate*) → `2. ASSIGN CA` → `3. CASH DEPOSIT` → `4. CLOSING SALE EACH METER` (*Add Testing, Basic CA Accounting, Cashier Accounting*) → `5. CONFIRMATION OF SALES` → `6. GENERATE THE REPORT` (*Total Sales + CA Sales Reports*).
* **Explicit V1 rules:**
  * *"choose the CA and **CA can also be assigned to multiple machines and nozzles**."*
  * Supports **`close single meter sale`** (not just whole pump pairs).
  * **Confirmation Page (V1):** Manual entry for **Lubricants**, **NFR** (Non-Fuel Retail), **Total Credit Deposit**, **Credit Sales**, and **Expenses**; all other fields auto-calculate from CA accounting.

#### D. Real Daily Summary, NFR, Expenses & Credit Sheet (Page 2 — `19/02/25`)
* **`COLD DRINKS` (NFR — Non-Fuel Retail, missing from prototype):** `PRODUCTS | OPENING | CLOSING | SALE | RATE | VALUE` + `TODAY'S TOTAL` + `PREVIOUS BALANCE / TODAY'S SALE / TOTAL`.
  * Real starter SKUs: `WATER` (Open `108`, `₹20`), `COKE - 40` (`17`, `₹40`), `COKE - 20` (`57`, `₹20`), `BATTERY - 1` (`16`, `₹20`), `BATTERY - 5` (`21 → 17`, Sale `4`, `₹60`, Value `₹240`).
* **`CASH DEPOSIT`:** Fast timestamped drop list (`TIME | AMOUNT`).
* **`EXPENSES`:** Fast line-item log (`PARTICULARS | AMOUNT`), e.g. 4 handwritten entries totaling `₹1,030` (`100 + 400 + 500 + 30`).
* **`CREDIT DETAILS`:** Party-wise daily roll-forward table (`NAME | PREVIOUS BAL | PURCHASE | TOTAL | DEPOSIT | BALANCE` + `TOTAL :-`), 6 active accounts totaling `₹44,589` in daily purchases.

---

## Part 2: Production System Architecture

### 1. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Next.js App Router + React 19 + TS + Tailwind + PWA)"]
        WebDesk["Desktop Console (Owner / Manager / Cashier)"]
        MobCA["Forecourt Mobile PWA (CA View & Quick Deposits)"]
        PrintMod["Print & Export Engine (A4 CSS / CSV)"]
    end

    subgraph NextServer["Next.js Server & Security Boundary"]
        Auth["Auth & Middleware (HTTP-only Session/JWT + Server RBAC)"]
        API["Route Handlers (/api/v1/**) & Server Actions (Zod + Idempotency Keys)"]
        RT["Live Updates (SSE / Polling / Optional Socket/Pusher)"]
    end

    subgraph CoreServices["Domain Services (src/server/services/*)"]
        ForecourtSvc["Forecourt & Handover Engine (ACID Transactions)"]
        StockSvc["Tank Book-Stock & Dip Reconciliation"]
        CashSvc["Cash Drawer, Denominations & Settlement Ledger"]
        ClosingSvc["6-Step Day Closing & Daily Sheet Sync"]
        HRUploadSvc["Payroll/Attendance & CSV Staging Parser"]
        AlertWorker["Scheduled Jobs (Cron Route Handler / BullMQ)"]
    end

    subgraph Data["Persistence & Storage"]
        DB[("MySQL 8.4 InnoDB (ACID + Service-Layer RBAC + Audit Logs)")]
        ObjStore[("Object Storage (S3 / R2 / MinIO — Invoices, Receipts, KYC, Photos)")]
    end

    WebDesk --> Auth
    MobCA --> Auth
    WebDesk --> PrintMod
    Auth --> API
    API --> ForecourtSvc
    API --> StockSvc
    API --> CashSvc
    API --> ClosingSvc
    API --> HRUploadSvc
    ForecourtSvc --> DB
    StockSvc --> DB
    CashSvc --> DB
    ClosingSvc --> DB
    HRUploadSvc --> DB
    HRUploadSvc --> ObjStore
    StockSvc --> ObjStore
    CashSvc --> ObjStore
    AlertWorker --> DB
    DB --> RT
    RT --> WebDesk
    RT --> MobCA
```

### 2. Recommended Tech Stack (Next.js + MySQL Full-Stack)
* **Framework & Frontend:** **Next.js (App Router, React 19, TypeScript)**, Tailwind CSS + shadcn/ui (Radix primitives), TanStack Query (client cache & live shift invalidation), Zustand (local UI state like denomination calculator), Recharts (analytics), `zod` + `react-hook-form` (shared client/server schemas).
* **API & Backend:** Next.js Route Handlers (`src/app/api/v1/**/route.ts`) for RESTful, idempotent, mobile/CSV/testable contracts — reusing shared domain services (`src/server/services/*`). Use Server Components for fast initial reads (`/` Dashboard, `/daily-sheet`, `/reports`) and Route Handlers for all financial/ledger mutations (`Idempotency-Key` + `If-Match`/`version`).
* **Database & ORM:** **MySQL 8.4 LTS** *(minimum 8.0.16+ so `CHECK` constraints are enforced!)* with **InnoDB** and `utf8mb4` (`utf8mb4_0900_ai_ci`), accessed via **Drizzle ORM (`drizzle-orm/mysql2` + `mysql2`)** *(recommended for exact `DECIMAL`, `SELECT ... FOR UPDATE`, `JSON`, and raw SQL control)* or Prisma (`provider = "mysql"`). Use `BIGINT UNSIGNED AUTO_INCREMENT` (or `CHAR(36)` / `BINARY(16)` UUIDv7) PKs and store all timestamps as UTC `DATETIME(3)`.
* **Auth & RBAC (No Native RLS in MySQL):** Auth.js (NextAuth) or custom JWT/DB sessions in HTTP-only cookies. Because **MySQL does not have PostgreSQL-style Row-Level Security**, enforce strict **service-layer scoping**: every service function requires a typed `AuthContext` (`userId`, `stationId`, `role`, `employeeId`) and filters every query by `station_id` + role/assignment ownership (never rely on Next.js middleware alone).
* **Storage:** S3 / Cloudflare R2 / MinIO with signed upload/download URLs and 5 MB MIME-validated policies (`PDF, JPG, PNG, WEBP`).
* **Background Jobs & Realtime:** Cron-triggered secured internal Route Handlers (`CRON_SECRET` via Vercel Cron / OS `crontab` / GitHub Actions) or **BullMQ + Redis** for recurring reminders, daily tasks, and alerts; **TanStack Query polling (10–15s)** or SSE/Pusher/Socket.IO for CA deposit approval queues and shift alerts.
* **Suggested Next.js Folder Structure:**
  ```text
  src/
    app/
      (auth)/login/page.tsx
      (app)/layout.tsx                  # AppShell (sidebar, header, shift switcher, /more)
      (app)/page.tsx                    # Role-scoped Dashboard
      (app)/pumps/, assign/, stock/, sales/, cash/, credit/, expenses/,
            purchases/, ca/, employees/, daily-sheet/, reports/, analytics/,
            reminders/, tasks/, upload/, settings/, more/
      api/v1/**/route.ts                # REST API surface (Part 5)
    components/                         # ui/ (shadcn), forecourt/, cash/, charts/
    server/
      db/                               # schema.ts, migrations/, seed.ts (blueprint + NFR + Lubes)
      services/                         # forecourt, handover, stock, cash, closing, credit, hr
      auth/                             # session, rbac matrix, station scoping helpers
    lib/                                # formatters (INR/IST), zod schemas, idempotency
  ```

---

## Part 3: Core Database Schema & Invariants

### 1. Entity-Relationship Diagram

```mermaid
erDiagram
    STATIONS ||--o{ SHIFT_DEFINITIONS : defines
    STATIONS ||--o{ SHIFT_INSTANCES : runs
    STATIONS ||--o{ TANKS : owns
    STATIONS ||--o{ PUMPS : owns
    STATIONS ||--o{ EMPLOYEES : employs
    STATIONS ||--o{ FUEL_PRICES : prices
    STATIONS ||--o{ LUBE_PRODUCTS : stocks

    TANKS |o--o{ NOZZLES : feeds_liquid
    TANKS ||--o{ TANK_DIPS : measures
    TANKS ||--o{ FUEL_DELIVERIES : receives
    SUPPLIERS ||--o{ FUEL_DELIVERIES : delivers
    SUPPLIERS ||--o{ SUPPLIER_PAYMENTS : paid_via

    PUMPS ||--o{ NOZZLES : contains
    SHIFT_INSTANCES ||--o{ PUMP_ASSIGNMENTS : schedules
    EMPLOYEES ||--o{ PUMP_ASSIGNMENTS : works_as_ca
    PUMP_ASSIGNMENTS ||--o{ CA_HANDOVERS : hands_over
    NOZZLES ||--o{ NOZZLE_SHIFT_READINGS : meters
    NOZZLE_SHIFT_READINGS ||--o{ METER_CORRECTIONS : corrected_by
    NOZZLE_SHIFT_READINGS ||--o{ FUEL_TESTINGS : tested_on

    SHIFT_INSTANCES ||--o{ CA_SHIFT_SETTLEMENTS : settles
    EMPLOYEES ||--o{ CA_SHIFT_SETTLEMENTS : owes
    CA_SHIFT_SETTLEMENTS ||--o{ CA_DEPOSITS : deposits
    SHIFT_INSTANCES ||--o{ CASH_DRAWER_ENTRIES : drawer_ledger

    CREDIT_CUSTOMERS ||--o{ VEHICLES : owns
    CREDIT_CUSTOMERS ||--o{ CREDIT_TRANSACTIONS : ledger
    NOZZLES ||--o{ CREDIT_TRANSACTIONS : dispensed_at

    EMPLOYEES ||--o{ ATTENDANCE_RECORDS : attendance
    EMPLOYEES ||--o{ PAYROLL_ADJUSTMENTS : bonus_advance
    EMPLOYEES ||--o{ SALARY_PAYMENTS : paid
    EMPLOYEES ||--o{ EMPLOYEE_DOCUMENTS : kyc

    STATIONS ||--o{ DAILY_SHEETS : records
    STATIONS ||--o{ NFR_PRODUCTS : stocks_nfr
    STATIONS ||--o{ UPLOAD_BATCHES : ingests
    STATIONS ||--o{ DAILY_TASKS : schedules
    LUBE_PRODUCTS ||--o{ LUBE_DAILY_SALES : tracked_in
    NFR_PRODUCTS ||--o{ NFR_DAILY_SALES : tracked_in
    DAILY_SHEETS ||--o{ LUBE_DAILY_SALES : lube_rows
    DAILY_SHEETS ||--o{ NFR_DAILY_SALES : nfr_rows
    DAILY_SHEETS ||--o{ DAILY_DIGITAL_TERMINALS : terminal_totals
    UPLOAD_BATCHES ||--o{ UPLOAD_BATCH_ROWS : stages
    DAILY_TASKS ||--o{ TASK_UPDATES : logs
    EMPLOYEES ||--o{ NOTIFICATIONS : receives
    EMPLOYEES ||--o{ AUDIT_LOGS : acts_in
```

### 2. Precision, Constraints & Core Tables (MySQL 8.4 LTS · InnoDB · `utf8mb4`)

> [!NOTE]
> **MySQL Design Conventions:** Store all monetary values as `DECIMAL(14,2)`, rates as `DECIMAL(10,2)`, fuel/meter quantities as `DECIMAL(12,3)`, and timestamps as UTC `DATETIME(3)` (`business_date` derived in `Asia/Kolkata`). Because MySQL lacks PostgreSQL RLS, `EXCLUDE USING gist`, `JSONB`, partial indexes, and materialized views, those guarantees are enforced with **InnoDB `SELECT ... FOR UPDATE` transactions**, **`JSON` columns**, **composite indexes**, **mandatory service-layer `AuthContext` scoping**, and **maintained rollup tables** (`daily_fuel_rollups`, `daily_ca_rollups`).

| Table Group | Key Tables & Critical Columns | Invariants & Constraints (MySQL 8.0.16+ / 8.4) |
|---|---|---|
| **Station & Config** | `stations` (`id`, `name`, `gstin`, `dealer_code`, `oil_company`, `timezone='Asia/Kolkata'`), `shift_definitions` (`code S1/S2/S3`, `start_time`, `end_time`), `fuel_prices` (`fuel_type ['MS','XP95','HSD','CNG']`, `unit ['L','kg']`, `rate_per_unit DECIMAL(10,2)`, `effective_from`), `idempotency_keys` (`station_id`, `endpoint`, `idempotency_key`, `response_json JSON`, `status_code`, `created_at`, `UNIQUE(station_id, endpoint, idempotency_key)`) | Store prices versioned by `effective_from`; snapshot the active `rate_per_unit` onto `shift_instances` / `nozzle_shift_readings` so historical days never recalculate when prices change. |
| **Forecourt (Liquid + CNG)** | `tanks` (`id`, `code`, `fuel_type ['MS','XP95','HSD']`, `capacity_litres DECIMAL(12,2)`, `opening_stock_litres DECIMAL(12,2)`, `min_alert_litres DECIMAL(12,2)`), `pumps` (`id`, `hardware_id`, `pump_type ['liquid','cng']`, `unit_label`, `model`, `row_num`, `status ['active','maintenance']`), `nozzles` (`id`, `pump_id`, `display_code`, `fuel_type ['MS','XP95','HSD','CNG']`, `side ['front','back']`, `slot [1..4]`, `tank_id NULLABLE`, `cng_cascade_code NULLABLE`, `UNIQUE(pump_id, display_code)`) | `CHECK ((fuel_type = 'CNG' AND tank_id IS NULL) OR (fuel_type <> 'CNG' AND tank_id IS NOT NULL))`. **Never auto-number nozzle codes sequentially:** seed exact real `display_code`s (`MS 1..4`, `MS 9..20` skipping `5–8`, `XP 1..4`, `HSD 1..4`) mapped to the stamped blueprint (`Pump 1–6`). Support **multiple CNG units** (real register has 6 active rows: `CNG-1..4` + `CNG-1..2`, extensible to `N`). Historical `nozzle_shift_readings` snapshot `tank_id` at shift time. `pumps.status = 'maintenance'` blocks new `pump_assignments`. |
| **Shifts, Handovers & Meters** | `shift_instances` (`id`, `station_id`, `business_date DATE`, `shift_code`, `status ['open','closing','closed']`, `opened_at`, `closed_at`, `version INT`), `pump_assignments` (`id`, `shift_instance_id`, `pump_id`, `nozzle_id`, `side NULLABLE`, `ca_id`, `start_at DATETIME(3)`, `end_at DATETIME(3)`, `status`, `INDEX (nozzle_id, status, start_at, end_at)`), `ca_handovers` (`id`, `assignment_id`, `shift_instance_id`, `outgoing_ca_id`, `incoming_ca_id`, `handover_at`, `note`, `reading_snapshots JSON`, `created_by`), `nozzle_shift_readings` (`id`, `assignment_id`, `nozzle_id`, `tank_id`, `opening_meter DECIMAL(12,3)`, `closing_meter DECIMAL(12,3)`, `testing_qty DECIMAL(10,3) DEFAULT 0`, `rate DECIMAL(10,2)`, `confirmed_by`, `confirmed_at`, `version INT`), `meter_corrections` (`reading_id`, `field`, `old_val`, `new_val`, `reason`, `authorized_by`, `created_at`), `fuel_testings` (`id`, `reading_id`, `nozzle_id`, `shift_instance_id`, `qty DECIMAL(10,3)`, `reason`, `authorized_by`, `created_at`) | `CHECK (closing_meter IS NULL OR closing_meter >= opening_meter)`. `CHECK (qty >= 0.5)` on `fuel_testings`. **Single source of truth:** `fuel_testings` is the authoritative log; `nozzle_shift_readings.testing_qty` is maintained transactionally as `SUM(fuel_testings.qty)` (or computed via view). **Multi-machine CA overlap guard (MySQL replacement for `EXCLUDE USING gist`):** **DO NOT** restrict overlapping `ca_id` ranges—one CA routinely operates multiple machines and nozzles simultaneously. Inside an InnoDB transaction, lock the target nozzle row (`SELECT id FROM nozzles WHERE id = ? FOR UPDATE`) and verify `NOT EXISTS (SELECT 1 FROM pump_assignments WHERE nozzle_id = ? AND status = 'active' AND start_at < ? AND end_at > ?)` before inserting/updating (supporting both pump-pair and single-nozzle assignments / `close single meter sale`). Night shift (`S3`, `22:00–06:00`) binds all transactions to its opening `business_date` in `Asia/Kolkata`. Closed shifts hard-lock all child mutations. |
| **Cash & Denominations** | `cash_drawer_entries` (`id`, `station_id`, `business_date`, `shift_instance_id`, `entry_type ['opening','ca_cash','cash_added','withdrawn','bank_deposit','cash_expense','credit_cash_payment','transfer_in','transfer_out','reversal']`, `amount DECIMAL(14,2)`, `denominations JSON NULLABLE`, `reverses_entry_id NULLABLE`, `note`, `source_ref_type NULLABLE`, `source_ref_id NULLABLE`, `occurred_at DATETIME(3)`, `created_by`, `created_at`), `ca_deposits` (`id`, `ca_id`, `shift_instance_id`, `deposit_type ['cash','cash_coins','bank_transfer']`, `amount DECIMAL(14,2)`, `denominations JSON NULLABLE`, `status ['pending','confirmed','rejected']`, `cashier_id`, `receipt_url`, `remarks`, `occurred_at DATETIME(3)`, `created_at`), `ca_shift_settlements` (`ca_id`, `shift_instance_id`, `upi_amount`, `card_amount`, `credit_amount`, `opening_carry_bal DECIMAL(12,2) DEFAULT 0`, `closing_carry_bal DECIMAL(12,2) DEFAULT 0`, `version INT`) | **Denomination rule:** When `denominations` is non-null, Zod + service layer (and optionally a `BEFORE INSERT/UPDATE` trigger using `JSON_TABLE()`) assert `sum(denom * count) = amount` and the UI locks `Total Amount` to the calculated sum; manually overriding `Total Amount` clears `denominations` to `NULL`. **Quick drop support:** `occurred_at` enables the register's `TIME &#124; AMOUNT` drop log. Confirming a `ca_deposits` row (`cash`/`cash_coins`) atomically inserts a `ca_cash` entry into `cash_drawer_entries` (bank transfers do **not** hit the physical cash drawer). **Carry-forward `BAL`:** `ca_shift_settlements.closing_carry_bal` mirrors the register's `BAL` column carried to the next shift. **Immutable ledger:** Never `DELETE`/`UPDATE` posted `cash_drawer_entries`—post a compensating `reversal` row linking `reverses_entry_id`. |
| **Stock & Purchases** | `suppliers` (`id`, `name`, `type ['fuel','services']`, `phone`), `fuel_deliveries` (`id`, `tank_id`, `supplier_id`, `delivery_date`, `tanker_no`, `invoice_no`, `qty_litres DECIMAL(12,3)`, `rate DECIMAL(10,2)`, `total_amount DECIMAL(14,2)`, `paid_amount DECIMAL(14,2)`, `invoice_photo_url`, `status`), `supplier_payments` (`id`, `delivery_id NULLABLE`, `supplier_id`, `amount DECIMAL(14,2)`, `method`, `reference_no`, `paid_at`, `reverses_payment_id NULLABLE`), `tank_dips` (`tank_id`, `business_date`, `physical_dip_litres DECIMAL(12,2)`, `book_stock_litres DECIMAL(12,2)`, `variation_litres DECIMAL(12,2)`, `recorded_by`) | MySQL `CHECK` constraints cannot evaluate cross-table stock—enforce capacity limits (`book_stock + qty_litres <= capacity_litres`) **transactionally** inside `POST /tanks/:id/deliveries` after acquiring `SELECT ... FOR UPDATE` on the `tanks` row (do not store a mutable `current_stock` column on `tanks`). Allow an explicit `force_overfill` audit flag only if a supervisor overrides dip drift. |
| **Credit / Udhar** | `credit_customers` (`id`, `business_name`, `contact_person`, `phone`, `credit_limit DECIMAL(14,2)`, `opening_balance DECIMAL(14,2)`), `vehicles` (`customer_id`, `reg_no`), `credit_transactions` (`id`, `customer_id`, `tx_type ['sale','payment','reversal']`, `fuel_type`, `litres DECIMAL(12,3)`, `rate DECIMAL(10,2)`, `amount DECIMAL(14,2)`, `vehicle_no`, `pump_id`, `shift_instance_id`, `ca_id`, `payment_method`, `reference_no`, `reverses_tx_id NULLABLE`, `created_by`, `created_at`) | Customer status (`Paid`, `Pending`, `Overdue`, `Limit exceeded`) is derived from `outstanding > credit_limit` or oldest unpaid invoice age. Recording a `payment` with `payment_method = 'Cash'` atomically inserts a `credit_cash_payment` inflow into `cash_drawer_entries`. Voiding/fixing an entry posts a `reversal` referencing `reverses_tx_id`. |
| **People & Payroll** | `employees` (`id`, `emp_code`, `name`, `role ['CA','Cashier','Manager','Supervisor','Other']`, `designation`, `monthly_gross DECIMAL(12,2)`, `on_leave`), `employee_documents` (`employee_id`, `doc_type`, `file_url`, `verified`), `attendance_records` (`employee_id`, `date`, `status ['present','absent','half_day','leave']`, `UNIQUE (employee_id, date)`), `payroll_adjustments` (`employee_id`, `month`, `type ['incentive','bonus','advance','deduction']`, `amount DECIMAL(12,2)`, `note`), `salary_payments` (`employee_id`, `month`, `amount DECIMAL(12,2)`, `method`, `reference_no`, `paid_at`) | Fixes demo limitation by storing real `attendance_records` & `payroll_adjustments` behind `/ca/:id` & `/employees/:id` calculations. Enforce `UNIQUE (employee_id, date)` on attendance. |
| **Daily Sheet, NFR, Rollups & Admin** | `daily_sheets` (`business_date`, `lubes_total DECIMAL(14,2)`, `nfr_total DECIMAL(14,2)`, `nfr_prev_balance DECIMAL(14,2)`, `puc_amount DECIMAL(12,2)`, `last_balance DECIMAL(14,2)`, `tyre_deposit_note`, `tyre_deposit_amount DECIMAL(12,2)`, `auto_link_digital BOOLEAN`, `locked`, `version INT`), `lube_products` (`id`, `sku_code UNIQUE`, `canonical_name`, `pack_size`, `unit`, `default_rate DECIMAL(10,2)`, `active`), `lube_daily_sales` (`sheet_id`, `product_id`, `opening`, `closing`, `rate DECIMAL(10,2)`), `nfr_products` (`id`, `sku_code UNIQUE`, `name`, `category ['cold_drinks','water','battery_water','other']`, `default_rate DECIMAL(10,2)`, `active`), `nfr_daily_sales` (`sheet_id`, `product_id`, `opening`, `closing`, `rate DECIMAL(10,2)`, `sale_qty`, `value DECIMAL(12,2)`), `daily_digital_terminals` (`sheet_id`, `provider ['PAYTM','PAYTM_CARD','AGS','PINELABS','XTRAPOWER','OTHER']`, `amount DECIMAL(14,2)`), `daily_fuel_rollups` & `daily_ca_rollups` *(indexed analytics summary tables)*, `reminders`, `daily_tasks`, `task_updates` (`task_id`, `comment`, `photo_url`, `updated_by`, `created_at`), `upload_batches` (`id`, `category`, `file_url`, `status ['staged','approved','rejected']`, `uploaded_by`, `reviewed_by`), `upload_batch_rows` (`id`, `batch_id`, `row_num`, `raw_payload JSON`, `validation_status ['valid','error']`, `error_message`), `notifications` (`id`, `user_id`, `type`, `title`, `link_path`, `shift_code`, `read_at`, `created_at`), `audit_logs` (`id`, `actor_id`, `entity_type`, `entity_id`, `action`, `before_state JSON`, `after_state JSON`, `reason`, `created_at`) | **NFR V1 Seed (`COLD DRINKS` register):** `WATER` (`₹20`), `COKE - 40` (`₹40`), `COKE - 20` (`₹20`), `BATTERY - 1` (`₹20`), `BATTERY - 5` (`₹60`), plus extensible rows. `sale_qty = opening - closing`; `value = sale_qty × rate`. **Analytics rollup strategy (MySQL):** Update `daily_fuel_rollups` / `daily_ca_rollups` inside the `close-day` & audited correction transactions so 7/30/60-day dashboards remain instant without Postgres materialized views. **Lube SKU normalization (pre-seed):** Deduplicate the 36 raw register labels before seeding `lube_products` with unique `sku_code`s—confirm with the station manager on `Staring oil 1 Ltr` (listed twice; likely *Steering Oil*), `Cng oil 1 Ltr` vs `CNG 1/3 Ltr` vs trailing `Cng`, and register spellings `Break Oil` (*Brake Oil*), `Colant` (*Coolant*), and `Adon` (*Add-on*). |

### 3. Canonical Accounting & Reconciliation Formulas

* **Nozzle Net Sold Quantity & Sales Value:**
  * `Gross Metered Qty = closing_meter - opening_meter`
  * `Net Sold Qty = Gross Metered Qty - SUM(fuel_testings.qty)` *(testing fuel is returned to the underground tank)*
  * `Nozzle Sales Amount = Net Sold Qty × snapshotted rate`
* **Tank Book Stock & Dip Variance:**
  * `Book Stock (L) = Opening Stock + SUM(fuel_deliveries.qty_litres) - SUM(Net Sold Qty for liquid nozzles assigned to tank)` *(do not subtract `fuel_testings.qty`, since test fuel is poured back into the tank)*
  * `Dip Variation (L) = physical_dip_litres - Book Stock (L)` *(negative = shortage/evaporation/leak; positive = gain)*
* **CA Shift Cash Due (with Carry-Forward `BAL`):**
  * `CA Cash Due = opening_carry_bal + Total CA Nozzle Sales - (upi_amount + card_amount + credit_amount) - Confirmed CA Deposits` *(where `PAYTM` on the paper register maps to digital/UPI+card)*
* **Credit Party-Wise Daily Roll-Forward View (`CREDIT DETAILS` register):**
  * `Total = Previous Balance + Today's Purchases`
  * `Closing Balance = Total - Today's Deposits`
* **NFR (`COLD DRINKS`) Daily Totals:**
  * `NFR Item Value = (Opening - Closing) × Rate`
  * `NFR Today's Total = SUM(NFR Item Value)`; `NFR Running Total = Previous Balance + Today's Total`
* **Expected Cash Drawer Balance (fixes incomplete prototype summary):**
  * `Expected Drawer = Opening Drawer Balance + Cash Added + Confirmed CA Cash Deposits + Cash Credit Payments + Transfer In - Cash Withdrawn - Cash Expenses - Bank Deposits - Transfer Out`
  * `Drawer Variance = Physical Denomination Count - Expected Drawer` *(negative = shortage; positive = excess)*
  * *(Separately cross-check `Cash Sales` from `Total Sales - UPI - Card - Credit Sales` against `Confirmed CA Cash Deposits + Pending CA Cash Due` so uncollected CA cash is never confused with a cashier drawer shortage.)*
* **Daily Sheet Register Totals (exact to paisa):**
  * `Gross Total = MS + XP95 + HSD + CNG + Lubes + NFR + P.U.C. + Last Balance + Customers Deposit / Tyre`
  * `Digital Total = PAYTM + PAYTM_CARD + AGS + PINELABS + XtraPower + OTHER` *(when `auto_link_digital = true`)*
  * `Bal. Next S.M = Gross Total - Credit Sales - Digital Total - Expenses - Cash Deposit`

### 4. Financial Immutability & Concurrency Rules
* **No hard deletes on ledgers:** Confirmed `cash_drawer_entries`, `ca_deposits`, `credit_transactions`, `supplier_payments`, `fuel_deliveries`, and `salary_payments` are append-only; corrections require a compensating reversal row with `reason` and `audit_logs` entry.
* **Idempotency:** All mutating financial `POST` requests accept and enforce an `Idempotency-Key` header (unique per station + endpoint) to prevent double-posting on flaky forecourt mobile networks.
* **Optimistic & Shift Locking:** `nozzle_shift_readings`, `ca_shift_settlements`, `daily_sheets`, and `shift_instances` carry a `version` column (`If-Match` / body check returning `409 Conflict` on stale edits). Once `shift_instances.status = 'closed'` or `daily_sheets.locked = true`, writes are rejected unless an `Owner` executes an audited reopen flow.

---

## Part 4: Hardened RBAC & Security Policy (Fixing Prototype Leaks)

In the explored prototype, `CA` could still open `/sales` (seeing `Authorized correction` and `Confirm Day Closing`), and `Manager`/`Cashier`/`CA` saw Dashboard KPI cards that navigated into `"Not available"` error screens. Because MySQL does not provide native Row-Level Security, production RBAC must enforce **Server-Side Service Layer Scoping + Route Handler Guards + UI Guards**:

| Route / Capability | Owner | Manager | Cashier | CA |
|---|---|---|---|---|
| **Dashboard KPIs (`/`)** | All 8 KPIs | 7 KPIs (no drawer mutations) | Sales, Cash, Credit, Expenses | **Self-scoped KPIs only** (own shift sales, own cash due, assigned pump/nozzles) |
| **`/pumps`, `/assign`, `/stock`** | Full CRUD + Maintenance + Dips | Full CRUD + Handover + Dips | Read-only shift assignment view (optional) | Read-only own assigned nozzle card |
| **`/sales` Meter Closing** | Full + `Authorized correction` + `Close Day` | Full + `Authorized correction` + `Close Day` | Enter UPI/Card, view readings, confirm cash | Submit own assigned nozzle closing meters only (no override, no Day Close) |
| **`/cash` Cash & Deposits** | Full Drawer + Approvals + Reversals | *Configurable:* Read-only CA settlement summary *(default recommended)* or Blocked (matches prototype) | Full Drawer + 6 actions + Confirm CA deposits | Submit `Record CA Deposit` + view own settlement & deposit status only |
| **`/credit` & `/expenses`** | Full + Reversals | Full | Record Credit Sale/Payment + Cash Expenses | Record Credit Fuel Sale on forecourt only |
| **`/purchases`** | Full + Supplier Payments | Full (view + record deliveries; approve pay optional) | Blocked | Blocked |
| **`/ca` & `/employees`** | Full HR + Payroll + KYC | Attendance & Tasks (no Salary payout) | Blocked | `/me` (`My Profile`) read-only |
| **`/daily-sheet`** | Full Edit + `Sync Live` + `Print` + Lock | Full Edit + `Sync Live` + `Print` | Read-only + `Print Preview` | Blocked |
| **`/reports` & `/analytics`** | Full (incl. CNG) + Export + `Close Day` | Full (incl. CNG) + Export | Daily statement read-only | Blocked |
| **`/reminders`** | Full CRUD | Full CRUD | View + mark assigned complete | View own reminders only |
| **`/tasks`** | Full + `Assign Task` | Full + `Assign Task` | Full + `Assign Task` *(matches prototype)* or own-team only | View + submit `Task Update` for **self-assigned** tasks only |
| **`/upload`** | Full + `Approve` / `Reject` | Upload + review staged errors (`Approve` optional) | Blocked | Blocked |
| **`/settings` & Audit Logs** | Full (incl. Reopen closed shift) | Blocked | Blocked | Blocked |
| **`/more`** | Mobile overflow menu (renders only routes allowed by role) | Same (filtered by role) | Same (filtered by role) | Same (filtered by role) |

### Temporal & Shift-Scoping Rules
* **Browsing vs. Mutating Shifts:** The header `S1/S2/S3` switcher lets users inspect any shift/date, but **historical/closed shifts are strictly read-only** across all roles (except audited `Owner` reopen).
* **CA Multi-Machine Assignment Window:** One `CA` may hold **multiple concurrent `pump_assignment`s** across machines and nozzles (liquid and/or CNG). A `CA` may only submit closing meter readings or credit fuel sales for their **own active assignments** on an open shift—never for another CA's nozzle or after a mid-shift handover has closed their segment.
* **Dashboard Link Hygiene:** KPI cards never render clickable links to routes the active role cannot access (eliminates `"Not available in {Role} view"` dead-ends).

---

## Part 5: Next.js Route Handlers / REST API Surface Design

> Implemented as Next.js App Router Route Handlers under `src/app/api/v1/**/route.ts` delegating to `src/server/services/*` (never query DB directly from Client Components). All mutating financial `POST` endpoints require `Idempotency-Key`; optimistic-locked `PUT`/`PATCH` endpoints check `version` (or `If-Match`) and return `409 Conflict` on mismatch.

```text
# Auth, Session & Shift Lifecycle
POST   /api/v1/auth/login | /logout | /refresh
GET    /api/v1/auth/me                               # role, station_id, assigned employee_id
GET    /api/v1/shifts?date=YYYY-MM-DD                # list shift instances (S1/S2/S3) + statuses
POST   /api/v1/shifts/:id/open                       # open shift + seed opening readings from prev close
POST   /api/v1/shifts/:id/reopen                     # Owner-only audited reopen (requires reason)

# Notifications & Activity
GET    /api/v1/notifications?shift=S2&unread_only=   # unread count + recent activity timeline
PATCH  /api/v1/notifications/:id/read
POST   /api/v1/notifications/mark-all-read

# Forecourt, Master Data & Pumps
GET    /api/v1/stations/current/forecourt?shift=S2&date=YYYY-MM-DD
CRUD   /api/v1/pumps, CRUD /api/v1/tanks, CRUD /api/v1/lube-products, CRUD /api/v1/nfr-products
PATCH  /api/v1/pumps/:pumpId/status                  # active <-> maintenance
PATCH  /api/v1/nozzles/:nozzleId/tank                # remap connected underground tank (liquid only)
POST   /api/v1/assignments                           # assign CA to nozzle or pair (multi-machine allowed; blocks duplicate active CA on same nozzle)
GET    /api/v1/handovers?date=YYYY-MM-DD&shift=S2    # mid-shift handover log & history
POST   /api/v1/handovers                             # ACID mid-shift meter handover

# Stock & Tankers
GET    /api/v1/tanks                                 # list + computed book stock + refill priority
GET    /api/v1/tanks/:tankId?days=14                 # waterfall + deliveries + history
POST   /api/v1/tanks/:tankId/deliveries              # transactional capacity guard + invoice photo
POST   /api/v1/tanks/:tankId/dips                    # record physical dip & compute variation

# Day Sales & Closing Workflow
GET    /api/v1/sales/day?date=YYYY-MM-DD&shift=S2    # 6-step progress + meters + CA split
PUT    /api/v1/sales/meters/bulk                     # update/confirm closing readings (version check)
POST   /api/v1/sales/meters/:readingId/correct       # Owner/Manager authorized audit correction
POST   /api/v1/sales/testing                         # log testing deduction (updates cached testing_qty)
PATCH  /api/v1/sales/ca-settlements/:id              # update UPI / Card split
POST   /api/v1/sales/close-day                       # validates 6-step checklist, locks shift & daily sheet

# Cash Drawer & Deposits
GET    /api/v1/cash/drawer?date=YYYY-MM-DD           # expected drawer formula + note inventory + history
POST   /api/v1/cash/drawer/entries                   # polymorphic: add/withdraw/bank/ca/expense/transfer
POST   /api/v1/cash/drawer/entries/:id/reverse       # compensating reversal entry (no DELETE)
POST   /api/v1/cash/drawer/reconcile                 # physical denomination count -> shortage/excess
POST   /api/v1/cash/ca-deposits                      # CA deposit submission + receipt photo
POST   /api/v1/cash/ca-deposits/:id/confirm          # Cashier confirms -> posts ca_cash (if cash/coins)
POST   /api/v1/cash/ca-deposits/:id/reject           # rejects deposit with reason

# Credit, Expenses, Purchases & HR
CRUD   /api/v1/credit/customers
GET    /api/v1/credit/roll-forward?date=YYYY-MM-DD   # party-wise PREV BAL + PURCHASE - DEPOSIT = BAL
POST   /api/v1/credit/transactions                   # sale | payment (Cash auto-posts to drawer)
POST   /api/v1/credit/transactions/:id/reverse       # compensating reversal entry
CRUD   /api/v1/expenses                              # supports fast inline {particulars, amount} quick-entry
GET/POST /api/v1/suppliers, POST /api/v1/purchases/:id/payments, POST /api/v1/purchases/payments/:id/reverse
CRUD   /api/v1/employees, POST /api/v1/employees/:id/documents, POST /api/v1/employees/:id/salary-payments
PATCH  /api/v1/employees/:id/attendance, POST /api/v1/employees/:id/adjustments

# Daily Sheet, Reports, Analytics & Admin
GET/PUT /api/v1/daily-sheets/:date
POST    /api/v1/daily-sheets/:date/sync-live         # syncs MS, XP95, HSD, CNG (6+ rows), Lubes, NFR & digital totals
GET     /api/v1/daily-sheets/:date/export?format=pdf|csv
GET     /api/v1/reports/daily?date=YYYY-MM-DD&format=json|csv|pdf
GET     /api/v1/analytics?period=7d|30d|60d|custom&fuel=all|ms|xp95|hsd|cng
CRUD    /api/v1/reminders, CRUD /api/v1/tasks, POST /api/v1/tasks/:id/updates
POST    /api/v1/uploads                              # parse & validate CSV/Excel into upload_batch_rows
GET     /api/v1/uploads/:id/rows                     # row-level errors & staged payloads
POST    /api/v1/uploads/:id/approve | /reject
GET/PUT /api/v1/settings
GET     /api/v1/audit-logs?entity_type=&entity_id=   # Owner-only audit trail
```

---

## Part 6: Gap Hardening & Phased Implementation Roadmap

### Critical Production Fixes Over Demo Prototype
1. **Header Date & Shift Rollover:** Eliminate the `1 Jan 1970` epoch fallback; compute `business_date` in `Asia/Kolkata` with explicit `S3 (22:00–06:00)` overnight date binding.
2. **Exact Blueprint & Non-Sequential Nozzle Seed:** Seed all 6 dual-grade pumps (`Pump 1–6`) to the verified `10.11.2025` blueprint tank map, preserve non-sequential `MS 1..4` + `MS 9..20` (`5–8` skipped), and model CNG units dynamically (real register has **6 active rows**: `CNG-1..4` + `CNG-1..2`) via nullable `tank_id` and `fuel_type` enum `('MS','XP95','HSD','CNG')`.
3. **Multi-Machine CA Assignment & Single-Nozzle Close:** Allow one CA to run multiple machines/nozzles concurrently (matching real operations), block only two *different* CAs on the same nozzle, and support `close single meter sale` plus carry-forward `BAL`.
4. **NFR (`COLD DRINKS`) & Owner's 6-Step Day Sales Order:** Include NFR (`WATER`, `COKE - 40`, `COKE - 20`, `BATTERY - 1`, `BATTERY - 5` + extensible SKUs) in V1 Confirmation Page / Daily Sheet, and align the closing sequence to the owner's flowchart: `Stock → Assign CA → Cash Deposit → Close Meters + Testing → Confirm Sales → Generate Report`.
5. **Fast Forecourt Entry & Credit Roll-Forward:** Support lightweight inline `TIME | AMOUNT` cash drops and `PARTICULARS | AMOUNT` expenses (alongside full audit modals), and expose the classic party-wise `PREVIOUS BAL + PURCHASE − DEPOSIT = BALANCE` credit roll-forward view.
6. **Attendance & Payroll Inputs:** Add an Attendance & Advance/Incentive entry drawer on `/ca/:id` and `/employees/:id` (the demo shows computed rows without edit controls).
7. **Financial Immutability, Idempotency & Concurrency:** Enforce append-only ledger tables with compensating reversals, `Idempotency-Key` headers on financial POSTs, optimistic locking (`version`), transactional `SELECT ... FOR UPDATE` on tank deliveries, exact expected-drawer math, and hard-lock enforcement on closed shifts.
8. **Scoped Role Experience:** Restrict `/sales`, `/tasks`, `/reminders`, and Dashboard links per Part 4 so no role hits dead-end `"Not available"` screens or mutates historical/closed shifts.

### Open Items to Confirm With Owner Before Phase 0 Seed
* Exact litre capacities of all 5 underground tanks (especially **`HSD TANK`**, drawn ~2× larger on the `10.11.2025` blueprint).
* Exact physical `pump_id` mapping for each individual nozzle code (`MS 1..4`, `MS 9..20`, `XP 1..4`, `HSD 1..4`) and unit labels for the 2 CNG dispensers (`CNG-1..4` + `CNG-1..2` vs 8).
* Canonical Lube SKU list (deduplicate `Staring oil` twice, clarify `Cng oil` / `CNG 1/3 Ltr` / `Cng`, verify `Break Oil`, `Colant`, `Adon`).
* Close-up photos of the handwritten notebook pages embedded inside the `Day Sales` flowchart PDF (if any extra V1 business rules live in the ink notes).
* Whether `Manager` stays blocked on `/cash` (prototype) or receives read-only CA settlement visibility (recommended in Part 4).

### 6-Phase Build Plan

```mermaid
flowchart LR
    P0["Phase 0: Core Platform, Auth, RBAC & Blueprint Seed"] --> P1["Phase 1: Forecourt, Pumps, CNG, Handovers & Tanks"]
    P1 --> P2["Phase 2: Day Sales, Testing & Cash Drawer"]
    P2 --> P3["Phase 3: Credit Roll-Forward, Purchases & HR/Payroll"]
    P3 --> P4["Phase 4: Daily Sheet (Lubes + NFR), Reports & Analytics"]
    P4 --> P5["Phase 5: Reminders, Tasks, CSV Staging & QA"]
```

| Phase | Scope & Modules | Key Architectural Deliverables |
|---|---|---|
| **Phase 0**<br>Weeks 1–2 | Auth, RBAC, `/settings`, `/more`, Master Data | **Next.js App Router + TypeScript + Tailwind/shadcn scaffold**, Drizzle (`mysql2`) or Prisma + **MySQL 8.4 InnoDB (`utf8mb4`)** schema + `CHECK` constraint migrations + `idempotency_keys` table, Auth session + mandatory service-layer RBAC `AuthContext` (`src/server/auth/`), `AppShell` route group (`(app)/layout.tsx`, incl. role-filtered `/more`), `Asia/Kolkata` business date helper, Indian currency/unit formatters, `fuel_prices` effective-date versioning, **exact `10.11.2025` blueprint Pump/Tank seed**, non-sequential nozzle codes (`MS 1..4`, `MS 9..20`, `XP 1..4`, `HSD 1..4`, `6 CNG rows`), Staff, normalized Lube SKUs & NFR starter SKUs (`WATER`, `COKE`, `BATTERY`). |
| **Phase 1**<br>Weeks 3–4 | `/pumps`, `/pumps/:id`, `/assign`, `/stock`, `/stock/:id` | Interactive Forecourt Grid UI matching blueprint (`FRONT` row `1–3`, rear row `4–6`, plus CNG units), Pump Maintenance lockout, **multi-machine CA assignment** (InnoDB `SELECT ... FOR UPDATE` on `nozzles` + overlap check), **ACID Mid-Shift Handover tx**, Nozzle-to-Tank remapping, transactional Tanker Receipt + Storage upload, Physical Dip reconciliation. |
| **Phase 2**<br>Weeks 5–7 | `/sales`, `/cash`, `/expenses` | Owner's 6-step Day Closing workflow (`Stock → Assign → Cash Deposit → Close Meters/Testing → Confirm → Report`), `close single meter sale`, `Authorized correction` audit log, `fuel_testings` single source of truth, carry-forward `BAL`, Polymorphic `DrawerCashEntryDialog` + quick `TIME &#124; AMOUNT` drops & `PARTICULARS &#124; AMOUNT` expenses, `JSON` denomination lock/override rule, immutable ledger + reversal endpoints, complete Expected Drawer formula, `Idempotency-Key` middleware. |
| **Phase 3**<br>Weeks 8–9 | `/credit`, `/credit/:id`, `/purchases`, `/ca`, `/employees` | Dual-mode Credit Sale/Payment ledger (cash payments auto-posted to drawer + reversals) + printable **party-wise Daily Credit Roll-Forward** view, Limit & Overdue triggers, Supplier partial payments + reversals, Attendance (`UNIQUE (employee_id, date)`) / Advance / Incentive entry + Salary payout + KYC document verification. |
| **Phase 4**<br>Weeks 10–11 | `/daily-sheet`, `/reports`, `/analytics`, `/` Dashboard | Digitized Register (`MS`/`XP95`/`HSD`/`CNG`, canonicalized Lube SKUs, **`COLD DRINKS` / NFR module**, auto-linked digital terminals, `Print Preview` toggle, `Sync Live Data`), A4 PDF/CSV daily statement + 3-signature `Close Day` lock, **indexed MySQL rollup tables (`daily_fuel_rollups`, `daily_ca_rollups`)** updated on Day Close/corrections (incl. CNG), role-scoped Dashboard KPIs with no dead-end links. |
| **Phase 5**<br>Weeks 12–13 | `/reminders`, `/tasks`, `/upload`, Notifications & Testing | Cron-triggered reminder/task Route Handler (`CRON_SECRET` or BullMQ), Daily task photo updates (`task_updates`), CSV/Excel row-level validator (`upload_batch_rows`, `closing < opening` rejection & staging queue), TanStack Query polling / SSE notifications & deposit queue updates, Playwright E2E suite for multi-machine CA assignment, handover, reversal, offline double-submit idempotency, and day close. |
