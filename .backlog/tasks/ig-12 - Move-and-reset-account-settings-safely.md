---
id: IG-12
title: Move and reset account settings safely
status: Done
assignee:
  - '@astra'
created_date: '2026-12-29T10:00:58Z'
updated_date: '2026-12-29T10:44:00Z'
labels:
  - v2
dependencies: []
priority: medium
type: enhancement
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Moving to another machine should not require retyping a long list of filters. Invalid data, secrets, other accounts and live approvals must stay out of preference transfers.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Versioned JSON export and import validate recognized types, ranges and limits; invalid files cannot partially change preferences.
- [x] #2 The user can review staged changes or reset preferences without losing activity or enabling live mode or a remote provider.
- [x] #3 Migration and malformed-input tests cover account isolation and safe defaults.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use a single typed preference schema to validate local and imported settings. Export a size-bounded versioned JSON file per account, stage imports/reset for review, clear live consent and require explicit provider selection. Preserve attempts and verify malformed and legacy cases.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Added a shared typed schema for saved preferences and complete versioned JSON transfers. Imports use a whitelist and 64 KiB limit, stage for review, clear live consent and choose Rules only. Unscoped legacy settings require explicit review.

Fixed a review finding: previewing an imported or reset configuration previously triggered ordinary preference auto-save. Staged previews now stay temporary until Save settings, and staged live sessions require that explicit save.

Verified JSON download, invalid file handling, reset, import, legacy preferences, isolated history and account data, unsaved previews and refusal to run live until explicit save in packaged Chromium. Offline parser tests cover strict bounds, malformed structures and excluded fields.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added validated settings transfers and staged resets. Provider identity, live consent, review drafts and activity are excluded. Imports start in Rules only. Offline and intercepted browser tests passed, including explicit-save and cross-account checks. Exported filters and instructions remain private user data.
<!-- SECTION:FINAL_SUMMARY:END -->
