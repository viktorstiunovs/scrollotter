---
id: IG-3
title: Configure a range for time between actions
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-29T08:48:09Z'
updated_date: '2026-12-29T09:01:41Z'
labels: []
dependencies: []
type: feature
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Allow flexible pacing rather than a single fixed interval.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Support optional extra wait time within a visible range, preserving the existing minimum, limits, pause and immediate stop.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Add optional extra seconds sampled once per interval, never reducing the configured minimum. Share interruptible wait logic with cleanup.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added optional bounded extra wait and a visible range, defaulting to zero extra. Unit tests cover the bounds; Chromium verified minimum spacing, pause/resume and cancelling long waits.
<!-- SECTION:FINAL_SUMMARY:END -->
