# Working on Worktime

For any requested change to 636B65/worktime, carry it through branch, tests, pull request and merge into main without asking for routine confirmation. Follow any narrower request, including review-only or draft work. Answer questions without creating changes.

Read the [Worktime skill](.agents/skills/worktime/SKILL.md) for the code map and test commands, even if your client does not load skills automatically. See [README.md](README.md) for product behavior and [SECURITY.md](SECURITY.md) for privacy, recovery and release constraints.

## Delivery

1. Inspect the working tree and fetch the latest main. Start a descriptive task branch from origin/main. Preserve unrelated edits, using a separate worktree when needed. Never push directly to main.
2. Implement the requested change and regression tests. Record noteworthy changes under Unreleased in [CHANGELOG.md](CHANGELOG.md). Update related documentation. Keep package versions unchanged for documentation alone.
3. Run the skill's checks. Review the diff, commit only intended files, push the branch and open a GitHub pull request targeting main. This is the merge request. Describe the change, tests and limitations. Use CI for checks unavailable locally.
4. Monitor the latest PR commit. Require successful Test and build, Browser tests (chromium), Browser tests (firefox), Browser tests (webkit), CodeQL clearance and all other applicable checks. Jobs restricted to delivery after merge can be skipped. Missing, cancelled or pending tests do not count as passing.
5. Fix failures within scope, push and recheck. If main moves, update the branch as required and verify the new head. Respect reviews, unresolved conversations and protection rules. Never bypass checks, use admin overrides or weaken tests to merge.
6. Once green and eligible, squash-merge automatically without another prompt. Pin the merge to the verified head SHA. Verify the merged commit on main, check delivery and report the PR link, commit and results. If blocked by access, external approval or an unresolved failure, leave the PR open and report the blocker.

A merge may deploy Pages. Leave repository administration, credentials and unrelated releases alone unless specifically requested. Keep these instructions and the skill current as the project evolves.
