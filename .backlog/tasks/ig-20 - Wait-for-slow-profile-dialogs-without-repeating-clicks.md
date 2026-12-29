---
id: IG-20
title: Wait for slow profile dialogs without repeating clicks
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T16:05:00Z'
updated_date: '2026-12-29T16:22:25Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Cleanup waits a fixed 350 ms after closing lists and 450 ms before confirming an unfollow. A slower render fails otherwise valid work, and closing the last list is never verified. A delay must never become permission to try a live click twice.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Detect when the verified list actually closed and the owner route returned. Wait through a delayed matching prompt with read-only checks, bounded time and an actionable timeout.
- [x] #2 Click each control only once. Reject unrelated dialogs, lost owner evidence, conflicting controls and changed targets. Preserve freshness, cancellation, pacing, single tab and uncertain attempt protection.
- [x] #3 Cover delayed transitions, cancellation, stale evidence and one-shot dispatch with offline and intercepted Chromium cases.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Add read-only profile checks for a closing list and a pending unfollow prompt. Use short cancelable waits only between checks, revalidate the real prompt, and leave all click commands one-shot. Exercise slow and conflicting dialogs, stop and expiry with focused tests and a packaged browser pass.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added short read-only checks for the profile route and closing list, as well as a verified unfollow prompt. Delayed dialogs have a limited number of checks; clicks and confirmations remain single attempts. A failed or interrupted confirmation retains its reservation. Reviewed the dialog count guard and corrected ambiguous or contradictory controls before packaging. Offline regressions cover timeouts, stop and stale evidence.

Independent review identified a prompt that mounts as an empty dialog before its content loads. Read-only checks now wait for a blank shell or an explicit loading state, and recheck the full visible question, account mentions, unambiguous button, freshness and owner immediately before dispatch. Added fixtures for both list-closing event orders and conflicting button labels.

Final review also covered a verified question that initially shows only Cancel while busy. Checks wait for the full confirmation to render. A populated mismatch still stops immediately. The reviewer confirmed the fix.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Replaced fixed waits with up to 30 read-only checks for list closure and the matching unfollow prompt. Clicks and confirmations remain single attempts. The extracted 2.0.3 ZIP passed intercepted Chromium with delayed routes, empty and busy prompts, Cancel before Unfollow, and conflicting labels. Offline tests confirmed timeouts, stop, stale evidence and retained reservations. No live Instagram actions were sent.
<!-- SECTION:FINAL_SUMMARY:END -->
