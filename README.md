# Workout Tracker

Mobile-first personal tracker for **LIIFT MORE** and **MAXBUILT**. It runs entirely in the browser and saves to local storage. There is no login, server or database.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (relative paths, host anywhere)
```

## Screens

- **Programs**: both calendars with weeks, days, phases and recovery days. Shows the next unfinished training day and completed workouts for each program. Tap any day to log it on the date you trained.
- **Log Workout**: MAXBUILT exercises are prefilled in source order with prescribed reps for each set. For LIIFT MORE you pick exercises from the workout's muscle groups or from the full library. It starts with 3 rows and you can add or remove rows. Last logged sets and "Use" (copy weight) buttons sit beside each set. Drafts survive refresh.
- **Progress**: completion by week, plus the heaviest set per session for any logged exercise with full set history.
- **History**: edit or delete completed logs, and export or restore a JSON backup.

## Editing program data

| File | Contents |
|---|---|
| `src/data/liift-more.json` | LIIFT MORE calendar, workout → muscle groups, exercise library |
| `src/data/maxbuilt.json` | MAXBUILT phases, calendar, workouts, exercise order and set targets (grayed-out tracker cells are omitted) |
| `src/data/exercise-aliases.json` | Map different names to one exercise for history/progress |

Exercise names that differ only by case, plural "s" or "(R&L)" are already treated as the same exercise.

## Tests

```bash
npm test           # unit tests: calendars, logging rules, progress, backup
npm run e2e        # Playwright on a Pixel 7 viewport
python3 scripts/verify-against-pdfs.py --liift-calendar … --liift-tracker … \
  --maxbuilt-calendar … --maxbuilt-tracker …   # compares the JSON to the source PDFs (needs pymupdf)
```
