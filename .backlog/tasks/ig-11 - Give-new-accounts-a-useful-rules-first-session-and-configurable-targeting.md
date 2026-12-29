---
id: IG-11
title: Give new accounts a useful rules-first session and configurable targeting
status: Done
assignee:
  - '@astra'
created_date: '2026-12-29T10:00:58Z'
updated_date: '2026-12-29T10:44:00Z'
labels:
  - v2
dependencies: []
priority: high
type: enhancement
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
New Chrome users should be able to preview relevant posts straight away, tune their audience and choose when to spend model calls without a Mac.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 New accounts default to preview with local positive targeting accessible from Session, and optional providers do not interfere with cleanup.
- [x] #2 Phrase precision, working days and a per-session AI budget are configurable, enforced and tested before model requests.
- [x] #3 Existing per-account preferences survive and no settings save or provider change restores live consent.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Lead with Rules only and editable positive filters in Session. Extend the shared rules with precise text matching, local weekdays and a per-session model budget. Use explicit action opt-ins and upgrade existing settings without persisting live consent. Add focused rule and UI tests.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Rules only leads fresh sessions with Like enabled. Added per-account phrase precision and all-phrase matching, overnight weekday windows, and a model request ceiling. The panel now stages an explicit permission grant for optional desktop access.

Narrow-panel review identified a broken Reconnect label and a focus risk when the same textarea was reattached on every keystroke. Kept the label on one line, guarded reparenting, added typed-key regression coverage and grouped longer rule controls into collapsible sections.

Reviewed light and dark screenshots at 320 pixels. The packaged browser test typed the phrase one key at a time, verified focus and live-consent clearing, completed a zero-AI preview and exercised profile cleanup with no model requests. Offline tests confirmed Unicode phrase boundaries, exclusions, overnight working days and budget exhaustion.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
New accounts can preview and filter by creator or phrase immediately. Added exact and all-phrase matching, local working days, AI request budgets and clearer control groups. Confirmed existing settings, safe preview defaults and consent reset in the intercepted browser suite. No live Instagram activity was used.
<!-- SECTION:FINAL_SUMMARY:END -->
