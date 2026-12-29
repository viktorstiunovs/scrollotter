---
id: IG-13
title: Harden feed and cleanup execution and explain skipped posts
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T10:00:58Z'
updated_date: '2026-12-29T10:45:28Z'
labels:
  - v2
dependencies: []
priority: high
type: enhancement
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DOM changes and stale reviews can leave uncertain action state. Users need trustworthy checks, intelligible skip information and control of a paused run.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Ambiguous or stale identity, review, controls or relationship evidence cannot cause a new action.
- [x] #2 Pause and cancellation work at dispatch boundaries, reservations survive uncertainty, and a failure never triggers another provider or a duplicate.
- [x] #3 The side panel explains skipped posts and account readiness; tests cover failures and recovery.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Type and review the isolated feed/profile functions, require exact identity/control evidence, test changed and ambiguous pages. Recheck cancellation, pause, timing, review expiry and action reservation at dispatch. Surface useful per-run diagnostics and stale data guidance.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Independent Terra review found a pause race between provider checks and inference and a possible ordering issue between review edits and discard. Rechecked pause immediately before model work and serialized review writes. Profile and feed evidence checks and dispatch tests continue.

The packaged Chromium run passed. A second review found three remaining risks: an unrelated avatar beside the navigation links could identify the wrong owner, a follower swap could keep totals unchanged between checks, and queued script injection could outlast a review. Requiring explicit Profile or switch evidence, rechecking after pacing for each target, and checking deadlines in the injected page address these cases.

Additional evidence: the deadline uses the actual list read and cannot be refreshed by pausing while the dialog closes. Both follow-back and unfollow now have an expiry regression. The final prompt rechecks the target row, including a conflicting “Follows you” label. Offline suite: 34 passed.

Final clean-clone Chromium run passed the target changing to a mutual follow during the unfollow prompt, an equal-count follower swap, ambiguous accounts, expired draft and click injection, recovery, cancellation and no-retry protections. Independent review and the new offline deadline test passed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Require explicit owner evidence and a unique target. Recheck the open relationship row, prompt, closed-list freshness and review deadline at dispatch. Pause and stop guard pending work; uncertain attempts remain recorded. Verified with offline and packaged Chromium regressions. Instagram can still change server-side between observations.
<!-- SECTION:FINAL_SUMMARY:END -->
