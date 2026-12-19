# Backend

Server-only code. Nothing here may be imported by a client component, so start
each file with `import "server-only";`.

```text
src/app/api/<module>/route.ts   HTTP endpoints, one folder per module
src/server/
  auth/                         Sign-in, sessions and role checks
  validators/                   Zod schemas, e.g. expense.schema.ts
  services/                     Business workflows and database access, e.g. expense.service.ts
  utils/                        Shared server helpers (errors, responses)
  db.ts                         Prisma client: getDb()
prisma/schema.prisma            Database models
```

A request goes: `route.ts` → `auth` → `validators` → `services` → `getDb()`.

- Routes hold no business logic. They check the user, validate input, call a
  service and return its result.
- Services reuse the calculations in `src/lib/domain` instead of repeating them.
- Delete a folder's `.gitkeep` once it has a real file.

## Modules

| API folder     | Screens                                     |
| -------------- | ------------------------------------------- |
| `auth`         | Sign-in and the role switcher in the header |
| `stock`        | Stock & Tanks                               |
| `pumps`        | Pump Stations                               |
| `assignments`  | Assign CA, CA handover                      |
| `sales`        | Day Sales: readings, testing, collections   |
| `cash`         | Cash & Deposits                             |
| `credit`       | Credit / Udhar                              |
| `expenses`     | Expenses                                    |
| `purchases`    | Purchases & Suppliers                       |
| `employees`    | Employees & Salary, CA Members              |
| `daily-sheets` | Daily Sheet                                 |
| `reports`      | Dashboard, Reports, Sales Analytics         |
| `reminders`    | Reminders                                   |
| `tasks`        | Daily Tasks                                 |
| `uploads`      | Upload Data and file attachments            |
| `settings`     | Settings: business details, prices, shifts  |
