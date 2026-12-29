---
id: IG-6
title: Run feed matching without AI and avoid unnecessary model calls
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-29T08:49:01Z'
updated_date: '2026-12-29T09:01:41Z'
labels: []
dependencies: []
type: feature
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use local matching when no AI decision is needed and avoid paying for posts with no eligible actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Provide a rules-only selection for likes and saves with explicit targeting and no generated comments or model calls.
- [x] #2 Apply eligibility, caps, duplicate checks and cooldowns before contacting any model.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the existing phrase and creator filters for a local rules-only provider requiring positive targets. Check controls, previous attempts, budgets and cooldowns before AI; keep the final recheck.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Rules only uses existing creator/phrase matching for Likes and Saves. Eligibility, history, caps and cooldowns run before AI. Unit and browser tests counted zero decision requests for local matches and blocked posts and one for two same-creator posts under a comment cooldown.
<!-- SECTION:FINAL_SUMMARY:END -->
