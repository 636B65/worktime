# Changelog

Dates follow GitHub publication times in UTC. Each version links to its release.

## Unreleased

- Changed the security setup script to check the active rules on main, report missing checks and enable private vulnerability reporting. [#12](https://github.com/636B65/worktime/pull/12)
- Added this release history, repository instructions and a Worktime skill for coding agents.

## [v0.7.1](https://github.com/636B65/worktime/releases/tag/v0.7.1) — 2026-12-24

- Backup reminders now distinguish confirmed saves from restores and account for edits to older shifts and work settings.
- Restores preserve existing app locks, offer protection before writing to local storage and require confirmation for unencrypted storage. Recovery downloads preserve binary data from damaged encrypted logs.
- Fixed timing issues in WebKit tests for closing dialogs and reloading after clock-out.

## [v0.7.0](https://github.com/636B65/worktime/releases/tag/v0.7.0) — 2026-12-23

- Added weekday schedules, a flex balance with a start date and opening balance, and project assignment, totals, renaming and merging.
- Added on-device PDF reports and installable offline use with integrity checks for cached files.
- Added passkey unlock with a password fallback and migration for older data and backups.
- Reduced the start image to about 100 kB and improved contrast on empty days.
- Made Chromium, Firefox and WebKit tests part of delivery, including an iPhone-sized WebKit project.

## [v0.6.0](https://github.com/636B65/worktime/releases/tag/v0.6.0) — 2026-12-23

- Added backup reminders, password suggestions, password visibility controls and configurable automatic locking.
- Blocked framing, stopped pending unlocks when another tab locks, strengthened new password checks and kept notes out of form history, spell checking and page translation.
- Added recovery downloads for damaged storage, clearer import errors and a fix for restoring shifts that ended immediately after starting.
- Added npm registry signature verification and a seven-day delay for routine dependency updates.

## [v0.5.0](https://github.com/636B65/worktime/releases/tag/v0.5.0) — 2026-12-23

- Added automatic, light and dark themes across the app, lock screen and license pages. Erasing data resets the theme.
- Fixed overlapping date and time fields on iPhone and moved initial dialog focus to the heading.

## [v0.4.0](https://github.com/636B65/worktime/releases/tag/v0.4.0) — 2026-12-23

- Added a fresh start from Settings with a backup option. Erasing records from Settings or the lock screen requires typing ERASE.

## [v0.3.1](https://github.com/636B65/worktime/releases/tag/v0.3.1) — 2026-12-23

- Added signed build provenance to release archives and documented verification.
- Published OpenSSF Scorecard results on pushes to main and weekly. Added status badges and updated license notices.

## [v0.3.0](https://github.com/636B65/worktime/releases/tag/v0.3.0) — 2026-12-23

- Added password-based app lock with AES-256-GCM encryption for local shifts, notes and settings. Keys stay in memory.
- Added automatic and manual locking across tabs, current-password checks for lock changes and an erase option for lost passwords.

## [v0.2.1](https://github.com/636B65/worktime/releases/tag/v0.2.1) — 2026-12-23

- Fixed CSV formula handling in multiline notes and after delimiters. Preserved leading apostrophes on round trips.
- Normalized backup passwords across devices, requested persistent browser storage and enforced Trusted Types in production.

## [v0.2.0](https://github.com/636B65/worktime/releases/tag/v0.2.0) — 2026-12-23

- Added password-protected JSON backups, import validation and size limits, a content security policy and security guidance.
- Added the About view and third-party license notices.
- Switched to GitHub's default CodeQL setup to avoid duplicate scans.

## [v0.1.0](https://github.com/636B65/worktime/releases/tag/v0.1.0) — 2026-12-23

- Introduced browser-local time tracking with a persistent timer, manual shift editing, breaks, notes, reports, CSV transfer and JSON backups.
- Set up weekly dependency checks, tests, builds, semantic version validation, release archives with checksums and GitHub Pages delivery.
