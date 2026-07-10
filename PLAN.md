# Blink Implementation Plan

## Goal
Build Blink as a complete mobile-first static PWA that calculates CAD pay allocations into Tax Reserve, Daily Spending, Expenses, and Investment Holding using deterministic integer-cent calculations and local-only storage.

## Stages
1. Scaffold a Vite React TypeScript app with Tailwind CSS, Vitest, linting, PWA configuration, icons, and static deployment readiness.
2. Define local app state types, defaults, currency/date helpers, local storage persistence, JSON import/export validation, and CSV log export.
3. Implement pure calculation modules for tax, payday periods, daily spending funding, expense occurrence funding, shortfalls, investment holding, rounding, and allocation total validation.
4. Write unit tests covering all required calculation cases from `APP_SPEC.md`, including odd cents, February, leap years, year boundaries, insufficient pay, deleted logs, and Vancouver date handling.
5. Build the React UI: Home allocation workflow, Settings panel, Expenses section, Holding section, Log section, bottom navigation, confirmations, backup import/export, and development-only demo data.
6. Add PWA support: manifest, standalone display, safe-area layout, app-shell caching, offline-friendly local operation, and install instructions.
7. Verify with lint, TypeScript checking, unit tests, production build, and mobile viewport checks.

## Architecture
- React components are responsible for presentation and user actions only.
- Financial logic lives in pure TypeScript functions under `src/calculations`.
- One structured JSON object is stored in browser `localStorage`.
- Completed allocation records are the source of truth for future funded daily-spending dates, expense contributions, and estimated holding balance.
- Deleted log entries are removed from the source history, so future calculations naturally recalculate without those contributions.

## Key Files
- `src/calculations/money.ts`: integer-cent parsing, formatting, rounding, and allocation validation.
- `src/calculations/dates.ts`: Vancouver-safe ISO date helpers and payday period calculations.
- `src/calculations/allocation.ts`: deterministic allocation engine.
- `src/storage.ts`: local storage, import/export validation, CSV export, destructive resets.
- `src/App.tsx`: mobile-first app shell and screen orchestration.
- `src/components/*`: focused UI pieces for allocation, settings, expenses, holding, and log.
- `src/calculations/*.test.ts`: required calculation tests.

## Verification Commands
- `npm run lint`
- `npm run typecheck`
- `npm test -- --run`
- `npm run build`
- Mobile viewport smoke checks with Playwright or an equivalent browser check after the production build.
