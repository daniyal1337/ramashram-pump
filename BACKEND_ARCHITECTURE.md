# Ramashram Petrol Pump Manager: Backend Architecture & Build Plan

| | |
|---|---|
| **For** | Backend developer |
| **Status** | Plan, ready to build. Frontend is complete. Backend is not started (only login code exists). |
| **Database** | MySQL on Hostinger |
| **Date** | 23 Dec 2026 |

---

## 0. How to use this document

Read sections 1–5 before writing any code. They explain the station, the decisions already made and the core ideas that every module depends on. Sections 6–9 are the reference: tables, formulas, workflows and APIs. Section 13 is the order to build in.

What already exists in the repo:

| Path | What it is | Use it as |
|---|---|---|
| `src/features/**`, `src/app/**` | All screens, finished. Data lives in browser memory and resets on reload. | What the backend must support |
| `src/store/app-store.ts` | Every write action the UI performs (about 50 actions) | **The list of behaviours the API must implement** |
| `src/data/types.ts` | The data shapes every screen reads | **The shape API responses should return** |
| `src/lib/domain/*.ts` (+ `*.test.ts`) | All calculations: stock, sales, CA settlement, drawer, credit, salary, daily sheet | **Reuse these in the services, don't rewrite them** |
| `prisma/schema.prisma` | First draft of the database (about 50 tables) | Starting point. Section 6.3 lists the changes. |
| `src/server/modules/auth/*`, `src/app/api/auth/*` | Login, sessions, role permissions | Leave as is. It gets wired in last (section 14). |
| `src/server/utils/http.ts`, `errors.ts`, `src/server/db.ts` | Response format, error classes, Prisma client | Use as is |
| `docs/ramashram_fuel_flow_architecture_roadmap.md` | Earlier audit of the prototype and the owner's paper records | Background. **Where it disagrees with this document, this document wins.** |

> The rule for "is the backend right?": **the backend must give the same numbers as the current screens.** The frontend formulas and their tests are the specification.

---

## 1. The system in one page

A management app for one petrol station, **Ramashram Service Station** (Mangolpuri Industrial Area, Delhi). It replaces the paper daily register.

### 1.1 Station facts (confirmed by the owner)

| Item | Value |
|---|---|
| Underground tanks | **5 tanks, 40,000 L each**: MS Tank 1, MS Tank 2, MS Tank 3, XP95 Tank, HSD Tank |
| Pumps (dispensers) | **6 pumps**, each selling **two fuels**. Row 1 (front): pumps 1–3. Row 2 (rear): pumps 4–6. |
| Nozzles | **4 per pump = 24 total**: front pair (nozzles 1 & 2) and back pair (nozzles 3 & 4) |
| CA (Customer Attendant) | **One CA runs one nozzle pair (2 nozzles).** One CA may run more than one pair. |
| Shifts | S1 06:00–14:00 · S2 14:00–22:00 · S3 22:00–06:00 (editable in Settings) |
| Fuels | MS (petrol), XP95 (premium petrol), HSD (diesel). Prices in ₹ per litre, editable. |
| Digital payment channels | **Paytm, Xtra Power, ICICI Pinelabs** (+ "Miscellaneous") |

Which fuel and tank each pump uses (from the stamped site plan; already in `src/data/mock.ts`):

| Pump | Fuel A → tank | Fuel B → tank |
|---|---|---|
| 1 | MS → MS Tank 3 | HSD → HSD Tank |
| 2 | MS → MS Tank 2 | XP95 → XP95 Tank |
| 3 | MS → MS Tank 1 | HSD → HSD Tank |
| 4 | MS → MS Tank 1 | XP95 → XP95 Tank |
| 5 | MS → MS Tank 3 | MS → MS Tank 2 |
| 6 | MS → MS Tank 2 | MS → MS Tank 1 |

The tank feeding a nozzle can be changed in the app (Pump detail screen), so store it on the nozzle, not hard-coded.

### 1.2 Sections (screens) and the backend module behind each

| Screen (route) | What it does | Backend module |
|---|---|---|
| Dashboard `/` | Today's sales, stock, cash, credit, expenses, active CAs/pumps; charts; tank levels; alerts; activity feed | `reports` |
| Stock & Tanks `/stock`, `/stock/:tankId` | 5 tanks: book stock, free capacity, refill priority, tanker receipts, physical dip vs book stock, 14-day history | `stock` |
| Pump Stations `/pumps`, `/pumps/:pumpId` | Forecourt map, pump active/maintenance, nozzle → tank mapping, today's sale per pump | `pumps` |
| Assign CA `/assign` | Assign CA to nozzle pairs per shift; mid-shift **CA change (meter handover)**; cash drop; **CA account closing** | `assignments` |
| Day Sales `/sales` | 6-step day closing: closing meters, CA accounting (UPI/card), testing, cashier accounting, final confirmation | `sales` |
| Cash & Deposits `/cash` | Cash drawer ledger (add, withdraw, bank deposit, expense, transfer), note-wise counting, physical count, CA deposits with cashier confirmation | `cash` |
| Digital Payments `/digital-payments` | Payments by channel (Paytm / Xtra Power / ICICI Pinelabs / Misc) by day or month, CSV | `digital` *(new)* |
| Credit / Udhar `/credit`, `/credit/:id` | Credit customers, vehicles, credit sales, payments, outstanding, status | `credit` |
| Expenses `/expenses` | Expenses by category and payment method, receipts | `expenses` |
| Purchases & Suppliers `/purchases` | Fuel purchase register (from tanker receipts), supplier dues and payments, supplier directory | `purchases` |
| CA Members `/ca`, `/ca/:id` | All CAs: today's sales, cash pending, profile | `employees` |
| Employees & Salary `/employees`, `/employees/:id` | Staff, documents, attendance, salary calculation and payment, **Balance Shortage Register**, **Uniforms** | `employees` |
| Daily Sheet `/daily-sheet` | Digital copy of the paper register (meters, lubes, sales particulars, digital, balance next day). Save, print, CSV. | `daily-sheets` |
| Reports `/reports` | A4 daily statement (5 sections), CSV/PDF, close day | `reports` |
| Sales Analytics `/analytics` | 7/30/60-day trends by fuel, pump, shift, payment method | `reports` |
| Reminders `/reminders` | Scheduled reminders with category, priority and repeat | `reminders` |
| Daily Tasks `/tasks` | Daily checklist, assign tasks, comments and photo proof | `tasks` |
| Upload Data `/upload` | Upload files (register, meter CSV, invoices, documents); check rows; approve or reject | `uploads` |
| Settings `/settings` | Business details, fuel prices, shift times | `settings` |

### 1.3 Users and roles
Owner, Manager and Cashier will log in later. CA may also get a login. **Login is built last** (section 2, rule 1). The permission table is already written in `src/server/modules/auth/rbac.ts`.

---

## 2. Ground rules (already decided)

1. **Auth is built last.** Until then every request runs as one seeded "Owner" user through a single function, `getRequestContext()` (section 4.4). Don't add login checks to new routes. When auth is added, only that function changes.
2. **One station today, `station_id` on every top-level table anyway.** It is cheap now and expensive to add later.
3. **Money and litres are `DECIMAL`, never `FLOAT`/`DOUBLE`.** Money `DECIMAL(14,2)`, rates `DECIMAL(10,2)`, litres and meters `DECIMAL(12,3)`.
4. **Money records are never edited or deleted once posted.** Mistakes are fixed with a reversal entry that points to the original (section 5.7).
5. **Every record belongs to a business date in India time (Asia/Kolkata).** The night shift (22:00–06:00) belongs to the date it **started** on. Store timestamps in UTC.
6. **Business logic lives in services, not routes, and never in the database.** No triggers, stored procedures or MySQL events. Hostinger shared plans restrict them, and they are hard to test and migrate.
7. **Reuse `src/lib/domain`.** Services import these functions so screen and server can never disagree.
8. **Every write that touches more than one table runs in one database transaction.**
9. **API responses use the shapes in `src/data/types.ts`** as closely as possible, so the frontend switches over with small changes.

---

## 3. Hosting on Hostinger and the tech stack

### 3.1 Stack

| Layer | Choice | Notes |
|---|---|---|
| API | **Next.js Route Handlers** in the same repo (`src/app/api/v1/**/route.ts`) | One deploy, one codebase, shares types and domain code with the UI |
| ORM | **Prisma 7** with `@prisma/adapter-mariadb` | Already set up (`src/server/db.ts`). The adapter works with both MySQL and MariaDB. |
| Validation | **Zod** | One `<module>.schema.ts` per module |
| Database | **MySQL on Hostinger** | See 3.2 |
| Files | Private disk folder or object storage, behind one storage service | See 3.3 |
| Scheduled jobs | Hostinger cron calling a protected API route | See section 11 |
| Tests | Vitest (already set up) + a local MySQL for service tests | See section 12 |

### 3.2 Hostinger MySQL: what to know

- **Create the database** in hPanel → Databases → MySQL Databases. Put the connection string in `.env.local` / the server environment:
  `DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/DBNAME"`
- **Check the engine first.** Run `SELECT VERSION();` in phpMyAdmin. Many Hostinger plans run **MariaDB** under the MySQL name. Support **MySQL 8.0.16+ or MariaDB 10.6+**. On both, `CHECK` constraints are enforced, `JSON` columns work and `SELECT … FOR UPDATE` works.
- **Collation:** use `utf8mb4` with `utf8mb4_unicode_ci`. Don't use `utf8mb4_0900_ai_ci`, which MariaDB doesn't have.
- **Develop and run migrations against a local MySQL (or Docker), not Hostinger.** `prisma migrate dev` needs to create a temporary "shadow" database, which shared hosting doesn't allow. On Hostinger run only `npm run db:deploy` (`prisma migrate deploy`).
- **Remote access:** if the app server isn't on the same Hostinger account, allow its IP in hPanel → Databases → Remote MySQL. If the app is on the same server, the host is usually `localhost`.
- **Connection limits:** shared plans cap connections per database user. Keep the pool small (`connectionLimit` 5 in `src/server/db-config.ts`) and keep one Prisma client per process (`getDb()` already does this).
- **Time zone:** don't rely on the server time zone. Store `DATETIME(3)` in UTC. Work out the business date in code with `Asia/Kolkata` (section 5.1).
- **App hosting:** the Next.js app needs Node.js. Use a Hostinger plan that runs Node.js web apps, or a Hostinger VPS. Keep the app and the database in the same data centre.
- **Backups:** turn on hPanel automatic backups, and also run a nightly `mysqldump` to off-site storage (section 11). Financial data needs its own copy.

### 3.3 File uploads
Files: tanker invoice photos, expense receipts, deposit slips, handover pump photos, employee documents (KYC), task photos, uploaded registers and CSVs.

- One service, `src/server/lib/storage.ts`, with `save(file) → { key, size, mime }`, `read(key)` and `remove(key)`. The database stores only the **key**, never the file.
- Start with a **private folder outside `public/`** on the app server, served through `GET /api/v1/files/:key`. Move to object storage later (Hostinger object storage, S3, R2) by changing only this service.
- Rules: up to **5 MB**; JPG, PNG, WEBP, PDF; CSV and XLSX only for uploads. Check the real file type, not only the extension.
- `src/lib/files.ts` already holds the frontend's file rules. Keep them the same.

---

## 4. Architecture

### 4.1 Overview

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js pages<br/>src/features/*"]
        Store["Zustand store<br/>(becomes an API client + cache)"]
    end
    subgraph Server["Next.js server (Node.js)"]
        Routes["Route handlers<br/>/api/v1/**"]
        Ctx["getRequestContext()<br/>(seeded owner now, session later)"]
        Services["Module services<br/>src/server/modules/*"]
        Domain["Shared formulas<br/>src/lib/domain/*"]
        Lib["Server lib: money, business date,<br/>ledger, audit, activity, storage, idempotency"]
    end
    DB[("MySQL / MariaDB<br/>on Hostinger")]
    Files[("File storage")]
    Cron["Hostinger cron"]

    UI --> Store --> Routes
    Routes --> Ctx
    Routes --> Services
    Services --> Domain
    Services --> Lib
    Services --> DB
    Lib --> Files
    Cron --> Routes
```

### 4.2 Folder structure (follows `src/server/README.md`)

```text
src/app/api/v1/
  <module>/route.ts                 GET list, POST create
  <module>/[id]/route.ts            GET one, PATCH update
  <module>/[id]/<action>/route.ts   POST action (confirm, reverse, close…)
src/server/
  context.ts                        getRequestContext()  ← the one place auth plugs in
  db.ts                             getDb()  (exists)
  utils/                            http.ts, errors.ts  (exist)
  lib/
    money.ts                        Decimal helpers, round2, toNumber
    business-date.ts                IST business date, current shift, night-shift rule
    ledger.ts                       postDrawerEntry(), reverseDrawerEntry()
    audit.ts                        writeAudit(tx, …)
    activity.ts                     logActivity(tx, kind, text, link)
    idempotency.ts                  withIdempotency(ctx, endpoint, key, fn)
    storage.ts                      save/read/remove files
    locks.ts                        lockRow(tx, table, id)  (SELECT … FOR UPDATE)
  modules/<module>/
    <module>.schema.ts              Zod input schemas
    <module>.service.ts             Business logic (takes ctx + tx)
    <module>.mapper.ts              DB row → API shape (types.ts)
    <module>.service.test.ts
```

### 4.3 How a request flows
`route.ts` → `getRequestContext()` → Zod `parse` → `service(ctx, input)` → `getDb().$transaction(tx => …)` → mapper → `jsonOk` / `jsonCreated`. Any error goes to `handleApiError`.

- **Routes contain no business logic.** They only read the context, validate, call one service function and return the result.
- **Services** take `(ctx, input)`, open a transaction for writes and pass `tx` to helpers.
- **Mappers** turn Prisma `Decimal` into plain numbers and rows into `types.ts` shapes.

### 4.4 Request context (the auth seam)

```ts
// src/server/context.ts
export interface RequestContext {
  stationId: string;
  userId: string;        // seeded owner user for now
  actorName: string;     // shown in "by" columns, e.g. "Owner"
  role: "OWNER" | "MANAGER" | "CASHIER" | "CA";
  employeeId: string | null;
}

export async function getRequestContext(req: Request): Promise<RequestContext> {
  // NOW: return the seeded station + seeded owner user (cache after first lookup).
  // LATER (auth milestone): read the session → AuthContext, throw 401 if missing.
}
```

Every service function takes `ctx` as its first argument. Every query filters by `ctx.stationId`. Every "created by" column uses `ctx.userId`. Nothing else changes when auth arrives.

### 4.5 Response and error format (already in `src/server/utils/http.ts`)

```json
{ "ok": true,  "data": { } }
{ "ok": false, "error": "Human readable message", "code": "VALIDATION_ERROR", "details": { } }
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Zod failed, or a business rule failed (e.g. "closing below opening") |
| 404 | `NOT_FOUND` | Record missing or belongs to another station |
| 409 | `CONFLICT` | Stale `version`, duplicate, day already closed, deposit already confirmed |
| 423 | `DAY_LOCKED` *(add)* | Writing to a closed business day |
| 401/403 | `UNAUTHORIZED` / `FORBIDDEN` | Only after auth is built |
| 500 | `INTERNAL_ERROR` | Anything unexpected (log it) |

Business-rule errors must carry the **same message text the store returns today** (e.g. `"Pump 3 front pair has Rakesh Bisht. Change CA using meter handover."`), because the screens show those messages.

### 4.6 Data formats in JSON
- Money: number with 2 decimals (`1234.5`). Litres and meters: number with up to 3 decimals. Do the maths with Prisma `Decimal`; convert to a number only in the mapper.
- Dates: business date `"YYYY-MM-DD"`. Timestamps: ISO UTC (`"2026-12-23T08:30:00.000Z"`). The UI formats for IST.
- Shift: number `1 | 2 | 3`.
- Master-data IDs follow what the frontend uses today. Tanks by code (`ms1`, `ms2`, `ms3`, `xp95`, `hsd`), pumps by number (`1`–`6`), nozzles by code (`P1-N1` … `P6-N4`). Everything else uses its database id (cuid).

### 4.7 Safety for money writes
- **Transactions:** `getDb().$transaction(async (tx) => { … })` for every multi-table write.
- **Row locks:** in handover, meter closing, deposit confirm and day close, lock the parent row first with `SELECT id FROM <table> WHERE id = ? FOR UPDATE` (via `tx.$queryRaw`), then re-check the rule, then write. This stops two cashiers confirming the same deposit, or two people closing the same meter at once.
- **Optimistic versions:** editable rows (`nozzle_shift_readings`, `daily_sheets`, `business_days`) have a `version` column. The client sends the version it saw; update `WHERE id = ? AND version = ?`; if 0 rows change, return 409.
- **Idempotency:** money `POST`s (deposits, drawer entries, credit transactions, expenses, supplier and salary payments, tanker receipts, account closings) accept an `Idempotency-Key` header. Store the response in `idempotency_keys`; a repeat with the same key returns the stored response. Forecourt mobile networks drop requests and users tap twice.
- **Day lock:** any write dated to a `CLOSED` business day is refused with 423, except the audited reopen.

---

## 5. Core concepts (read before the tables)

### 5.1 Business day and shifts
- `business_days`: one row per date (`OPEN` / `CLOSED`).
- `shift_instances`: three rows per business day (S1, S2, S3), created when the day opens.
- **Night-shift rule:** a timestamp between 00:00 and 06:00 IST belongs to **S3 of the previous date**. Put this in `business-date.ts`: `toBusinessSlot(utcTimestamp) → { businessDate, shift }`. Use it everywhere; never work it out inline.
- Shift times come from `shift_definitions` (editable in Settings), not hard-coded.

### 5.2 The day's workflow (owner's 6 steps; the progress bar on Day Sales)

```mermaid
flowchart LR
  A["1. Add stock<br/>+ day's fuel rates"] --> B["2. Assign CA<br/>to nozzle pairs"]
  B --> C["3. Cash deposits<br/>during shift"]
  C --> D["4. Closing sale per meter<br/>+ testing, CA accounting,<br/>cashier accounting"]
  D --> E["5. Confirm sales<br/>(all checks pass)"]
  E --> F["6. Generate report<br/>= Close day"]
```

### 5.3 The meter chain
Every nozzle has a running meter (totaliser). Readings must link with no gaps:

- **Shift opening = previous shift's closing** (S1 → S2 → S3 → next day's S1).
- **After a mid-shift CA change, the incoming CA's opening = the outgoing CA's closing.**
- **Closing can never be below opening.**
- Changing a closing reading moves the next shift's opening to match. If the next shift's closing is now below that, it is cleared and marked unconfirmed (see `setClosing` and `correctReading` in the store).

### 5.4 Meter segments: how sales are credited to a CA (key concept)
A shift on one nozzle can be worked by more than one CA (because of handovers). So sales are recorded per **segment**: one continuous stretch of one nozzle under one CA.

```text
Nozzle P1-N1, Shift 2:
  opening 10,000.000 ── CA Rakesh ── 10,420.500 (handover at 17:30) ── CA Suresh ── 10,980.250 closing
  Segment 1: Rakesh, 10,000.000 → 10,420.500  = 420.500 L
  Segment 2: Suresh, 10,420.500 → 10,980.250  = 559.750 L
```

- `nozzle_shift_readings` holds the shift-level view: first opening, last closing, confirmed. One row per nozzle per shift.
- `meter_segments` holds who sold what: CA, assignment, opening, closing, testing, rate, litres, amount.
- When a CA is assigned, an open segment starts for each of the pair's 2 nozzles. A handover **closes** the outgoing segments and **opens** new ones for the incoming CA. Entering the shift closing reading closes the last open segment.
- CA sales, CA cash due, shortage and the CA performance chart are all sums over `meter_segments`.

### 5.5 Fuel testing
Testing = fuel dispensed to check the pump's accuracy, not sold. It has two kinds (`types.ts → TestingKind`):
- `TANK`: poured back into the tank.
- `CUSTOMER`: measured into a customer's can.

**Net litres sold = (closing − opening) − testing.** Testing is entered per nozzle and per shift (Day Sales → Testing) and charged to the CA who ran that segment. A CA's testing can't be more than the segment's litres.

> ⚠ **Open question (section 15, Q1):** the current stock formula subtracts *all* testing from the tank (`closingBookStock` in `src/lib/domain/calc.ts`), so book stock = opening + received − gross metered. If tank-testing fuel really goes back into the tank, it should not be subtracted. Build the current behaviour first (so numbers match the screens) and keep it in one function, so it's a one-line change once the owner answers.

### 5.6 How cash moves

```mermaid
flowchart LR
  CA["CA on forecourt"] -- "cash drop / deposit<br/>(PENDING)" --> Q["CA deposits queue"]
  Q -- "cashier confirms" --> D[("Cash drawer ledger")]
  CA -- "balance cash at<br/>account closing" --> D
  CC["Credit customer"] -- "cash payment" --> D
  D -- "cash expense" --> X["Expenses"]
  D -- "bank deposit / withdraw / transfer" --> B["Out of drawer"]
  CA -. "UPI / card / Paytm / Xtra Power / Pinelabs" .-> DP["Digital payments"]
  CA -. "udhar (credit sale)" .-> CR["Credit ledger"]
```

- `cash_drawer_entries` is **the** ledger. The expected drawer balance is the sum of its entries.
- A CA deposit goes into the drawer **only when confirmed**, and only if it is cash or cash + coins. "Bank Transfer" deposits never touch the drawer.
- A cash expense, a credit customer's cash payment, CA balance cash and a cash salary each **post a drawer entry in the same transaction** as their own record. Every drawer entry stores `source_ref_type` / `source_ref_id` pointing back to that record.
- Note counts (₹500 … ₹1) are stored as JSON on the entry. If note counts are given, their total **must equal** the amount (`denominationTotal` in `calc.ts`).

### 5.7 Corrections and reversals
- Money records never change once posted: drawer entries, confirmed deposits, credit transactions, supplier payments, salary payments, tanker receipts, account closings.
- To undo one, post a **reversal** row with `reverses_<x>_id` → original, the opposite effect and a required `reason`, and write an `audit_logs` row.
- Meter readings *can* be corrected, but only through the correction endpoint (reason required). It writes `meter_corrections` and `audit_logs`.
- The UI currently "deletes" digital payments, shortage entries and uniforms. On the server these become soft deletes (`deleted_at`, `deleted_by`, `delete_reason`) and are excluded from totals.

### 5.8 Fuel price snapshot
`fuel_prices` keeps every price change (`effective_from`). When a segment, testing entry or credit sale is created, **copy the current rate onto that row.** Past days never change when the price changes.

---

## 6. Database design

### 6.1 Conventions
- Table names `snake_case` plural; Prisma models `PascalCase` with `@@map`. Column names `snake_case` via `@map` (as the current schema does).
- Primary key `id VARCHAR(64)` cuid (as now). Master data also has a stable `code`.
- Every top-level table has `station_id`, `created_at DATETIME(3)` and, where editable, `updated_at`.
- Business-dated tables have `business_date DATE` (+ `shift_instance_id` when shift-specific) and an index on `(station_id, business_date)`.
- "Who did it" columns: `created_by_id` → `users.id` (the seeded owner until auth).
- Prisma can't create `CHECK` constraints. Add them as raw SQL in the migration file (6.6).
- Enums: Prisma enums (stored as MySQL `ENUM`). Use a lookup table only for lists the owner edits (expense categories).

### 6.2 All tables by group
Legend: **Keep** = as in the current `schema.prisma` · **Change** = keep with the edits in 6.3 · **New** = add · **Drop** = remove for V1.

| Group | Table | Status | Purpose |
|---|---|---|---|
| Station & config | `stations` | Keep | Business info (name, address, GSTIN, dealer code, oil company) |
| | `shift_definitions` | Keep | S1/S2/S3 names and times |
| | `fuel_prices` | Keep | Price history per fuel |
| | `expense_categories` | **New** | Editable list (8 defaults) |
| | `users`, `sessions` | Keep | Seeded owner now; real logins later |
| | `idempotency_keys` | Keep | Repeat-request protection |
| Days & shifts | `business_days` | **New** | One row per date: OPEN/CLOSED, closing info |
| | `shift_instances` | Change | 3 per day |
| Forecourt | `tanks` | Change | 5 tanks |
| | `tank_daily_stock` | **New** | One row per tank per day: opening, received, sold, testing, closing, dip (history and next-day opening) |
| | `tank_dips` | Keep | Each physical dip reading |
| | `pumps` | Keep | 6 pumps, status |
| | `nozzles` | Change | 24 nozzles, fuel, pair side, connected tank |
| Assignments & meters | `pump_assignments` | **Change (important)** | CA ↔ **nozzle pair** (pump + side) for a shift, with time window |
| | `ca_handovers` | Change | Mid-shift CA change header |
| | `nozzle_shift_readings` | Change | Shift-level opening/closing/confirmed per nozzle |
| | `meter_segments` | **New (important)** | Per-CA stretch of a nozzle; source of CA sales |
| | `meter_corrections` | Keep | Authorised reading changes |
| | `fuel_testings` | Change | Testing entries (kind, CA, segment) |
| Cash | `cash_drawer_entries` | Change | Drawer ledger |
| | `cash_counts` | **New** | Physical cash count per day (+ note counts) |
| | `ca_deposits` | Change | CA cash deposits / cash drops, PENDING → CONFIRMED / REJECTED |
| | `ca_shift_collections` | **Change (rename of `ca_shift_settlements`)** | UPI / card declared per CA per shift (Day Sales tab 2) |
| | `ca_account_closings` | **New** | The CA account settlement sheet (BA/CA account, shortage) |
| Digital | `digital_payments` | **New** | Each digital receipt by channel |
| Stock purchases | `suppliers` | Keep | Fuel and service suppliers |
| | `fuel_deliveries` | Keep | Tanker receipts = purchase register |
| | `supplier_payments` | Keep | Payments against deliveries |
| Credit | `credit_customers` | Keep | Udhar accounts |
| | `vehicles` | Keep | Customer vehicles |
| | `credit_transactions` | Change | Sales, payments, reversals |
| Expenses | `expenses` | Change | All expenses |
| People | `employees` | Change | All staff incl. CAs |
| | `employee_documents` | Keep | KYC and other documents |
| | `attendance_records` | Keep | Per employee per date |
| | `payroll_adjustments` | Keep | Incentive, bonus, advance, deduction per month |
| | `salary_payments` | Change | Salary paid |
| | `shortage_entries` | **New** | Balance shortage register |
| | `uniform_records` | **New** | Uniforms given (paid or deducted) |
| Daily sheet | `daily_sheets` | Change | Saved register per date |
| | `lube_products`, `lube_daily_sales` | Keep | 36 lube items, daily opening/closing |
| | `nfr_products`, `nfr_daily_sales` | Keep | Cold drinks / water / battery water (owner's register; screen to follow) |
| | `daily_digital_terminals` | **Drop** | Covered by `digital_payments` + sheet JSON |
| | `daily_fuel_rollups`, `daily_ca_rollups` | **Drop for V1** | One station is small (24 nozzles × 3 shifts × 365 days ≈ 26k rows a year). Query directly; add summary tables only if a report gets slow. |
| Admin | `reminders` | Change | Reminders with repeat |
| | `daily_tasks`, `task_updates` | Keep | Tasks, comments, photos |
| | `upload_batches`, `upload_batch_rows` | Change | Uploads and parsed rows |
| | `activity_log` | **New** | Activity feed on the dashboard |
| | `audit_logs` | Keep | Before/after record of sensitive changes |
| | `notifications` | **Defer** | Alerts are calculated live (section 10.3). Add when push/WhatsApp is wanted. |

### 6.3 Table details: new and changed tables
Columns not listed for a "Change" table stay as in the current schema.

#### `business_days` (new)
| Column | Type | Notes |
|---|---|---|
| id | VARCHAR(64) PK | |
| station_id | FK stations | |
| business_date | DATE | `UNIQUE(station_id, business_date)` |
| status | ENUM(OPEN, CLOSED) | |
| opened_at | DATETIME(3) | |
| closed_at, closed_by_id | DATETIME(3) NULL, FK users NULL | Set by close day |
| reopened_at, reopened_by_id, reopen_reason | NULL | Audited reopen (owner only, later) |
| version | INT | Optimistic lock |

#### `shift_instances` (change)
- Add `business_day_id` FK.
- Snapshot `start_time` / `end_time` from `shift_definitions` when created.
- `status` follows the day for V1 (OPEN until the day closes). Per-shift closing can come later.

#### `tanks` (change)
- `code` (`ms1`, `ms2`, `ms3`, `xp95`, `hsd`) is the public id.
- Keep `capacity_litres` (40,000) and `min_alert_litres` (Refill priority "Min alert"; edited on the stock screen).
- **Add** `avg_daily_litres DECIMAL(12,2)` (days-of-stock). Later this can be calculated from the last 14 days.
- **Remove** `opening_stock_litres` as a live value. Today's opening comes from `tank_daily_stock` (yesterday's closing). Keep one `initial_stock_litres` used only for the very first day.
- No `current_stock` column, ever. Stock is always calculated (section 7).

#### `tank_daily_stock` (new)
| Column | Type | Notes |
|---|---|---|
| tank_id, business_date | FK, DATE | `UNIQUE(tank_id, business_date)` |
| opening_litres | DECIMAL(12,2) | = previous day's `closing_litres` (or initial stock) |
| received_litres | DECIMAL(12,2) | Sum of that day's deliveries |
| sold_litres | DECIMAL(12,3) | Net litres from segments of nozzles fed by this tank |
| testing_litres | DECIMAL(12,3) | |
| closing_litres | DECIMAL(12,2) | Book stock at close |
| dip_litres, variation_litres | DECIMAL NULL | Last dip of the day and physical − book |

Rows are written **at day close** (and recalculated if the day is reopened). Today's figures are calculated live. The "Daily Stock History" table on the tank screen reads this table.

#### `nozzles` (change)
| Column | Notes |
|---|---|
| code | `P1-N1` … `P6-N4`, the public id (`UNIQUE(station_id, code)`) |
| display_code | The register's printed name (`MS 1`, `XP 2`, `HSD 3` …). See open question Q4 about MS 5–8. |
| pump_id, number (1–4), side (FRONT = nozzles 1–2, BACK = 3–4), fuel_type | |
| tank_id | Connected tank (editable). **Copied onto every segment**, so history keeps the tank used at that time. |

#### `pump_assignments` (change: assign per nozzle pair)
The owner's rule is one CA per pair, so assign by pair, not by single nozzle:

| Column | Type | Notes |
|---|---|---|
| id | PK | |
| shift_instance_id | FK | |
| pump_id | FK | |
| side | ENUM(FRONT, BACK) | The pair |
| ca_id | FK employees | Must be role CA, status ACTIVE |
| start_time, end_time | CHAR(5) "HH:MM" | As entered in the UI (end is planned) |
| status | ENUM(ACTIVE, HANDED_OVER, COMPLETED, CANCELLED) | |
| ended_at | DATETIME(3) NULL | Set at handover or day close |
| handover_out_id | FK ca_handovers NULL | The handover that ended it |

- Rule: **at most one ACTIVE assignment per (shift_instance, pump, side).** Check in the service with a lock. For a hard guarantee, add a generated column `active_key = IF(status='ACTIVE', CONCAT(shift_instance_id,':',pump_id,':',side), NULL)` with a UNIQUE index, as raw SQL.
- A CA **may** have several ACTIVE assignments (several pairs or pumps) at once.
- A pump in MAINTENANCE can't receive new assignments.

#### `ca_handovers` (change)
Keep `outgoing_ca_id`, `incoming_ca_id`, `handover_at`, `note`, `total_qty`, `total_amount`, `created_by_id`. Then:
- Replace `assignment_id` with `outgoing_assignment_id` and `incoming_assignment_id`.
- Add `pump_id`, `side`, `handover_time CHAR(5)` and `photo_key`.
- Remove `reading_snapshots` JSON. The per-nozzle readings are the closed `meter_segments` (`closed_by_handover_id`).

#### `nozzle_shift_readings` (change)
- One row per nozzle per shift: `UNIQUE(shift_instance_id, nozzle_id)`. Drop `assignment_id` from it.
- `opening_meter` (from the chain), `closing_meter` NULL until entered, `is_confirmed`, `confirmed_by_id`, `confirmed_at` and `version`.
- `testing_qty` becomes a calculated value (sum of `fuel_testings`). Remove the stored copy, or keep it as a cache updated in the same transaction. Pick one and never let them differ.

#### `meter_segments` (new)
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| shift_instance_id, nozzle_id, assignment_id, ca_id | FKs | |
| tank_id | FK | Snapshot of the nozzle's tank |
| fuel_type, rate | ENUM, DECIMAL(10,2) | Snapshot of price |
| opening_meter | DECIMAL(12,3) | |
| closing_meter | DECIMAL(12,3) NULL | NULL = segment still open |
| testing_qty | DECIMAL(10,3) | Testing charged to this segment |
| net_qty, amount | DECIMAL | Filled when closed: `netSale`, `saleValue` |
| closed_by | ENUM(HANDOVER, SHIFT_CLOSE) NULL | |
| closed_by_handover_id | FK NULL | |
| CHECK | | `closing_meter IS NULL OR closing_meter >= opening_meter` |

At most one open segment per (shift_instance, nozzle). Enforce with a lock on the nozzle reading row.

#### `fuel_testings` (change)
Add `kind ENUM(TANK, CUSTOMER)`, `ca_id`, `segment_id` (filled when known) and `qty DECIMAL(10,3)` with `CHECK (qty > 0)`. Keep `reason`, `authorized_by` (use the name string from the form for now: `authorized_by_name`) and `created_at`. Make `reading_id` → `nozzle_shift_reading_id`.

#### `cash_drawer_entries` (change)
- `entry_type` ENUM: `OPENING, CA_CASH, CASH_ADDED, WITHDRAWN, BANK_DEPOSIT, CASH_EXPENSE, CREDIT_CASH_PAYMENT, SALARY_CASH, TRANSFER_OUT, REVERSAL`.
  The UI's type names map to these: `opening, ca-cash, add, withdraw, bank-deposit, expense, transfer`. A credit customer's cash payment shows as "add" in the UI.
- Sign rule (in `ledger.ts`, not stored): **+** OPENING, CA_CASH, CASH_ADDED, CREDIT_CASH_PAYMENT; **−** WITHDRAWN, BANK_DEPOSIT, CASH_EXPENSE, SALARY_CASH, TRANSFER_OUT; REVERSAL = the opposite of the original.
- `amount > 0` (CHECK); `denominations JSON NULL`; `source_ref_type/id`; `reverses_entry_id UNIQUE`; `by_name`; `business_date`; `shift_instance_id NULL`; `occurred_at`.

#### `cash_counts` (new)
`id, station_id, business_date, counted_at, amount DECIMAL(14,2), denominations JSON, expected_amount DECIMAL(14,2)` (snapshot) and `difference` (snapshot), plus `counted_by_id`. The latest count of the day is the one used. Close day needs one.

#### `ca_deposits` (change)
- Keep, plus: `deposit_type ENUM(CASH, CASH_COINS, BANK_TRANSFER)`, `source ENUM(DEPOSIT, CASH_DROP)` (the cash drop panel creates already-confirmed deposits), `cashier_name`, `attachment_key`, `confirmed_by_id`.
- `REJECTED` needs `reject_reason`.
- Confirming locks the row and posts a `CA_CASH` drawer entry if the type isn't BANK_TRANSFER.

#### `ca_shift_collections` (rename of `ca_shift_settlements`)
`UNIQUE(shift_instance_id, ca_id)`; `upi_amount`, `card_amount`, `version`. These are the UPI/card figures typed into Day Sales → "CA Sales & Accounting". Drop `credit_amount` (credit comes from `credit_transactions`) and the carry-balance columns for V1.

#### `ca_account_closings` (new): the CA settlement sheet
Created by "Close account" for one assignment (today the UI offers it after a handover; the backend allows it for any ended assignment).

| Column | Type | Notes |
|---|---|---|
| id | PK | |
| assignment_id | FK, UNIQUE | One closing per assignment |
| handover_id | FK NULL | |
| ca_id, shift_instance_id | FKs | |
| account_type | ENUM(BA, CA) | BA = Basic Account (fuel only); CA = Cashier Account (fuel + lubes + credit + NFR) |
| cash_deposit | DECIMAL(14,2) | Cash already deposited in the shift (pre-filled from deposits) |
| digital_total | DECIMAL(14,2) | + `digital_by_channel JSON` {paytm, xtraPower, pinelabs, misc} |
| cash_payable | DECIMAL(14,2) | Balance cash handed over now + `denominations JSON` |
| lubricant_sales, credit_recovery, credit_sales, nfr_puc, nfr_store | DECIMAL(14,2) | Cashier Account only (0 for BA) |
| total_litres, sales_amount, total_due, received, shortage | DECIMAL | Results from `computeSettlement` (positive shortage = CA short; negative = excess) |
| closed_at, closed_by_id | | |
| reverses_closing_id | NULL | Fixes go through a reversal |

Child records are created in the same transaction: `fuel_testings` rows (settlement testing), `credit_transactions` (udhar lines), `digital_payments` (extra digital), one `cash_drawer_entries` (CA_CASH for `cash_payable`) and one `shortage_entries` row.

#### `digital_payments` (new)
| Column | Type | Notes |
|---|---|---|
| id, station_id | | |
| business_date, time | DATE, CHAR(5) | |
| channel | ENUM(PAYTM, XTRA_POWER, ICICI_PINELABS, MISC) | |
| amount | DECIMAL(14,2) > 0 | |
| shift_instance_id, ca_id | NULL | |
| reference, note | VARCHAR | |
| source | ENUM(MANUAL, ACCOUNT_CLOSING) + `account_closing_id` NULL | |
| deleted_at, deleted_by_id, delete_reason | NULL | Soft delete |

#### `credit_transactions` (change)
- `tx_type ENUM(SALE, PAYMENT, REVERSAL)` (UI: `purchase` = SALE).
- `payment_method ENUM(CASH, CASH_VIA_CA, UPI, NEFT, IMPS, CHEQUE)`. Only **CASH** posts a drawer entry. **CASH_VIA_CA** (recovered by a CA at the pump) reaches the drawer through the CA's balance cash, so it must not post a second time.
- Add `account_closing_id` NULL.

#### `expenses` (change)
`category_id` → `expense_categories`; `method ENUM(CASH, UPI, BANK, CARD)`; `attachment_key`; `drawer_entry_id` NULL (set when CASH); `salary_payment_id` NULL; `reverses_expense_id` NULL.

#### `employees` (change)
- Keep, plus `reference VARCHAR(255)` (person who vouches) and `photo_key`.
- `emp_code` is generated `RSS-CA-1xx` / `RSS-EM-1xx` (see `addEmployee`).
- **Don't store** running totals (`daysPresent`, `advance`, `deductions`, `incentives`, `bonus`). Calculate them per month from `attendance_records`, `payroll_adjustments`, `shortage_entries` and `uniform_records` (section 7.6).

#### `salary_payments` (change)
Add `denominations JSON` and `expense_id` (cash salary also creates an "Employee expenses" expense; see `paySalary`). Add `breakdown JSON`, a snapshot of gross, days present, incentives, bonus, advance, deductions and net at payment time.

#### `shortage_entries` (new)
`id, station_id, employee_id, business_date, amount DECIMAL(12,2)` (+ shortage / − excess), `source ENUM(SETTLEMENT, MANUAL)`, `account_closing_id NULL`, `note` and soft-delete columns. Positive amounts count as salary deductions in that month.

#### `uniform_records` (new)
`id, employee_id, date, item, qty INT, amount DECIMAL(12,2), mode ENUM(PAID, DEDUCTED), note` and soft-delete columns. DEDUCTED counts as a salary deduction in that month.

#### `daily_sheets` (change)
- Keep `UNIQUE(station_id, business_date)`, `locked`, `version`.
- **Add** `manager_name`, `data JSON` (the full editable sheet as in `DailySheetData`: manual particulars, bank lines, lubes grid, notes) and `source ENUM(LIVE, BLANK)`.
- **Add** calculated totals for reports: `gross_total`, `digital_total`, `bal_next_sm`, `lubes_total`.
- The live parts (meters, rates, stock, supply, digital) are rebuilt from the database each time. Only manual cells are saved in `data`.
- Locked at day close.

#### `reminders` (change)
Add `assignee_label` (the UI's free-text "Assign To"), `completed_at` and `parent_reminder_id` (repeat chain). The category is one of the 11 UI categories.

#### `upload_batches` (change)
- Add `kind ENUM(EXCEL, CSV, PDF, IMAGE)`, `file_key`, `rows_count`, `error`.
- Status ENUM: `PROCESSING, REVIEW, IMPORTED, FAILED, DUPLICATE` (the UI's statuses).
- Add `file_hash CHAR(64)` with `UNIQUE(station_id, file_hash)` to detect duplicates.

#### `activity_log` (new)
`id, station_id, occurred_at, kind ENUM(stock, assign, deposit, shift, credit, expense, reading, task, system), text VARCHAR(500), link_path, actor_id`. Every service that the store currently calls `log()` from writes one row in the same transaction.

### 6.4 Core relationships

```mermaid
erDiagram
    BUSINESS_DAYS ||--|{ SHIFT_INSTANCES : has
    TANKS ||--o{ NOZZLES : feeds
    PUMPS ||--|{ NOZZLES : has
    SHIFT_INSTANCES ||--o{ PUMP_ASSIGNMENTS : schedules
    EMPLOYEES ||--o{ PUMP_ASSIGNMENTS : works
    PUMP_ASSIGNMENTS ||--o{ METER_SEGMENTS : produces
    NOZZLES ||--o{ NOZZLE_SHIFT_READINGS : read_each_shift
    NOZZLES ||--o{ METER_SEGMENTS : split_by_ca
    CA_HANDOVERS ||--o{ METER_SEGMENTS : closes
    METER_SEGMENTS ||--o{ FUEL_TESTINGS : charged
    PUMP_ASSIGNMENTS ||--o| CA_ACCOUNT_CLOSINGS : settled_by
    CA_ACCOUNT_CLOSINGS ||--o{ CREDIT_TRANSACTIONS : udhar_lines
    CA_ACCOUNT_CLOSINGS ||--o{ DIGITAL_PAYMENTS : digital
    CA_ACCOUNT_CLOSINGS ||--o| SHORTAGE_ENTRIES : shortage
    CA_DEPOSITS ||--o| CASH_DRAWER_ENTRIES : on_confirm
    TANKS ||--o{ FUEL_DELIVERIES : receives
    SUPPLIERS ||--o{ FUEL_DELIVERIES : supplies
    FUEL_DELIVERIES ||--o{ SUPPLIER_PAYMENTS : paid_by
    TANKS ||--o{ TANK_DAILY_STOCK : history
    CREDIT_CUSTOMERS ||--o{ CREDIT_TRANSACTIONS : ledger
    CREDIT_CUSTOMERS ||--o{ VEHICLES : owns
    EMPLOYEES ||--o{ SHORTAGE_ENTRIES : owes
    EMPLOYEES ||--o{ UNIFORM_RECORDS : issued
    EMPLOYEES ||--o{ SALARY_PAYMENTS : paid
    BUSINESS_DAYS ||--o| DAILY_SHEETS : register
```

### 6.5 Seed data (`prisma/seed.ts`)
**Production seed** (real station, run once):
- Station (name, address, GSTIN, dealer code, oil company).
- Shift definitions S1/S2/S3.
- Fuel prices: MS 94.77, XP95 102.50, HSD 87.67 (confirm current rates with the owner).
- 5 tanks (40,000 L, min alert, initial stock from the owner's dip on go-live day).
- 6 pumps (machine id, make, row) and 24 nozzles mapped exactly as in 1.1.
- Expense categories: Electricity, Employee expenses, Maintenance, Cleaning, Repairs, Office expenses, Transportation, Other expenses.
- Lube products (36 from `DEFAULT_LUBES_LEFT/RIGHT` in `src/lib/domain/daily-sheet.ts`).
- NFR products (Water ₹20, Coke-40 ₹40, Coke-20 ₹20, Battery-1 ₹20, Battery-5 ₹60).
- **One owner user** (`SEED_DEFAULT_PASSWORD`). The request context uses it until auth.
- Real employees, credit customers (with opening balances) and suppliers: entered by the owner on go-live, or imported.

**Demo seed** (local development only): load everything from `src/data/mock.ts`, so the developer sees the same screens as today.

### 6.6 Constraints to add as raw SQL in the migration
```sql
ALTER TABLE meter_segments       ADD CONSTRAINT chk_seg_meter  CHECK (closing_meter IS NULL OR closing_meter >= opening_meter);
ALTER TABLE nozzle_shift_readings ADD CONSTRAINT chk_read_meter CHECK (closing_meter IS NULL OR closing_meter >= opening_meter);
ALTER TABLE fuel_testings        ADD CONSTRAINT chk_test_qty   CHECK (qty > 0);
ALTER TABLE cash_drawer_entries  ADD CONSTRAINT chk_drawer_amt CHECK (amount > 0);
ALTER TABLE ca_deposits          ADD CONSTRAINT chk_dep_amt    CHECK (amount > 0);
ALTER TABLE credit_transactions  ADD CONSTRAINT chk_credit_amt CHECK (amount > 0);
ALTER TABLE expenses             ADD CONSTRAINT chk_exp_amt    CHECK (amount > 0);
ALTER TABLE fuel_deliveries      ADD CONSTRAINT chk_del_qty    CHECK (qty_litres > 0 AND paid_amount >= 0 AND paid_amount <= total_amount);
ALTER TABLE digital_payments     ADD CONSTRAINT chk_dig_amt    CHECK (amount > 0);
```

---

## 7. Business rules and formulas (the specification)
Use the functions named here; don't rewrite them. File paths are under `src/lib/domain/`.

### 7.1 Sales
| Value | Formula | Function |
|---|---|---|
| Gross litres | `closing − opening` (0 if closing missing or below opening) | `calc.grossSale` |
| Net litres | `max(0, gross − testing)` | `calc.netSale` |
| Sale ₹ | `round2(net × rate)` | `calc.saleValue` |
| Day totals | Litres per fuel, ₹, UPI, card, credit, **cash = max(0, ₹ − UPI − card − credit)**, testing, ₹ per shift | `selectors.dayTotals` |
| Pump sale today | Sum of its nozzles' segments | `selectors.pumpSaleToday` |

### 7.2 Stock
| Value | Formula | Function |
|---|---|---|
| Book stock | `opening + received − sold(net) − testing` (see Q1) | `calc.closingBookStock`, `selectors.tankToday` |
| Variation | `physical dip − book` (negative = shortage) | `calc.stockVariation` |
| Free capacity / fill % | `capacity − stock`; `stock / capacity` | `calc.tankAvailable`, `fillPercent` |
| Delivery allowed | `book + qty ≤ capacity`; otherwise refuse | `calc.deliveryFits` |
| Days of stock | `stock / avg daily` | `calc.daysOfStock` |
| Refill priority | Critical if stock ≤ 60% of min alert or < 1.5 days; High if ≤ min alert or < 3 days; Medium if < 5 days; else Low | `calc.refillPriority` |
| Recommended refill | Whole 4,000 L compartments up to 95% of capacity | `calc.recommendedRefill` |

### 7.3 CA accounting
| Value | Formula | Function |
|---|---|---|
| CA balance (Day Sales tab) | `sale − (cash deposited + UPI + card + credit)`; positive = CA owes | `calc.caBalance`, `selectors.caAccount` |
| Account closing: fuel sales | `Σ (closing − opening − testing) × rate` over the assignment's segments | `ca-settlement.computeSettlement` |
| Basic Account total due | `fuel sales` | same |
| Cashier Account total due | `fuel sales + lubricants + credit recovery + NFR (PUC + store) − credit sales` | same |
| Shortage | `total due − (cash deposited + digital + balance cash)`; positive = short, negative = excess | same |
| Testing allowed | A CA's testing on a nozzle ≤ litres in their segment | `station-rules.remainingTesting` |

### 7.4 Cash drawer
| Value | Formula | Function |
|---|---|---|
| Expected drawer | `opening + CA cash (confirmed non-bank deposits + CA_CASH entries) + added + credit cash payments − withdrawn − bank deposits − cash expenses − transfers` | `selectors.drawerSummary` |
| Difference | `physical count − expected` | same |
| Expected note counts | Note counts in minus note counts out | `selectors.drawerDenominations` |
| Note total | `Σ note × count` | `calc.denominationTotal` |
| Today's opening | Previous day's physical count (Q3) | new: `cash.service.openDay` |

### 7.5 Credit and purchases
| Value | Formula | Function |
|---|---|---|
| Customer balance | `opening balance + sales − payments` (reversals cancel) | `selectors.customerBalance`, `calc.creditBalance` |
| Customer status | Paid if balance ≤ 0; Limit exceeded if balance > limit; Overdue if no payment in 30 days; else Pending | `selectors.customerStatus` |
| Credit sale ₹ | `litres × rate` (rate snapshot) | |
| Delivery status | paid ≥ amount → PAID; paid > 0 → PARTIAL; else PENDING. Payment can't exceed what's left. | `recordSupplierPayment` |
| Daily credit roll-forward (register) | `previous + purchase − deposit` per customer for a date | `calc.creditBalance` |

### 7.6 Salary
| Value | Formula |
|---|---|
| Days present (month) | `count(PRESENT) + 0.5 × count(HALF_DAY)` from `attendance_records` |
| Deductions (month) | `payroll_adjustments DEDUCTION + Σ positive shortage_entries + Σ DEDUCTED uniform_records` |
| Advance (month) | `payroll_adjustments ADVANCE` not yet recovered |
| **Net salary** | `round((monthly / days in month) × days present + incentives + bonus − advance − deductions)` (`calc.netSalary`) |
| Shortage register | Per employee per day for a month (`shortage.buildShortageRegister`, CSV `shortageRegisterCsv`) |

### 7.7 Daily sheet
`daily-sheet.computeDailySheet` is the full formula set. The main lines:
- `Gross Total = MS + XP95 + HSD + CNG ₹ + Lubes + PUC + Last Balance + Customer Deposit`
- `Digital Total = Paytm + Paytm Card + AGS + Pinelabs + Xtra Power + Other` (fills "Credit Card" when linked)
- `Bal. Next S.M = Gross Total − Credit Sales − Credit Card/Digital − Expenses − Cash Deposit`
- Lube sale = `opening − closing` items × rate.

`buildDailySheetFromStore` shows which live figures fill the sheet. The server version should build the same `DailySheetData` from the database.

### 7.8 Close-day checks (`station-rules.closingError`); all must pass
1. Every nozzle on an **active** pump has, in **all three shifts**, a closing reading ≥ opening that is **confirmed**.
2. No CA deposit is PENDING.
3. A physical cash count exists for the day.

The final-confirmation screen also shows these, but they don't block closing: testing logged, credit sales total, expenses total.

---

## 8. Workflows (what each action does on the server)
Every workflow below runs in **one transaction**, writes `activity_log` (text as in the store's `log()` calls) and refuses if the business day is CLOSED.

**W1. Open a business day** (automatic at close of the previous day, or `POST /days/open`)
1. Create the `business_days` row (OPEN) and 3 `shift_instances` (times from definitions).
2. For each of the 24 nozzles, create the S1 `nozzle_shift_readings` row with `opening` = previous day's S3 closing. S2/S3 rows are created now too, with opening filled when the previous shift closes.
3. Drawer `OPENING` entry = previous day's physical count (Q3).
4. Tank opening = previous `tank_daily_stock.closing_litres`.

**W2. Tanker receipt** `POST /tanks/:code/deliveries`. Fields: date, supplier, tanker no, invoice no, litres, rate, invoice photo, notes.
1. Lock the tank row; calculate book stock; refuse if `book + qty > capacity` ("Quantity exceeds free capacity").
2. Insert `fuel_deliveries` (amount = qty × rate, `stock_before` = book, status PENDING).
3. Update `tanks.last_delivery_date`. Log `"<qty> L <fuel> added to <tank> · Tanker <no>"`.

**W3. Physical dip** `POST /tanks/:code/dips`: insert `tank_dips` with book stock and variation at that moment.

**W4. Assign CA** `POST /assignments`. Fields: pump, side, shift, caId, start, end.
- Refuse if the pump isn't ACTIVE ("Choose an active pump."), or the CA isn't an active CA ("Choose an active CA.").
- Refuse if another CA holds the pair ("Pump N front pair has X. Change CA using meter handover.").
- Same CA again = update times.
- Insert the assignment, and open a segment for each nozzle of the pair (opening = current meter: last segment closing, or the shift opening).
- `DELETE /assignments/:id` (remove) is only allowed if no fuel has been recorded on its segments; otherwise use a handover.

**W5. CA change / meter handover** `POST /handovers`. Fields: pump, side, shift, toCaId, time, end, readings [{nozzleCode, opening, closing}], note, photo.
1. Lock the pair's active assignment. Check: an assignment exists; the new CA is different and is an active CA.
2. For each nozzle of the pair: both readings given; closing ≥ opening; **opening = the open segment's opening** (otherwise "opening must match the previous closing reading (X)"); the CA's testing ≤ segment litres.
3. Close the outgoing segments (closing, testing, net, amount, `closed_by=HANDOVER`).
4. Mark the old assignment HANDED_OVER. Create the incoming assignment. Open new segments at the handover closing.
5. If the shift closing reading is already entered and is below the handover closing, raise it to the handover closing and unconfirm it.
6. Insert the `ca_handovers` header (totals). Log `"CA handover on Pump N (side) · A → B · X L (₹Y)"`.

**W6. CA account closing** `POST /assignments/:id/closing` (the UI calls it per handover; map handover → outgoing assignment).
1. Refuse if already closed ("This account is already closed.").
2. Run `computeSettlement(segments, input)`; refuse if any nozzle is over-tested.
3. Insert `ca_account_closings` with the results, then the child records:
   - testing rows → `fuel_testings`;
   - each udhar line → `credit_transactions` (sale → SALE; recovery → PAYMENT with method CASH_VIA_CA);
   - digital per channel, **only the part above what is already recorded** for that CA, shift and date → `digital_payments`;
   - `cash_payable > 0` → drawer `CA_CASH` with note counts;
   - shortage ≠ 0 → `shortage_entries` (source SETTLEMENT).
4. Log the "account closed · shortage ₹X added to salary deductions" text.

**W7. CA deposit / cash drop**
- `POST /deposits`: CA, shift, type, amount, note counts, cashier, remarks, photo. Status PENDING (CA form) or CONFIRMED (cash-drop panel and cashier entries).
- `POST /deposits/:id/confirm`: lock; must be PENDING; set CONFIRMED; if not BANK_TRANSFER, post a drawer `CA_CASH` entry (source = deposit).
- `POST /deposits/:id/reject`: reason required.

**W8. Meter closing**
- `PUT /readings/:shift/:nozzleCode/closing` `{ value | null, version }`. The minimum allowed is the last handover closing in that shift, or else the opening ("closing cannot be less than X"). Set the closing and unconfirm. Close the last open segment. Set the **next shift's opening**; if that shift's closing is now below it, clear and unconfirm it.
- `POST /readings/bulk` for the "Confirm entered" button and CSV import (all-or-nothing; process in shift order).
- `POST /readings/:shift/:nozzleCode/confirm` `{ confirmed }`.
- `POST /readings/:shift/:nozzleCode/correct` `{ field: opening|closing, value, reason }`: reason required. Write `meter_corrections` + `audit_logs`, follow the same chain rules, and recalculate affected segments.

**W9. Testing entry** `POST /testing`: nozzle, shift, CA (auto from the assignment), qty, reason, authorised by, kind. Refuse if it pushes the segment's testing above its litres.

**W10. Credit**
- `POST /credit/customers` (+ vehicles).
- `POST /credit/customers/:id/transactions`:
  - Sale: fuel, litres, rate snapshot, vehicle, pump, shift, CA.
  - Payment: amount, method, reference, note, note counts.
  - A CASH payment also posts drawer `CREDIT_CASH_PAYMENT`.
- `POST /credit/transactions/:id/reverse` (reason).

**W11. Expense** `POST /expenses`. If method is CASH, also post drawer `CASH_EXPENSE` (note counts allowed) and link it. Reverse via `/expenses/:id/reverse`.

**W12. Drawer entry** `POST /cash/drawer`: type ∈ add, withdraw, bank-deposit, expense, transfer; amount; note counts (sum must equal amount); note. Reverse via `/cash/drawer/:id/reverse`.
**Physical count** `POST /cash/counts`: amount + note counts; store the expected and the difference at that moment.

**W13. Supplier payment** `POST /purchases/:deliveryId/payments`. Lock the delivery; amount ≤ what's left; insert the payment; update `paid_amount` and status.

**W14. Salary payment** `POST /employees/:id/salary-payments`: month, amount, method, note counts. Snapshot the breakdown. Mark the month's advance as recovered. If CASH: create an "Employee expenses" expense, which posts its drawer entry (W11).

**W15. Shortage and uniform (manual)** `POST /employees/:id/shortages`, `POST /employees/:id/uniforms`; `DELETE` = soft delete with reason. Totals recalculate (salary is calculated, never stored).

**W16. Close day** `POST /days/:date/close`
1. Lock the `business_days` row; re-run all checks in 7.8 on the server (return the first failure message exactly as `closingError` does).
2. Close every still-open segment at the shift closing reading. Mark assignments COMPLETED.
3. Write `tank_daily_stock` for the 5 tanks. Recalculate and lock the `daily_sheets` row (create it from live data if never saved).
4. Set CLOSED (`closed_at`, `closed_by`). Log `"Day closing confirmed · closing summary generated"`.
5. Open the next day (W1).

**Reopen** `POST /days/:date/reopen` (owner, reason): set OPEN, write an audit log and remove that day's `tank_daily_stock`. Re-closing rebuilds it. Refuse if the next day is already CLOSED.

**W17. Meter CSV upload** `POST /uploads`, with category "Meter readings" and a CSV file.
1. Store the file. Parse rows with the same parser as the UI (`parseMeterCsv` in `src/lib/files.ts`). Save `upload_batch_rows` with VALID/ERROR. Status REVIEW, or FAILED if the file can't be read.
2. `POST /uploads/:id/approve` runs W8 bulk (all or nothing). Success → IMPORTED; a rule failure → FAILED with the message (e.g. "Row 14: closing reading lower than opening (P3-N2)").
3. `POST /uploads/:id/reject` → FAILED "Rejected during manual review."
4. A file with the same hash → DUPLICATE.

**W18. Reminders and tasks**
- `POST /reminders/:id/toggle`: when a repeating reminder (Daily / Weekly / Monthly / Yearly) is marked done, create the next one.
- Tasks: `POST /tasks/:id/toggle` (sets `done_at`), `POST /tasks/:id/updates` (comment and/or photo).

---

## 9. API reference
Base path `/api/v1`. All responses use the envelope in 4.5. `:date` = `YYYY-MM-DD` (default today). `:shift` = 1|2|3. ★ = send an `Idempotency-Key` header.

### 9.1 Bootstrap, days and settings
| Method | Path | Purpose |
|---|---|---|
| GET | `/bootstrap?date=` | Everything the store loads on start, in `types.ts` shapes: settings, prices, shifts, tanks, pumps, nozzles, employees (summary), current day status, current shift. **Lets the frontend switch over with little change.** |
| GET | `/days/:date` | Day status, the 6-step progress, closing checks |
| POST | `/days/open` | Open a day (normally automatic) |
| POST | `/days/:date/close` | Close day (W16) |
| POST | `/days/:date/reopen` | Audited reopen (owner) |
| GET / PATCH | `/settings` | Business information |
| GET | `/prices` · `/prices/history` | Current prices / price history |
| POST | `/prices` | New price `{fuel, rate, effectiveFrom?}` |
| GET / PATCH | `/shifts` · `/shifts/:id` | Shift names and times |
| GET / POST / PATCH | `/expense-categories` | Edit categories |

### 9.2 Stock and tanks
| Method | Path | Purpose |
|---|---|---|
| GET | `/tanks?date=` | 5 tanks with today's figures (`tankToday`), refill priority, recommended refill |
| GET | `/tanks/:code?days=14` | Tank detail: today's calculation, dips, deliveries, daily history |
| PATCH | `/tanks/:code` | Min alert, name, avg daily |
| POST ★ | `/tanks/:code/deliveries` | Tanker receipt (W2) |
| POST | `/tanks/:code/dips` | Physical dip (W3) |

### 9.3 Pumps and nozzles
| Method | Path | Purpose |
|---|---|---|
| GET | `/pumps?date=&shift=` | 6 pumps with status, both pairs' current CA and today's sale (`pumpState`) |
| GET | `/pumps/:number?date=` | Pump detail with nozzles, readings and sales |
| PATCH | `/pumps/:number/status` | `{status: active|maintenance}` (logged) |
| PATCH | `/nozzles/:code` | `{tankCode}` change connected tank (future segments only) |

### 9.4 Assignments, handovers and account closing
| Method | Path | Purpose |
|---|---|---|
| GET | `/assignments?date=&shift=&pump=&ca=&fuel=&status=` | List with the Assign screen's 5 filters |
| POST | `/assignments` | Assign or update times (W4) |
| DELETE | `/assignments/:id` | Remove (only if no sales recorded) |
| GET | `/handovers?date=&shift=` | Handover log with segment readings and closing status |
| POST | `/handovers` | CA change (W5) |
| GET | `/assignments/:id/closing/preview` | Pre-filled closing sheet: segments, testing, deposits, digital already recorded |
| POST ★ | `/assignments/:id/closing` | Close CA account (W6) |
| POST | `/assignments/:id/closing/reverse` | Reverse a closing (reason) |

### 9.5 Day Sales
| Method | Path | Purpose |
|---|---|---|
| GET | `/sales/day?date=&shift=` | Meter grid (24 rows per shift: opening, closing, gross, testing, net, ₹, confirmed, CA), day totals, CA accounts, 6-step progress |
| PUT | `/readings/:shift/:nozzleCode/closing` | Enter / clear closing (W8) |
| POST | `/readings/bulk` | Several closings at once (all or nothing) |
| POST | `/readings/:shift/:nozzleCode/confirm` | Confirm / unconfirm |
| POST | `/readings/:shift/:nozzleCode/correct` | Authorised correction (reason required) |
| GET | `/readings/corrections?date=` | Correction log |
| GET / POST | `/testing?date=&shift=` | List / add testing (W9) |
| GET | `/ca-collections?date=&shift=` | UPI and card per CA |
| PUT | `/ca-collections/:shift/:caId` | `{upi?, card?, version}` |
| GET | `/sales/cashier-summary?date=` | Cashier accounting tab: sales − UPI − card − credit vs drawer |

### 9.6 Cash and deposits
| Method | Path | Purpose |
|---|---|---|
| GET | `/cash/drawer?date=` | Entries + `drawerSummary` + expected note counts + latest count |
| POST ★ | `/cash/drawer` | Add / withdraw / bank deposit / expense / transfer (W12) |
| POST | `/cash/drawer/:id/reverse` | Reverse (reason) |
| POST | `/cash/counts` | Physical count |
| GET | `/deposits?date=&shift=&ca=&status=` | CA deposits |
| POST ★ | `/deposits` | New deposit / cash drop (W7) |
| POST | `/deposits/:id/confirm` · `/deposits/:id/reject` | Cashier decision |
| GET | `/ca-accounts?date=&shift=` | Per-CA sale, UPI, card, credit, deposited, pending, balance (`caAccount`) |

### 9.7 Digital payments
| Method | Path | Purpose |
|---|---|---|
| GET | `/digital-payments?from=&to=&channel=&ca=` | List + totals per channel (`summarizeDigital`) |
| GET | `/digital-payments/summary?period=day|month&anchor=YYYY-MM-DD` | Day or month view with per-day rows |
| GET | `/digital-payments/export.csv?from=&to=` | CSV (`digitalCsv`) |
| POST ★ | `/digital-payments` | Add |
| DELETE | `/digital-payments/:id` | Soft delete (reason) |

### 9.8 Credit / Udhar
| Method | Path | Purpose |
|---|---|---|
| GET | `/credit/customers?status=&q=` | Customers with balance, status, last transaction |
| POST | `/credit/customers` | Add customer + vehicles |
| GET / PATCH | `/credit/customers/:id` | Detail with transactions, totals / edit |
| POST / DELETE | `/credit/customers/:id/vehicles` · `/…/vehicles/:vehicleId` | Manage vehicles |
| POST ★ | `/credit/customers/:id/transactions` | Credit sale or payment (W10) |
| POST | `/credit/transactions/:id/reverse` | Reverse (reason) |
| GET | `/credit/daily?date=` | Register-style daily roll-forward per customer |

### 9.9 Expenses and purchases
| Method | Path | Purpose |
|---|---|---|
| GET | `/expenses?from=&to=&category=&method=` | List + totals by category, cash total, with-receipt count |
| POST ★ | `/expenses` | Add (W11) |
| POST | `/expenses/:id/reverse` | Reverse |
| GET / POST / PATCH | `/suppliers` · `/suppliers/:id` | Supplier directory |
| GET | `/purchases?from=&to=&supplier=&status=` | Purchase register + totals, supplier outstanding |
| POST ★ | `/purchases/:deliveryId/payments` | Supplier payment (W13) |

### 9.10 Employees, CAs and salary
| Method | Path | Purpose |
|---|---|---|
| GET | `/employees?role=&status=` | Staff list with this month's net payable, shortage total |
| POST | `/employees` | Add (generates emp code) |
| GET / PATCH | `/employees/:id` | Profile, documents, month salary breakdown / edit (incl. status on-leave/inactive) |
| GET | `/employees/:id/ledger?month=` | Shifts worked, sales, shortages, uniforms, salary history, last-10-shift variance |
| PUT | `/employees/:id/documents/:docType` | Upload / replace document (multipart) |
| PATCH | `/employees/:id/documents/:docType` | Change verification status |
| PUT | `/employees/:id/attendance/:date` | `{status}` |
| POST | `/employees/:id/adjustments` | Incentive / bonus / advance / deduction |
| POST ★ | `/employees/:id/salary-payments` | Pay salary (W14) |
| POST / DELETE | `/employees/:id/shortages` · `/shortages/:id` | Manual shortage / soft delete |
| POST / DELETE | `/employees/:id/uniforms` · `/uniforms/:id` | Uniform / soft delete |
| GET | `/shortages/register?month=` (+ `.csv`) | Balance Shortage Register |
| GET | `/ca?date=` | CA Members screen: per-CA assigned pairs, sales, cash pending |

### 9.11 Daily sheet, reports and analytics
| Method | Path | Purpose |
|---|---|---|
| GET | `/daily-sheets/:date?source=live|saved|blank` | `DailySheetData` + calculated totals |
| PUT | `/daily-sheets/:date` | Save manual cells `{data, version}` |
| GET | `/daily-sheets` | Saved sheets list |
| GET | `/daily-sheets/:date/export.csv` | CSV (`dailySheetToCsv`) |
| GET | `/dashboard?date=` | 8 KPI cards, tank levels, alerts, recent activity |
| GET | `/dashboard/chart?mode=trend|fuel|shift|ca|payment&range=today|7d|30d|custom&from=&to=` | Dashboard sales chart |
| GET | `/reports/daily?date=` | 5-section daily statement (sales, tank stock, CA accountability, drawer, expenses & credit) |
| GET | `/reports/daily.csv?date=` | CSV |
| GET | `/analytics?days=7|30|60&fuel=ALL|MS|XP95|HSD` | Revenue trend, volume mix, pump-wise, shift-wise, payment mix, CA attribution, KPIs (average, best day) |

### 9.12 Reminders, tasks, uploads, activity, files
| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/reminders?status=open|done|today` | List / add |
| PATCH / POST | `/reminders/:id` · `/reminders/:id/toggle` | Edit / done (repeat creates next, W18) |
| GET / POST | `/tasks?date=&assignee=` | List / assign |
| POST | `/tasks/:id/toggle` · `/tasks/:id/updates` | Done / comment + photo |
| GET / POST | `/uploads` | History / upload (multipart, W17) |
| GET | `/uploads/:id` | Rows with errors |
| POST | `/uploads/:id/approve` · `/uploads/:id/reject` | Review |
| GET | `/activity?date=&limit=` | Activity feed |
| GET | `/alerts?date=` | Live alerts (10.3) |
| GET | `/files/:key` | Serve a stored file (later: check permission) |

---

## 10. Dashboard, reports and alerts

### 10.1 Dashboard KPIs (`/dashboard`)
Today's total sales · today's fuel sales (litres by fuel) · total fuel stock (5 tanks' book stock) · cash available (expected drawer) · credit outstanding (`totalOutstanding`) · today's expenses · active CAs today · active pump stations. Plus 5 tank cards, alerts and the latest 10 activity entries.

### 10.2 Analytics queries
All come from `meter_segments` (by `business_date` through `shift_instances`) joined to `nozzles`/`pumps`, plus `digital_payments`, `ca_shift_collections` and `credit_transactions` for payment mix, and `expenses`. For 60 days at one station these are small `GROUP BY` queries. Index `meter_segments(shift_instance_id)` and `shift_instances(station_id, business_date)`. Days before go-live can be imported into a simple `historical_daily_sales` table if the owner wants past charts (Q8).

### 10.3 Alerts (calculated live, same rules as `selectors.alerts`)
- Tank below min alert (danger).
- CA deposits waiting for confirmation (warning).
- Shift closing pending after the shift's end time (warning).
- Credit customer overdue or over limit.
- Reminders due today (info).
- Pump under maintenance (info).

Read/unread is per user later, so store it once auth exists (`notifications` table).

---

## 11. Scheduled jobs (Hostinger cron → `POST /api/v1/jobs/<name>` with header `X-Cron-Secret: $CRON_SECRET`)
| Job | When (IST) | Does |
|---|---|---|
| `reminders-due` | Every 15 min | Marks reminders due (for alerts); later sends WhatsApp/SMS |
| `idempotency-cleanup` | Daily 03:00 | Delete idempotency keys older than 7 days |
| `day-open-check` | Daily 06:05 | If today has no `business_days` row (previous day not closed), open today with readings carried from the last known closing, and raise an alert "Previous day not closed" |
| `db-backup` | Daily 02:00 | `mysqldump` → off-site storage (server script, not an API route) |

Jobs must be safe to run twice.

---

## 12. Testing
- **Domain functions:** already tested (`src/lib/domain/*.test.ts`, 70 tests passing). Keep them green; they define the numbers.
- **Service tests:** run against a local MySQL test database (reset per file). Must cover:
  - every W1–W18 workflow, both the success case and each refusal message;
  - meter chain: closing → next opening, correction cascade, handover floor;
  - account closing: BA and CA accounts, shortage and excess, every child record created;
  - drawer: expected balance after every entry type and each reversal;
  - close day: each failing check, and the next day's opening values.
- **Parity test:** load `src/data/mock.ts` through the demo seed, then compare API results (`/dashboard`, `/sales/day`, `/tanks`, `/cash/drawer`, `/reports/daily`) with the selectors' output on the same data. They must match to the paisa.
- **Concurrency test:** two parallel confirms of the same deposit → exactly one drawer entry.

---

## 13. Build plan (in order)
Each milestone is done when its screens work against the API, **data survives a page reload**, and the numbers match the current screens.

| # | Milestone | Scope | Done when |
|---|---|---|---|
| M0 | **Foundation** | Local MySQL + Hostinger DB; schema changes from 6.3; migrations; production and demo seeds; `context.ts`, `money.ts`, `business-date.ts`, `ledger.ts`, `activity.ts`, `audit.ts`, `idempotency.ts`, `storage.ts`, `locks.ts`; `/bootstrap`; `/files` | `npm run db:deploy` works on Hostinger; `/bootstrap` returns the seeded station |
| M1 | **Settings and master data** | Settings, prices, shifts, tanks (edit), pumps (status), nozzles (tank), employees (CRUD, docs), suppliers, credit customers, expense categories | Settings, Pump and Employee screens persist |
| M2 | **Days and stock** | `business_days`, W1, tanker receipts (W2), dips (W3), `/tanks` calculations, purchase register (read) | Stock screens persist; capacity check works |
| M3 | **Forecourt operations** | Assignments (W4), handovers (W5), readings (W8), testing (W9), corrections, `/sales/day` | Assign CA and Day Sales tabs 1 and 3 persist; meter chain tests pass |
| M4 | **Cash and CA accounts** | Deposits (W7), drawer + counts (W12), CA collections, CA accounts, account closing (W6), digital payments | Cash, Digital Payments, Day Sales tabs 2 and 4 and the closing sheet persist |
| M5 | **Credit, expenses, purchases** | W10, W11, W13 | Credit, Expenses, Purchases screens persist; cash entries reach the drawer |
| M6 | **People and payroll** | Attendance, adjustments, salary (W14), shortages and uniforms (W15), shortage register, CA Members | Salary numbers match `netSalary`; register CSV matches |
| M7 | **Close day and reporting** | W16 + reopen, `tank_daily_stock`, daily sheet save/load/lock, `/reports/daily`, `/dashboard`, `/analytics`, alerts | A full day can be run and closed; reports match |
| M8 | **Admin** | Reminders (repeat), tasks (updates, photos), uploads (W17), activity feed, cron jobs, backups | All remaining screens persist; jobs run on Hostinger |
| M9 | **Auth and permissions (last)** | See section 14 | Each role sees and can do only what `rbac.ts` allows |
| M10 | **Go-live** | Real seed (prices, opening dips, opening drawer cash, customer balances, staff), remove `mock.ts` from the production build, backup restore test | Owner runs a real day in the app alongside the paper register |

**Frontend switch-over (in each milestone):** change that module's store actions in `src/store/app-store.ts` to call the API and wait for the result before showing success. Load the screen's data from the matching `GET`. Because responses use `types.ts` shapes, the selectors and views keep working. Server-side checks replace the store's checks, so return the same error messages.

---

## 14. Auth (built last, already partly written)
Already in the repo: password hashing (`password.ts`), DB sessions with an HTTP-only cookie (`session.ts`, `token.ts`), login/logout/me/register routes, and the full permission table (`rbac.ts`) for OWNER / MANAGER / CASHIER / CA.

To turn it on in M9:
1. `getRequestContext()` reads the session (`getSession`) and throws 401 when missing. Nothing else in the services changes.
2. Each route adds `assertPermission(ctx, "<module>:<action>")` (names already defined in `rbac.ts`).
3. CA users see only their own data. Services filter by `ctx.employeeId` (e.g. a CA can enter only their own nozzles' closings and see only their own deposits).
4. Add a login page. Replace the header role switcher with the real user. Show only the menu items `navFor(role)` allows.
5. Replace the seeded "Owner" in `created_by` with real users from then on.

---

## 15. Open questions for the owner (answer before the related milestone)
| # | Question | Affects | Default until answered |
|---|---|---|---|
| Q1 | Does **tank testing** fuel go back into the tank (so it should **not** reduce book stock)? What about customer testing? | Stock formula (M2/M3) | Current behaviour: all testing reduces stock |
| Q2 | Should a CA at the **end of a shift** (no handover) also get the account-closing sheet, or only after a handover? | W6 (M4) | Allow both; UI shows it after handovers only |
| Q3 | Next day's **opening drawer cash** = last night's physical count, or the expected balance? | W1 (M2/M4) | Physical count |
| Q4 | The paper register names nozzles MS 1–4 and MS 9–20 (MS 5–8 skipped), XP 1–4, HSD 1–4. Should the app show these names? | `nozzles.display_code` (M1) | Store them; UI keeps P1-N1 codes |
| Q5 | Is there **CNG** at the station? The daily sheet has CNG columns, but the pump layout has none. | Daily sheet, pumps | No CNG pumps; CNG cells stay manual on the sheet |
| Q6 | Should **attendance** be marked automatically when a CA is assigned to a shift? | M6 | Manual, with auto-suggest from assignments |
| Q7 | Do salary **advances** get recovered in full in the next salary, or in parts? | M6 | Full recovery in the month paid |
| Q8 | Should past sales (before go-live) be imported for the charts? From what file? | M7/M8 | No import |
| Q9 | Are fuel prices changed once a day (at 06:00) or at any time during the day? | Price snapshot | Any time; applies to new segments |
| Q10 | Who may delete or reverse money entries before auth exists? | Reversals | Anyone (single owner user) with a reason, logged |
