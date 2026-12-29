---
id: IG-4
title: Review and clean up follower relationships separately from the feed
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-29T08:48:15Z'
updated_date: '2026-12-29T09:01:41Z'
labels: []
dependencies: []
type: feature
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owners need a separate workflow to find people who do not follow back and followers they can follow back.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Compare followers and following for the connected owner and separate non-mutual, follower-only and mutual accounts.
- [x] #2 Select or exclude accounts and explicitly run follow-back or unfollow with target validation, limits, stop and activity records.
- [x] #3 Never treat an incomplete list as proof of absence, and exercise both flows with offline fixtures.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
From the signed-in owner profile, compare the Instagram Followers and Following dialogs against exact profile counts. Show a separate checklist and re-read both lists before an explicit selected run. Validate each account and button, reuse the session lock, spacing, caps and attempt records, and stop on incomplete or ambiguous UI.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added separate no-AI comparison and explicitly selected profile cleanup. Rechecks both lists and target controls, shares follow budgets and uses a separate unfollow cap. Intercepted Chromium verified list mismatch, changed membership, muted mutual actions, follow-back, unfollow, wrong confirmation and Activity. Real Instagram dialogs were not exercised.
<!-- SECTION:FINAL_SUMMARY:END -->
