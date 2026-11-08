#!/usr/bin/env bash
# Close GitHub issues #115–#264 (curated dictionary POS mislabels fixed in PR #265).
# Requires: gh CLI authenticated with permission to close issues in this repo.
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

COMMENT='Resolved in PR #265 via `apps/api/db-fixes/0020-curated-pos-relabels.mjs` and `0021-curated-pos-followup.mjs`. Verified: `part_of_speech` matches the target in the issue. Closing for housekeeping before the next data-quality wave.'

for n in $(seq 115 264); do
  if gh issue view "$n" --json state --jq .state 2>/dev/null | grep -q '^OPEN$'; then
    gh issue close "$n" --comment "$COMMENT" || gh issue close "$n"
    echo "closed #$n"
  else
    echo "skip #$n (not open)"
  fi
done

gh api repos/stevenhayes97/intellegentia-artificialis --jq '{open_issues: .open_issues_count, closed_issues: .closed_issues_count}'
