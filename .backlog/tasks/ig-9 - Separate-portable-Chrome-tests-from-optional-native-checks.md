---
id: IG-9
title: Separate portable Chrome tests from optional native checks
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
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The browser test currently copies a Mac registration and requires an installed Apple model. Contributors need a deterministic test with no personal account, model, or live requests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The default Chromium suite runs on intercepted fixtures without a native registration or real network calls.
- [x] #2 An opt-in native check is isolated and existing action, review and cleanup regressions remain covered.
- [x] #3 Explicit fixtures cover fresh rules-only settings, previous accounts and missing providers.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Separate the opt-in Mac smoke test. Keep network interception and existing regressions, add explicit fresh-install rules, saved account, unavailable native provider and simulated decision cases. Exercise the packaged UI at the final integration checkpoint.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Chrome tests now intercept HTTP and HTTPS and use deterministic fixtures for permissions, Chrome AI availability and progress, desktop provider results, settings import/reset, consent resets, duplicate posts and cleanup. The Apple smoke check is separate and validates its registration and reply.

Ran the unpacked release from a fresh clone in disposable Chromium. The fixture suite passed, including profile and review failures, migration, missing helpers, rules-only, sample decisions, Chrome AI setup, cancellation and exports. The optional Apple-only smoke test passed separately with synthetic data.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Separated portable, fully intercepted browser verification from the opt-in Mac smoke test. Both checks passed. Browser tests simulate provider responses and page markup; they never sign in to a real Instagram account.
<!-- SECTION:FINAL_SUMMARY:END -->
