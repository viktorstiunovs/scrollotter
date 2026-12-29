---
id: IG-19
title: Recover reviewed posts that Instagram unloads while scrolling
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T16:04:38Z'
updated_date: '2026-12-29T16:21:55Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The scanner now reaches longer feeds, but both Show in feed and a reviewed selection immediately skip an earlier post if Instagram has removed its article to save memory. The user can lose the ability to inspect or act on most matches in a single preview.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Use a bounded, document-local scroll hint to rediscover an unloaded post from the same feed during inspection or reviewed execution. A post that is already loaded follows the existing direct path.
- [x] #2 Always re-read the post. Missing, changed, duplicated, expired or unverified targets get no dispatch, replacement, extra provider call or retry of any action. Respect pause, stop, navigation and active-account checks.
- [x] #3 Cover recovery and refusal with isolated tests and explain the limitation in the installation guide.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Remember only recent feed positions inside the current Instagram document. On a missing reviewed post, scroll once and briefly wait for the article to return, using the existing identity and content checks every time. Share the behavior between inspection and selected runs; test replacement, duplicates, cancellation, expiry and changed content.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Each sampled post records its vertical offset in the isolated document, keyed by feed pane, handle and post ID for the current pass. A missing review gets one reposition and up to ten read-only probes over two seconds. A present but changed or duplicate ID is immediately ineligible. Off-target articles only contribute duplicate evidence during checks. Unit tests cover mount delays, changed thresholds, timeouts, pause, stop and expiry.

Independent review caught an expiry gap in previews without suggestions. All-skipped results now expire after 30 minutes as well. A delayed expiry timer cannot permit a newly requested inspection of an expired result. Browser fixtures also cover duplicate and changed posts reappearing at the original position.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Show in feed and reviewed selections can recover unloaded articles from a position in the same document. Each reappearing article must pass all identity, content and action checks; the hint disappears on refresh. Offline tests and intercepted Chromium covered delayed remount, duplicates, changed text, fresh thresholds, stop and expiry. The recovered selection sent a single simulated Like with zero AI calls. Documented recovery limits in the README.
<!-- SECTION:FINAL_SUMMARY:END -->
