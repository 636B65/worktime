# Security policy

## Reporting a concern

Use [GitHub private vulnerability reporting](https://github.com/636B65/worktime/security/advisories/new) when available. If you cannot open the private form, ask for a private contact channel in a [new issue](https://github.com/636B65/worktime/issues/new). Keep the public request free of sensitive details.

In the private report, include the Worktime version from About, the browser and operating system, the affected feature and the expected and observed behavior. Use fictitious records. Never attach a real time log, a password, tokens or personal data.

Security fixes target the latest version on the default branch. See [releases](https://github.com/636B65/worktime/releases) for published builds.

## Data handling

- Worktime keeps records in IndexedDB. Without app lock, anyone with access to the browser profile can see and edit them. Use a separate profile on shared devices and protect the device with a screen lock.
- Storage is scoped to the origin (scheme, hostname and port). Paths on the same origin share storage. For sensitive records, host Worktime on a dedicated HTTPS origin that runs only trusted code.
- App lock encrypts the stored records and settings with AES-256-GCM. A random 256-bit key encrypts the data. That key is stored only in encrypted form, locked by a key that comes from the password through PBKDF2-HMAC-SHA-256 with 600,000 iterations and a random 128-bit salt. Every encryption uses a fresh 96-bit IV. The key is non-extractable, stays in memory while unlocked and changes when you change the password. The number of saves, the chosen theme and whether a passkey is set up remain readable.
- An optional passkey locks a second copy of the key with a secret from the WebAuthn PRF extension, through HKDF-SHA-256. The device only releases that secret after checking a face, a fingerprint or its passcode. Anyone who can pass that check can open Worktime. Your password manager may sync the passkey to your other devices, but the time log is not synced. Changing the password makes the passkey and older copies of the data useless to each other. Another project on the same origin could ask you to use the passkey, so cancel any passkey prompt you did not start.
- App lock protects a locked time log against reading. It cannot stop someone from deleting the data or replacing it. If Worktime opens without asking for your password, assume that the stored data was replaced. It gives no protection while unlocked, or against malware, browser extensions or untrusted code on the same origin. After you turn it on, older unencrypted copies can remain in the browser's files or in device backups until they are overwritten. Use full-disk encryption as well.
- Encrypted backups and app lock use only symmetric cryptography. Known quantum attacks on RSA and elliptic curves do not apply, and AES-256 keeps a large security margin. Post-quantum algorithms such as ML-KEM replace public-key exchange, which Worktime does not use. The password is the weakest part, so choose a long, random one.
- CSV exports, PDF reports and plain JSON backups are never encrypted. A PDF names the period, the projects and, if you add them, your name and notes. It contains no hidden author, software or time. The backup password is separate from the app lock password. Worktime cannot reset or recover either.
- Worktime has no account server or analytics. The host still receives normal web requests. Time records use the device clock and are editable. They cannot establish an independent audit trail.
- For offline use, a service worker keeps a copy of the app's own files in the browser. It never stores or reads shifts. It rejects files that do not match the checksums of the build, both when saving and each time it uses the copy, because other projects on the same origin can write to that storage. Pages come from the network first so that security fixes arrive at once.
- Notes and project names are excluded from the browser's form history, spelling services and page translation, which could otherwise store or send them. Browser extensions and keyboards may still read what you type.
- **Erase all data** replaces the stored records with an empty time log. As with app lock, traces can remain in the browser's files or in device backups for a while. Clear the site data in the browser as well before handing over a device.
- Back up data before clearing site storage or changing the site address. A restore replaces all records and settings after confirmation. Only import files from sources you trust.

## Maintaining the project

Run `npm ci --ignore-scripts`, `npm audit --audit-level=high`, `npm test`, `npm run build` and `npm run test:browser` on Node.js 24. CI checks the lockfile, dependency advisories, tests and build. GitHub manages CodeQL separately. Review security results before merging.

Repository administrators can import [the main branch ruleset](docs/main-ruleset.json) in **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. Review the settings before saving. The rules require a pull request, resolved conversations, up-to-date successful **Test and build** and **Browser tests** checks for Chromium, Firefox and WebKit, and CodeQL results. They block deletion and force pushes. The rules require no second approver so a sole maintainer can merge after checks pass.

An administrator of 636B65/worktime can run `bash scripts/enable-security.sh` from a trusted checkout with `jq` installed and the GitHub CLI signed in. Review the script and ruleset first. The script installs the main ruleset if missing and checks the rules applied to `main` before changing other settings. If it reports a mismatch, compare the listed checks and CodeQL thresholds with `docs/main-ruleset.json`. Preserve any stronger protections. The script enables private vulnerability reporting, enables immutable releases for future publications, enables Dependabot alerts and automatic security fixes, and enables secret scanning with push protection. It leaves existing rulesets in place. Verify each setting in GitHub, including the applied checks, CodeQL default setup and private vulnerability reporting. Previous releases remain mutable.

Before a release affecting passkeys, use a test profile and fictional shifts on a physical phone. Test setup, cancelling a biometric prompt, unlocking after a restart, password fallback and removing the passkey. Repeat in the installed app if available. Chromium's virtual authenticator only covers simulated device behavior.

Before moving to a dedicated hostname, keep the old address reachable and confirm an encrypted backup. Visit the new origin, restore with App lock, reload and verify the shift count and running timer. Register a new passkey on the new hostname. Keep the original data until those checks pass.

For self-hosting, use HTTPS and serve the build without additional scripts. Do not cache `sw.js` for long. Set the HTTP response headers `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. The built-in HTML policy restricts assets and network connections, and browsers with Trusted Types support reject HTML that bypasses the app's single policy. Worktime also refuses to run inside a frame, because GitHub Pages does not let a project configure that header.
