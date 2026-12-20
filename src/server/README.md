# Backend

Server-only code. Nothing here may be imported by a client component, so start
each file that touches DB/cookies/env with `import "server-only";`.

Every domain module lives in its own folder under `src/server/modules/<module>/`
containing its schema (`<module>.schema.ts`), service (`<module>.service.ts`),
helpers, and unit tests (`*.test.ts`).

```text
src/app/api/<module>/route.ts      HTTP endpoints, one folder per module
src/server/
  modules/
    auth/                          password, token, rbac, session, auth.schema, auth.service, tests
    stock/                         Stock & Tanks
    pumps/                         Pump Stations & Nozzles
    assignments/                   Assign CA & Handovers
    sales/                         Day Sales: readings, testing, settlements
    cash/                          Cash Drawer & CA Deposits
    credit/                        Credit / Udhar & Daily Roll-Forward
    expenses/                      Expenses
    purchases/                     Purchases & Suppliers
    employees/                     Employees, Salary & CA Profiles
    daily-sheets/                  Daily Sheet, Lubes & NFR (Cold Drinks)
    reports/                       Dashboard, Reports & Sales Analytics
    reminders/                     Reminders
    tasks/                         Daily Tasks
    uploads/                       Upload Data & CSV Staging
    settings/                      Settings, Prices, Shifts & Users
  utils/                           Shared server helpers (errors.ts, http.ts)
  db.ts                            Prisma client: getDb()
prisma/schema.prisma               MySQL database models
```

A request goes: `route.ts` → `modules/auth` → `modules/<m>/<m>.schema.ts` → `modules/<m>/<m>.service.ts` → `getDb()`.

- Routes hold no business logic. They check the user, validate input, call a
  service and return its result.
- Services reuse the calculations in `src/lib/domain` instead of repeating them.
- Delete a module folder's `.gitkeep` once it has a real file.

## Modules

| API / Module folder | Screens                                     |
| ------------------- | ------------------------------------------- |
| `auth`              | Sign-in, sessions, RBAC, user provisioning  |
| `stock`             | Stock & Tanks                               |
| `pumps`             | Pump Stations                               |
| `assignments`       | Assign CA, CA handover                      |
| `sales`             | Day Sales: readings, testing, collections   |
| `cash`              | Cash & Deposits                             |
| `credit`            | Credit / Udhar                              |
| `expenses`          | Expenses                                    |
| `purchases`         | Purchases & Suppliers                       |
| `employees`         | Employees & Salary, CA Members              |
| `daily-sheets`      | Daily Sheet                                 |
| `reports`           | Dashboard, Reports, Sales Analytics         |
| `reminders`         | Reminders                                   |
| `tasks`             | Daily Tasks                                 |
| `uploads`           | Upload Data and file attachments            |
| `settings`          | Settings: business details, prices, shifts  |
