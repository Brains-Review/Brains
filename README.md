# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Subject Metadata Sync

The subject selection screen now reads materialized metadata from each `subjects/{subjectId}` document instead of traversing the full nested topic tree in the browser.

Run the backfill/sync script with Firebase Admin credentials:

```bash
npm run sync:subjects
```

Supported credential setups:

- `GOOGLE_APPLICATION_CREDENTIALS` pointing to a service account JSON file
- `FIREBASE_SERVICE_ACCOUNT_JSON` containing the raw service account JSON

The script updates `topicsCount`, `readyTopicsCount`, `hasQuestions`, `iconKey`, and `metadataSyncedAt` on each subject document.

## Automatic Metadata Sync

The app also includes a Firebase Cloud Function in [`functions/src/index.js`](./functions/src/index.js) that recomputes the parent subject metadata whenever a question document changes under:

`subjects/{subjectId}/topics/{topicId}/difficulties/{difficultyId}/questions/{questionId}`

Deploy it together with hosting:

```bash
firebase deploy --only functions,hosting
```

This keeps `subjects/{subjectId}` in sync automatically, so the Subject Selection screen can safely trust the stored summary fields without drifting.
