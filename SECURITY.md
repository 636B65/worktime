# Security policy

## Reporting a concern

Use [GitHub private vulnerability reporting](https://github.com/636B65/worktime/security/advisories/new) when available. If you cannot open the private form, ask for a private contact channel in a [new issue](https://github.com/636B65/worktime/issues/new). Keep the public request free of sensitive details.

In the private report, include the Worktime version from About, the browser and operating system, the affected feature and the expected and observed behavior. Use fictitious records. Never attach a real time log, a password, tokens or personal data.

Security fixes target the latest version on the default branch. See [releases](https://github.com/636B65/worktime/releases) for published builds.

## Data handling

- Worktime keeps records in IndexedDB. Without app lock, anyone with access to the browser profile can see and edit them. Use a separate profile on shared devices and protect the device with a screen lock.
- Storage is scoped to the origin (scheme, hostname and port). Paths on the same origin share storage. For sensitive records, host Worktime on a dedicated HTTPS origin that runs only trusted code.
- App lock encrypts the stored records and settings with AES-256-GCM. The key comes from the password through PBKDF2-HMAC-SHA-256 with 600,000 iterations and a random 128-bit salt. Every save uses a fresh 96-bit IV. The key is non-extractable, stays in memory while unlocked and is never stored. The number of saves and the chosen theme remain readable.
- App lock protects a locked time log against reading. It cannot stop someone from deleting the data or replacing it. If Worktime opens without asking for your password, assume that the stored data was replaced. It gives no protection while unlocked, or against malware, browser extensions or untrusted code on the same origin. After you turn it on, older unencrypted copies can remain in the browser's files or in device backups until they are overwritten. Use full-disk encryption as well.
- Encrypted backups and app lock use only symmetric cryptography. Known quantum attacks on RSA and elliptic curves do not apply, and AES-256 keeps a large security margin. Post-quantum algorithms such as ML-KEM replace public-key exchange, which Worktime does not use. The password is the weakest part, so choose a long, random one.
- CSV exports and plain JSON backups are never encrypted. The backup password is separate from the app lock password. Worktime cannot reset or recover either.
- Worktime has no account server or analytics. The host still receives normal web requests. Time records use the device clock and are editable. They cannot establish an independent audit trail.
- Notes are excluded from the browser's form history, spelling services and page translation, which could otherwise store or send them. Browser extensions and keyboards may still read what you type.
- **Erase all data** replaces the stored records with an empty time log. As with app lock, traces can remain in the browser's files or in device backups for a while. Clear the site data in the browser as well before handing over a device.
- Back up data before clearing site storage or changing the site address. A restore replaces all records and settings after confirmation. Only import files from sources you trust.

## Maintaining the project

Run `npm ci --ignore-scripts`, `npm audit --audit-level=high`, `npm test` and `npm run build` on Node.js 24. CI checks the lockfile, dependency advisories, tests and build. GitHub manages CodeQL separately. Review security results before merging.

Repository administrators can import [the main branch ruleset](docs/main-ruleset.json) in **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. Review the settings before saving. The rules require a pull request, resolved conversations, an up-to-date successful **Test and build** check, and CodeQL results. They block deletion and force pushes. The rules require no second approver so a sole maintainer can merge after checks pass.

In the repository security settings, verify Dependabot alerts and security updates, secret scanning with push protection, CodeQL default setup and private vulnerability reporting. A file in the repository cannot grant the permissions needed to enable these options.

For self-hosting, use HTTPS and serve the build without additional scripts. Set the HTTP response headers `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. The built-in HTML policy restricts assets and network connections, and browsers with Trusted Types support reject HTML that bypasses the app's single policy. Worktime also refuses to run inside a frame, because GitHub Pages does not let a project configure that header.
