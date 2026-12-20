# Quest Scheduler

A personal, RPG-style scheduler: recurring hobbies, errands and self-care become quests
with a target per day/week/month ("1/2 choreo sessions this week"), XP, levels, streaks
and reward popups. A day planner turns today's quests into time blocks.

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit + UI tests (Vitest + Testing Library)
npm run lint
npm run build      # production build in dist/
```

## Layout

- `src/logic.ts`: periods, pacing ("what's needed today"), XP and streaks. Pure functions, unit tested.
- `src/store.ts`: app state (one JSON object) persisted to localStorage; the place cloud sync plugs in.
- `src/components/`: Today board, Planner, Quest list and settings, reward overlay.

## Roadmap

1. Scheduling (this). 2. Cloud sync (Supabase) + hosting. 3. Android home-screen widget.
4. Calendar. 5. Notes.
