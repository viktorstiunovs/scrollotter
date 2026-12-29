---
id: IG-2
title: Filter by visible likes and limit repeat comments per creator
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-29T08:48:04Z'
updated_date: '2026-12-29T09:01:41Z'
labels: []
dependencies: []
type: feature
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owners need to skip popular posts and avoid commenting on multiple recent videos from one creator.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An optional skip-at threshold handles missing and rounded counts safely and rechecks reviewed posts.
- [x] #2 An adjustable rolling creator cooldown uses account-specific attempts including previews and uncertain sends, without suppressing other eligible actions.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Read only explicitly labeled counts in the post action area. Skip unknown counts when a threshold is set. Use scoped, timestamped history for a rolling creator comment cooldown; recheck filters at dispatch.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added exact like threshold and per-creator rolling comment cooldown. Verified hidden/rounded totals, crossing the threshold after preview, prior uncertain attempts, creator/account scope and simulated cooldown in unit and intercepted browser tests.
<!-- SECTION:FINAL_SUMMARY:END -->
