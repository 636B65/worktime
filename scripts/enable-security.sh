#!/usr/bin/env bash
# Run locally from a trusted checkout using an administrator's GitHub CLI session.
set -euo pipefail
cd "$(dirname "$0")/.."
repo=repos/636B65/worktime
api() { gh api --hostname github.com "$@"; }

command -v jq >/dev/null || { echo 'Install jq before running this script.' >&2; exit 1; }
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
# A pre-existing ruleset may predate the browser matrix or target another branch.
api "$repo/rules/branches/main" --paginate | jq -es --slurpfile policy docs/main-ruleset.json '
  add as $active |
  def applied($type): $active[] | select(.type == $type);
  def requirements($type): $policy[0].rules[] | select(.type == $type) | .parameters;
  [
    (if any(applied("pull_request"); .parameters.required_review_thread_resolution)
      then empty else "pull request with resolved conversations" end),
    (if any(applied("required_status_checks"); .parameters.strict_required_status_checks_policy)
      then empty else "up-to-date status checks" end),
    (requirements("required_status_checks").required_status_checks[] as $check |
      if any(applied("required_status_checks").parameters.required_status_checks[];
        .context == $check.context and .integration_id == $check.integration_id)
      then empty else $check.context end),
    (requirements("code_scanning").code_scanning_tools[] as $tool |
      if any(applied("code_scanning").parameters.code_scanning_tools[];
        .tool == $tool.tool and .alerts_threshold == $tool.alerts_threshold and
        .security_alerts_threshold == $tool.security_alerts_threshold)
      then empty else $tool.tool end),
    (("deletion", "non_fast_forward") as $type |
      if any(applied($type); true) then empty else $type end)
  ] |
  if length == 0 then true else error("Review main rules against docs/main-ruleset.json: " + join(", ")) end
' >/dev/null

echo 'Enabling private vulnerability reporting'
api -X PUT "$repo/private-vulnerability-reporting"
echo 'Enabling immutable releases for future releases'
api -X PUT "$repo/immutable-releases"
echo 'Enabling Dependabot alerts and automatic security fixes'
api -X PUT "$repo/vulnerability-alerts"
api -X PUT "$repo/automated-security-fixes"
echo 'Enabling secret scanning and push protection'
api -X PATCH "$repo" -f 'security_and_analysis[secret_scanning][status]=enabled' \
  -f 'security_and_analysis[secret_scanning_push_protection][status]=enabled' --jq '.security_and_analysis'
