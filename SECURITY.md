# Security policy

## Reporting a concern

Use [GitHub private vulnerability reporting](https://github.com/636B65/worktime/security/advisories/new) when available. If you cannot open the private form, ask for a private contact channel in a [new issue](https://github.com/636B65/worktime/issues/new). Keep the public request free of sensitive details.

In the private report, include the Worktime version from About, the browser and operating system, the affected feature and the expected and observed behavior. Use fictitious records. Never attach a real time log, a backup password, tokens or personal data.

Security fixes target the latest version on the default branch. See [releases](https://github.com/636B65/worktime/releases) for published builds.

## Data handling

- Worktime keeps records in IndexedDB. Anyone with access to the browser profile can see and edit them. Use a separate profile on shared devices and protect the device with a screen lock.
- Storage is scoped to the origin (scheme, hostname and port). Paths on the same origin share storage. For sensitive records, host Worktime on a dedicated HTTPS origin that runs only trusted code.
- A password protects only the encrypted JSON download. CSV exports, plain JSON backups and the local database have no application-level encryption. Worktime cannot reset or recover a lost backup password.
- Worktime has no account server or analytics. The host still receives normal web requests. Time records use the device clock and are editable. They cannot establish an independent audit trail.
- Back up data before clearing site storage or changing the site address. A restore replaces all records and settings after confirmation. Only import files from sources you trust.

## Maintaining the project

Run `npm ci --ignore-scripts`, `npm audit --audit-level=high`, `npm test` and `npm run build` on Node.js 24. CI checks the lockfile, dependency advisories, tests and build. GitHub manages CodeQL separately. Review security results before merging.

Repository administrators can import [the main branch ruleset](docs/main-ruleset.json) in **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. Review the settings before saving. The rules require a pull request, resolved conversations, an up-to-date successful **Test and build** check, and CodeQL results. They block deletion and force pushes. The rules require no second approver so a sole maintainer can merge after checks pass.

In the repository security settings, verify Dependabot alerts and security updates, secret scanning with push protection, CodeQL default setup and private vulnerability reporting. A file in the repository cannot grant the permissions needed to enable these options.

For self-hosting, use HTTPS and serve the build without additional scripts. Set the HTTP response headers `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. The built-in HTML policy restricts assets and network connections, and browsers with Trusted Types support reject HTML that bypasses the app's single policy. Framing protection requires an HTTP header, which GitHub Pages does not let a project configure.
