---
id: IG-22
title: Stop live actions across sessions after an Instagram restriction warning
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T17:12:46Z'
updated_date: '2026-12-29T17:41:54Z'
labels: []
dependencies: []
priority: high
type: enhancement
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ScrollOtter stops for some visible notices today, but closing a warning and reconnecting loses the reason to stop. A verified account needs lasting protection across feed actions, reviews, and profile cleanup.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Detect explicit, visible Instagram restriction or security warnings on Home and the owner profile. Stop safely without clicking through, retrying, recording notice text or attributing a warning to an unrelated account.
- [x] #2 Remember the hold per account across reconnects and restarts. Enforce it for automatic and selected feed actions, comment drafts and profile changes. Preserve uncertain reservations and allow safe previews and comparisons after the notice is gone.
- [x] #3 Explain the hold and require a fresh, verified account check and deliberate acknowledgement after resolution. Never restore live consent or restart work. Cover evidence, isolation, persistence and recovery with offline and intercepted browser tests.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Check visible Instagram notices only after confirming the viewer in the document used for the operation.
2. Save an account hold separately from preferences, block every live path and keep uncertain attempts. Require a deliberate, verified recheck to clear.
3. Explain the hold in the existing panel; cover warning and recovery paths offline and in the packaged intercepted browser. Review before release.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Terra reviewed warning attribution, linked and split notices, list rows, cross-panel races and storage failures. Rechecks compare independent saved, temporary and memory values under the same per-handle lock as warning writes. A failed permanent write tries Chrome session storage, then falls back to this panel with a warning. A failed clear retains the fallback.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
ScrollOtter 2.0.4 stops on recognized English account notices, keeps live changes on hold for the verified handle and requires a deliberate recheck. Previews and comparisons remain available after the notice disappears. All 65 offline tests and the extracted ZIP Chromium suite passed, including profile notices, inspection, a warning after a reviewed click, account switching, settings reset and manual recovery. No live Instagram account was used. Wording and layout coverage are necessarily limited.
<!-- SECTION:FINAL_SUMMARY:END -->
