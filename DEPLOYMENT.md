# Blink Deployment

## Current Vercel Deployment

- Production URL: `https://blink-lake-nu.vercel.app`.
- Production deployment URL: `https://blink-n886apzxs-brent-blink.vercel.app`.
- Preview URL: `https://blink-5v2akag3a-brent-blink.vercel.app`.
- Vercel project name: `blink`.
- Vercel scope: `brent-blink`.
- Production deployment id: `dpl_EmmK95zjDvwAxED8wQXozNkbGr57`.
- Preview deployment id: `dpl_H2jXZbC2jYuEvQwq7FhiK4LYNiNV`.
- Framework: Vite.
- Build command: `npm run build`.
- Output directory: `dist`.
- Environment variables: none.
- Backend, database, serverless functions, analytics: none.

## Local Production Test

```bash
npm ci
npm run lint
npm run typecheck
npm test -- --run
npm run build
npm run preview
```

Open the preview URL printed by Vite. The built output is served from `dist`.

## Preview Deployment

```bash
vercel deploy --target preview
```

Use the linked Vercel project. Do not add environment variables.

## Production Deployment

```bash
vercel --prod
```

After deployment, verify the production URL, manifest, icons, service worker, local storage persistence, JSON export/import, and the main allocation workflow.

## Automatic GitHub Deployments

This workspace is not currently a Git repository and has no GitHub remote, so GitHub-backed automatic deployments are not enabled here.

If the project is later placed in a GitHub repository, connect that repository to the `blink` Vercel project in the Vercel dashboard. Prefer production deployments from `main` and preview deployments from other branches.

## Roll Back A Bad Deployment

1. Open the Vercel dashboard.
2. Select the Blink project.
3. Open Deployments.
4. Choose a known-good deployment.
5. Use Promote to Production or Rollback, depending on the Vercel UI shown.

## iPhone Installation

1. Open the production Blink URL in Safari on the iPhone.
2. Tap the Share button.
3. Select `Add to Home Screen`.
4. Confirm the name `Blink`.
5. Tap `Add`.
6. Open Blink from the new Home Screen icon.

Use the installed Home Screen version consistently so the same local browser storage is used.

## Local Data And Backups

Blink data is stored only on this device. Export a backup before clearing browser data, removing the app or changing devices.

Different devices do not automatically share Blink data. Clearing Safari website data can remove Blink data. Export a JSON backup from Settings before clearing data, reinstalling, or moving devices.
