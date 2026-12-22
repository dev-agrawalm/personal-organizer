# Quest Scheduler (personal-organizer)

Personal RPG-style scheduler for one user (Manav). Vite + React + TypeScript, hosted on Vercel
(https://personal-organizer-seven.vercel.app, deploys from `main`), data synced via Supabase.

- `npm test` (Vitest + Testing Library) must pass before pushing; CI runs lint, tests and build.
- `src/logic.ts` holds pure scheduling logic: add unit tests in `src/logic.test.ts` for any change.
- `src/cloud.ts` is the only module that talks to Supabase; tests replace it with `src/test/fakeCloud.ts`.
- Database schema lives in `supabase/schema.sql` (run by hand in the Supabase SQL editor; keep it idempotent).
- All state is one `AppData` JSON object; bump nothing destructively: old saved data must keep loading.
