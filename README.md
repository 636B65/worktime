# Worktime

Worktime is a mobile-first time tracker for the web. It stores shifts and settings in IndexedDB in the current browser. No sign-in or backend is required.

## Getting started

Use Node.js 24 and npm. Install the dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To test on a phone on the same trusted network, run `npm run dev -- --host 0.0.0.0` and use the computer’s network address.

## Tracking time

- **Overview** shows time worked today after breaks. Clock in when you start and clock out when you finish. The timer uses stored timestamps, so you can close the browser during your shift. Open the same site in the same browser to resume.
- **Time log** lists shifts by month. Add a shift manually or select the pencil to edit or delete a completed shift. Shifts cannot overlap.
- **Reports** compares hours worked against your target for the full week, month or year. Select the period label to return to the current period.
- **Settings** starts with a target of eight hours each weekday, including public holidays. Weeks start on Monday. Overnight shifts split at local midnight. A manual break with no timestamps is distributed proportionally across the days of a shift.

Automatic lunch deduction is off by default. When enabled, it initially deducts 30 minutes once the day’s combined shifts exceed five hours. Recorded breaks count towards that deduction. For example, a 20-minute break leaves only 10 minutes to deduct. You can change both the threshold and the lunch duration. Settings apply to past shifts too.

## Backups and imports

Use **Settings → Backup and restore** to download a JSON backup regularly. It includes all shifts, the active timer and your settings. Restoring a backup replaces the current data after confirmation. The file is unencrypted, so store it securely.

Data does not sync between devices, browser profiles or origins. Clearing site data, leaving private browsing or browser storage cleanup may erase your records. Back up your data before switching browsers or moving to a new address.

CSV exports contain completed shifts. Importing adds shifts to the time log. Invalid or overlapping shifts cancel the entire import. Use UTF-8 and separate columns with commas, semicolons or tabs. The required columns are `Date`, `Start` and `End`. Provide `EndDate` for overnight shifts.

```csv
Date,Start,EndDate,End,Break_min,Note
2026-03-18,08:00,2026-03-18,16:30,30,Office
```

CSV times are local. Worktime recalculates `Lunch_min` and `Work_min` on import. Recorded break timestamps are stored in `BreakIntervals`. Clear that field to use `Break_min` instead. Use JSON for exact timestamps across time zones or daylight saving transitions.

## Testing and deployment

```sh
npm test
npm run build
npm run preview
```

Deploy the contents of `dist/` to a static HTTPS server. The build uses relative asset URLs so that it works in a project subdirectory. For GitHub Pages, publish the built files from the root of the `gh-pages` branch. Keep `.nojekyll` and third-party licence notices in that branch.
