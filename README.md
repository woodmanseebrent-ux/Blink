# Blink

Blink is a personal pay allocation Progressive Web App. Enter a pay amount, press **Allocate Pay**, and Blink tells you exactly how much to transfer to Tax Reserve, Daily Spending, Expenses, and Investment Holding.

Blink is local-only. It does not use accounts, bank connections, analytics, a backend server, or cloud sync.

## Technology

- React
- TypeScript
- Vite
- Tailwind CSS
- Vitest
- Vite PWA

## Local Development

```bash
npm install
npm run dev
```

## Tests And Checks

```bash
npm run lint
npm run typecheck
npm test -- --run
npm run build
```

## Local Data Storage

Blink stores one structured JSON app state in browser `localStorage`. It contains settings, expenses, completed allocation records, Investment Holding transfers, and preferences.

No financial data is sent to a server. Deleting browser data or removing the installed app may erase Blink data unless a backup has been exported.

## Backup Import And Export

Open Settings to:

- Export all app data as a JSON backup.
- Import a JSON backup.
- Clear the allocation log.
- Clear all app data.

Imported files are validated before replacing current app data.

## Production Build

```bash
npm run build
```

The static site is generated in `dist/`.

## Deploy To Vercel

Current production URL: `https://blink-lake-nu.vercel.app`

Build command: `npm run build`
Output directory: `dist`

No environment variables, serverless functions, backend services, databases, or cloud storage are required. Blink data remains in each browser's local storage.

Preview deployment:

```bash
vercel deploy --target preview
```

Production deployment:

```bash
vercel --prod
```

## Deploy To Netlify

1. Import the repository in Netlify.
2. Use `npm run build` as the build command.
3. Use `dist` as the publish directory.
4. No environment variables are required.

## Install On iPhone

1. Open the production Blink URL in Safari on the iPhone.
2. Tap the Share button.
3. Select Add to Home Screen.
4. Confirm the name Blink.
5. Tap Add.
6. Open Blink from the new Home Screen icon.

Use the installed Home Screen version consistently so the same local browser storage is used.

## Known Limitations

- Blink does not track purchases.
- Blink does not know live bank balances.
- Blink does not show an `Available Today` amount.
- Investment Holding balance is an estimate based only on completed Blink records and manually recorded transfers.
- Tax is a simple percentage, not a tax filing estimate.
- Currency calculations use integer cents, but exchange-rate fields are manually recorded notes.

## Project Files

- `PLAN.md`: implementation plan.
- `src/calculations`: pure financial and date calculations.
- `src/storage.ts`: local JSON state, import/export validation, CSV export.
- `src/App.tsx`: mobile-first app screens.
