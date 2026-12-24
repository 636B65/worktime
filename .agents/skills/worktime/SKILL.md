---
name: worktime
description: Use for changes to 636B65/worktime, including its local time tracker, encrypted storage, offline build, tests, documentation and GitHub delivery.
---

Follow [AGENTS.md](../../../AGENTS.md) from branch creation through verified merge. Run commands from the repository root.

## Find the relevant code

- Worktime is a Vite app using browser JavaScript and IndexedDB. Keep shifts and reports on the device. Use fictional records in tests.
- Start with src/main.js for actions, src/views.js for rendering and src/style.css for layout. Keep untrusted notes and project names escaped and preserve CSP and Trusted Types.
- Use src/time.js for shift calculations, src/report.js for summaries and src/pdf.js for PDF output. Test midnight, time changes and running shifts when changing calculations.
- Trace persistence through src/storage.js, src/lock.js, src/password.js and src/passkey.js. Check src/backup.js and src/transfer.js for backups and CSV. Preserve old formats, validate before replacing records and test cancellation, recovery and locked restores.
- Review scripts/sw.js and scripts/worker.js for offline behavior. Preserve integrity checks. Change source files and rebuild generated assets. Check scripts/licenses.js when dependencies change.

## Verify the change

Use Node.js 24 and a checkout with release tags. Match .github/workflows/ci.yml.

```sh
npm ci --ignore-scripts
npm audit --audit-level=high
npm audit signatures
node scripts/version.js
npm test
npm run build
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
```

Unit tests live in test/. Browser tests in e2e/ use the production build and include iPhone-sized WebKit. For passkey changes distinguish simulated tests from physical-device checks in SECURITY.md. For docs, also verify links and compare release entries to GitHub tags.

## Finish

For a release, synchronize package.json and both root version fields in package-lock.json. Move released notes into a dated version section. CI publishes new versions and deploys verified main builds. Avoid duplicate tags or manual delivery.

Watch PR checks with the GitHub connector or gh. With the CLI, verify the head before watching, then use `gh pr merge NUMBER --squash --match-head-commit SHA` with that exact green commit after the gates in AGENTS.md pass.
