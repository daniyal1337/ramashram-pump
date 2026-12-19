# Ramashram Petrol Pump Manager

Station management for Ramashram Service Station: stock, pumps, shift sales, cash,
credit, staff and daily statements. Built with Next.js (App Router), TypeScript,
Tailwind CSS v4 and Zustand.

Station records currently live in browser memory and start from the demonstration
data in `src/data/mock.ts`. Reloading the page resets them.

## Getting started

Requires Node.js 20.19 or later.

```sh
npm install
npm run dev
```

Open http://localhost:3000.

| Command                       | Purpose                             |
| ----------------------------- | ----------------------------------- |
| `npm run dev`                 | Development server                  |
| `npm run build` / `npm start` | Production build / serve it         |
| `npm run lint`                | ESLint                              |
| `npm run typecheck`           | Generate route types and type-check |
| `npm test`                    | Unit tests                          |
| `npm run format`              | Prettier                            |
| `npm run db:migrate`          | Create and apply a Prisma migration |
| `npm run db:deploy`           | Apply migrations in production      |

## Structure

```text
prisma/             Prisma schema (MySQL, no models yet)
src/
  app/              Routes, layouts and metadata (Server Components)
    api/            Backend endpoints, one folder per module (empty for now)
  features/         One folder per module: client views and their components
  components/
    layout/         App shell and navigation
    shared/         Components used by several features
    ui/             shadcn/ui primitives
  data/             Domain types and demonstration data
  store/            Client-side station state (Zustand)
  hooks/            Shared React hooks
  lib/
    domain/         Pure business rules and calculations
  server/           Backend code: auth, validators, services (see its README)
```

Each `page.tsx` is a Server Component that sets metadata, reads route params and
renders a client view from `features/`.

## Adding the backend

1. Create an empty MySQL database. Copy `.env.example` to `.env.local` and set
   `DATABASE_URL`.
2. Add models to `prisma/schema.prisma` based on `src/data/types.ts`, then run
   `npm run db:migrate`. Readings, assignments, handovers and collections hold
   only today's shifts in the browser, so their tables also need a business date.
3. Add sign-in and check the user's role on the server. The role switcher in the
   header is only a preview.
4. Build one module at a time, starting with expenses:
   - `src/server/services/expense.service.ts` reads and writes through `getDb()`.
   - `src/app/api/expenses/route.ts` checks the user, validates input with the
     Zod schema in `src/server/validators/` and calls the service.
   - The matching action in `src/store/app-store.ts` calls the route, and the
     screen waits for the result before showing success.
5. Repeat for the other modules, then remove `src/data/mock.ts`.
