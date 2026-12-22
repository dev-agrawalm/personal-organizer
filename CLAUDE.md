# Quest Scheduler (personal-organizer)

Personal RPG-style scheduler for one user (Manav). Vite + React + TypeScript, hosted on Vercel
(https://personal-organizer-seven.vercel.app, deploys from `main`), data synced via Supabase.

- `npm test` (Vitest + Testing Library) must pass before pushing; CI runs lint, tests and build.
- `src/logic.ts` holds pure scheduling logic: add unit tests in `src/logic.test.ts` for any change.
- `src/cloud.ts` is the only module that talks to Supabase; tests replace it with `src/test/fakeCloud.ts`.
- Database schema lives in `supabase/schema.sql` (run by hand in the Supabase SQL editor; keep it idempotent).
- All state is one `AppData` JSON object; bump nothing destructively: old saved data must keep loading.
- `android/` is the home-screen widget app (Kotlin + Jetpack Glance). `Logic.kt` is a port of `src/logic.ts`:
  any scheduling change must land in both, with `LogicTest.kt` mirroring `src/logic.test.ts`.
  CI (`.github/workflows/android.yml`) runs the unit tests and builds the APK artifact.
- Standing rule from Manav: unless he says otherwise, the widget mirrors the web app as closely as a
  widget allows (same views, same actions, same wording). Any web change gets a matching widget change.
