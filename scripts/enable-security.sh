#!/usr/bin/env bash
# Run locally from a trusted checkout using an administrator's GitHub CLI session.
set -euo pipefail
cd "$(dirname "$0")/.."
repo=repos/636B65/worktime
api() { gh api --hostname github.com "$@"; }

if [[ $(api "$repo" --jq '.permissions.admin') != true ]]; then
  echo 'An administrator of 636B65/worktime must run this script.' >&2
  exit 1
fi

# Leave existing rules alone. A differently configured rule needs manual review.
existing=$(api "$repo/rulesets" --paginate --jq '.[] | select(.name == "Protect main") | .enforcement')
if [[ -z "$existing" ]]; then
  api -X POST "$repo/rulesets" --input docs/main-ruleset.json --jq '.enforcement'
elif [[ "$existing" != active ]]; then
  echo 'Review the existing Protect main ruleset in GitHub before continuing.' >&2
  exit 1
fi
api "$repo/rules/branches/main" --jq '.[].type'
if [[ $(api "$repo/branches/main" --jq '.protected') != true ]]; then
  echo 'GitHub did not report active protection on main. Check the ruleset target.' >&2
  exit 1
fi
echo 'Enabling immutable releases for future releases'
api -X PUT "$repo/immutable-releases"
echo 'Enabling Dependabot alerts and automatic security fixes'
api -X PUT "$repo/vulnerability-alerts"
api -X PUT "$repo/automated-security-fixes"
echo 'Enabling secret scanning and push protection'
api -X PATCH "$repo" -f 'security_and_analysis[secret_scanning][status]=enabled' \
  -f 'security_and_analysis[secret_scanning_push_protection][status]=enabled' --jq '.security_and_analysis'
