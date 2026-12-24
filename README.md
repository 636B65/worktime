# Worktime

[![CI and delivery](https://github.com/636B65/worktime/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/636B65/worktime/actions/workflows/ci.yml)
[![Website status](https://img.shields.io/website?url=https%3A%2F%2F636b65.github.io%2Fworktime%2F&label=website)](https://636b65.github.io/worktime/)
[![Pages deployment](https://img.shields.io/github/deployments/636B65/worktime/github-pages?label=pages)](https://github.com/636B65/worktime/deployments)

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/636B65/worktime/badge)](https://scorecard.dev/viewer/?uri=github.com/636B65/worktime)
[![CodeQL](https://github.com/636B65/worktime/actions/workflows/github-code-scanning/codeql/badge.svg?branch=main)](https://github.com/636B65/worktime/actions/workflows/github-code-scanning/codeql)
[![Dependabot updates](https://github.com/636B65/worktime/actions/workflows/dependabot/dependabot-updates/badge.svg)](https://github.com/636B65/worktime/actions/workflows/dependabot/dependabot-updates)
[![App lock: AES-256-GCM](https://img.shields.io/badge/app_lock-AES--256--GCM-117554)](SECURITY.md#data-handling)
[![Trusted Types: enforced](https://img.shields.io/badge/Trusted_Types-enforced-117554)](SECURITY.md)
[![Tracking: none](https://img.shields.io/badge/tracking-none-117554)](SECURITY.md#data-handling)

[![Latest release](https://img.shields.io/github/v/release/636B65/worktime)](https://github.com/636B65/worktime/releases/latest)
[![Release date](https://img.shields.io/github/release-date/636B65/worktime)](https://github.com/636B65/worktime/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/636B65/worktime/total)](https://github.com/636B65/worktime/releases)
[![Semantic Versioning 2.0.0](https://img.shields.io/badge/SemVer-2.0.0-215ce4)](https://semver.org/)
[![MIT License](https://img.shields.io/github/license/636B65/worktime)](LICENSE.md)

[![Last commit](https://img.shields.io/github/last-commit/636B65/worktime/main)](https://github.com/636B65/worktime/commits/main)
[![Commit activity](https://img.shields.io/github/commit-activity/m/636B65/worktime)](https://github.com/636B65/worktime/graphs/commit-activity)
[![Open issues](https://img.shields.io/github/issues/636B65/worktime)](https://github.com/636B65/worktime/issues)
[![Open pull requests](https://img.shields.io/github/issues-pr/636B65/worktime)](https://github.com/636B65/worktime/pulls)
[![Top language](https://img.shields.io/github/languages/top/636B65/worktime)](https://github.com/636B65/worktime/search?q=repo%3A636B65%2Fworktime+language%3AJavaScript&type=code)
[![Code size](https://img.shields.io/github/languages/code-size/636B65/worktime)](https://github.com/636B65/worktime)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Built with Vite](https://img.shields.io/badge/built_with-Vite-646cff?logo=vite&logoColor=white)](https://vite.dev/)
[![GitHub stars](https://img.shields.io/github/stars/636B65/worktime)](https://github.com/636B65/worktime/stargazers)

Worktime is a mobile-first time tracker for the web. It stores shifts and settings in IndexedDB in the current browser. No sign-in or backend is required.

[Open Worktime](https://636b65.github.io/worktime/) · [About](https://636b65.github.io/worktime/#about) · [Component licenses](https://636b65.github.io/worktime/licenses.html)

## Getting started

Use Node.js 24 and npm. Install the dependencies and start the development server.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the URL printed by Vite. To test on a phone on the same trusted network, run `npm run dev -- --host 0.0.0.0` and use the computer’s network address.

## Tracking time

- **Overview** shows time worked today after breaks. Clock in when you start and clock out when you finish. The timer uses stored timestamps, so you can close the browser during your shift. Open the same site in the same browser to resume.
- **Time log** lists shifts by month. Add a shift manually or select the pencil to edit or delete a completed shift. Shifts cannot overlap.
- **Reports** compares hours worked against your target for the full week, month or year, day by day and per project. Select the period label to return to the current period.
- **Settings** starts with a target of eight hours each weekday, including public holidays. Set your own hours for each day of the week. When you change them, choose whether the new hours apply from today or to all days. Weeks start on Monday. Overnight shifts split at local midnight. A manual break with no timestamps is distributed proportionally across the days of a shift.

Automatic lunch deduction is off by default. When enabled, it initially deducts 30 minutes once the day’s combined shifts exceed five hours. Recorded breaks count towards that deduction. For example, a 20-minute break leaves only 10 minutes to deduct. You can change both the threshold and the lunch duration. Lunch settings apply to past shifts too.

### Flex balance

The balance on the overview is the time you have worked minus your target, counted through yesterday. It starts on the day of your first shift. Under **Settings → Flex balance** you can choose another start date and an opening balance, which can be negative. The yearly report shows the difference and the running balance for each month. Days without shifts count as a full deficit, because Worktime does not know about holidays or leave.

### Projects

Give a shift a project in its form, or select the tag on the overview while the timer runs. A new shift continues with the latest project. The reports show time per project. Select the pencil there to rename a project, merge it with another one or remove it from its shifts.

### PDF reports

Choose **Download PDF** on a weekly, monthly or yearly report. You can add your name, limit the report to one project and include notes, which are left out by default. The report contains completed shifts, rounded to whole minutes so that the rows add up to the total. Worktime creates the file on your device. It is not encrypted. The built-in PDF fonts cover Western European text, and Worktime tells you if other characters were replaced.

## Install and use offline

Worktime works offline after the first visit. To open it like an app, choose **Share → Add to Home Screen** in Safari on an iPhone or iPad, or **Install** in Chrome or Edge.

Safari can delete a website's data after about a week without visits. Apps on the home screen are exempt. The installed app has its own storage in Safari and starts empty, so back up in the browser first, then restore the backup in the app.

When you are online, Worktime loads the latest version. The offline copy contains only the app, never your shifts.

## Appearance

Worktime follows the light or dark setting on your device. To choose yourself, select **Light** or **Dark** under **Settings → Appearance**. The choice is stored in this browser and is not part of backups.

## App lock

Turn on **Settings → App lock** to encrypt shifts, notes and settings in this browser with a password of at least 12 characters. Worktime then locks when you close or reload the page, after 15 minutes without activity, or when you choose **Lock now**, which locks every open tab. An active timer keeps counting while locked, but you must unlock to take a break or clock out. Unsaved text in an open form is discarded when the app locks. Change the time under **Lock after** to 1, 5 or 15 minutes, or 1 hour.

The password cannot be reset. If you forget it, choose **Forgot your password?** to erase the local data, then restore a backup. Backups never include the app lock password. A downloaded backup has its own optional password.

On devices that support it, **Set up passkey** lets you unlock with Face ID, a fingerprint or the device passcode. Your password keeps working. Changing the password removes the passkey, so set it up again afterwards.

## Backups and imports

When Worktime detects damaged records, save a recovery copy before erasing them. For encrypted records the option appears on the lock screen when damage can be distinguished from an incorrect password. The copy preserves binary fields as Base64. Treat it as sensitive and keep it separate from normal backups. Worktime cannot import a damaged copy.

Worktime suggests a backup two weeks after your first shift, then monthly when shifts or work settings have changed. This includes edits to older shifts. **Suggest a password** creates a random password of 20 characters. Save it in a password manager before you continue.

Check that the file has finished saving before selecting **I saved the file**. The browser does not tell Worktime whether you kept the download. Cancel if the file is missing. Only a confirmed download updates the backup date. Earlier versions recorded download attempts, so those dates are no longer shown as confirmed.

Restoring a file records a separate restore date. If App lock is on, the restored log keeps the current lock. Otherwise, an encrypted backup defaults to **Set up app lock**. Choose a separate password for this device to encrypt the log before saving it. Choosing **Store without encryption** requires an extra confirmation.

Use **Settings → Backup and restore** to download a JSON backup regularly. It includes all shifts, the active timer and your settings. Restoring a backup replaces the current data after confirmation. Choose **Encrypt and save** and use a unique password of at least 12 characters. Worktime uses the Web Crypto API over HTTPS or localhost. Each backup uses AES-256-GCM with a fresh 96-bit IV and PBKDF2-HMAC-SHA-256 with 600,000 iterations and a random 128-bit salt. Keep the password in a password manager. It cannot be recovered.

Plain JSON backups from earlier releases still work. **Download without encryption** and CSV produce readable files. Password protection only covers the encrypted download. Anyone using the same browser profile can view the local records unless app lock is on. See [SECURITY.md](SECURITY.md) for advice on shared devices and reporting concerns.

To start from scratch, choose **Settings → Start over → Erase all data** and type `ERASE`. This removes all shifts, notes, settings, the active timer and app lock from the browser, in every open tab. It cannot be undone, so save a backup first if you may need the data. Downloaded files are not affected.

Data does not sync between devices, browser profiles or origins. Clearing site data, leaving private browsing or browser storage cleanup may erase your records. Worktime asks the browser for persistent storage when you first save, which the browser may decline. Back up your data before switching browsers or moving to a new address.

CSV exports contain completed shifts. Importing adds shifts to the time log. Invalid or overlapping shifts cancel the entire import. Use UTF-8 and separate columns with commas, semicolons or tabs. The required columns are `Date`, `Start` and `End`. Provide `EndDate` for overnight shifts.

```csv
Date,Start,EndDate,End,Break_min,Note
2026-03-18,08:00,2026-03-18,16:30,30,Office
```

The optional `Project` column takes up to 60 characters.

The import limit is 12 MiB per file, with up to 20,000 shifts or 8 MiB of records in the time log, 256 breaks per shift and 2,000 characters per note. The importer validates the entire file before asking for confirmation. Use the documented column names or a full export from an earlier release.

CSV times are local. Worktime recalculates `Lunch_min` and `Work_min` on import. Recorded break timestamps are stored in `BreakIntervals`. Clear that field to use `Break_min` instead. Exported notes and projects get an apostrophe before text that a spreadsheet could run as a formula. Import removes it. Use JSON for exact timestamps across time zones or daylight saving transitions.

## Testing and deployment

```sh
npm test
npm run build
npm run preview
```

The browser tests run against the build in Chromium, Firefox and WebKit, the engine behind Safari. Install the browsers once with `npx playwright install`, then run `npm run test:browser`. Passkeys and offline use are only tested in Chromium.

Deploy the contents of `dist/` to a static HTTPS server. The build uses relative asset URLs so that it works in a project subdirectory.

## CI and delivery

Pull requests to `main` run version validation, an npm audit that fails on high or critical advisories, tests and a production build on Node.js 24, and the browser tests. Delivery runs only for the current commit on `main` after verification. Release and deployment jobs consume the built files without executing package scripts with write access.

Every verified main build updates the static files on `gh-pages`. To serve the site, open **Settings → Pages**, choose **GitHub Actions** as the source, then run **CI and delivery** on `main`. When Pages is disabled, the workflow stages the files and skips public deployment. The GitHub Actions token does not trigger branch-based Pages builds.

## Releases

Use [Semantic Versioning](https://semver.org/). Choose `patch` for compatible fixes, `minor` for compatible features, or `major` for breaking changes. To prepare a patch release on a branch, run the following commands.

```sh
npm version patch --no-git-tag-version
node scripts/version.js
npm test
npm run build
git add package.json package-lock.json
git commit -m "chore: bump patch version"
```

Merge the change into `main`. CI checks both manifests against existing version tags. An unpublished version creates a `vX.Y.Z` tag and GitHub release with generated notes, a deployable ZIP, a SHA-256 checksum and signed build provenance. An unchanged version skips release creation. Lower versions fail validation. A version such as `1.0.0-rc.1` creates a prerelease. Build metadata is excluded from release identifiers. Do not tag manually before CI runs. Nothing is published to npm.

Releases from 0.3.1 are signed through [Sigstore](https://www.sigstore.dev/) with the identity of the CI workflow, so there is no private key to store or leak. Use the [GitHub CLI](https://cli.github.com/) to confirm that this repository built the ZIP from `main`:

```sh
gh attestation verify worktime-vX.Y.Z.zip --repo 636B65/worktime \
  --signer-workflow 636B65/worktime/.github/workflows/ci.yml --source-ref refs/heads/main
```

Replace `X.Y.Z` with the release version. To use the downloaded signature, add `--bundle worktime-vX.Y.Z.zip.intoto.jsonl`. The checksum only detects a damaged download. Check it with `sha256sum -c worktime-vX.Y.Z.zip.sha256`.

## Dependency and code security

- Dependabot checks npm dependencies and GitHub Actions weekly on Mondays. Compatible minor and patch updates are grouped per ecosystem. Enable Dependabot alerts and security updates separately in the repository security settings.
- [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/636B65/worktime) rates the repository's security practices on every push to `main` and weekly. The results are public.
- GitHub manages CodeQL through its default setup for JavaScript/TypeScript and GitHub Actions. Review results under **Security → Code scanning**. To switch to a custom CodeQL workflow, first change the repository to advanced setup.

## License and credits

Worktime is available under the [MIT License](LICENSE.md). Third-party work retains its own terms.

| Browser component | Purpose | License |
| --- | --- | --- |
| [Inter via Fontsource](https://www.npmjs.com/package/@fontsource-variable/inter) | Typeface | SIL Open Font License 1.1 |
| [idb](https://www.npmjs.com/package/idb) | IndexedDB access | ISC |
| [Lucide](https://www.npmjs.com/package/lucide) | Icons | ISC and MIT for icons derived from Feather |
| [Papa Parse](https://www.npmjs.com/package/papaparse) | CSV import and export | MIT |

The [license page](https://636b65.github.io/worktime/licenses.html) includes the original notices, all locked npm packages including platform-specific build dependencies and the GitHub Actions used by CI. Each build generates this page and [licenses.txt](https://636b65.github.io/worktime/licenses.txt) from the lockfile, the installed packages and the workflow. Both files ship with the web release.
