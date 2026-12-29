---
id: IG-18
title: Restore follower comparison on current Instagram profiles
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T12:22:37Z'
updated_date: '2026-12-29T12:58:26Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Even after identifying the signed-in owner, the panel leaves Compare disabled when Instagram changes the profile header, moves editing controls, loads the lists late or renders their totals in separate elements.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 An identified owner can start comparison from their profile without a specific Edit profile anchor, including late data, split count labels, grouped numbers and compact layouts. Give a specific reason and a retry path for missing evidence.
- [x] #2 Verify the owner and both lists, recognize actual relationship controls and read scrolling rows. Never infer absence or permit a live change from ambiguous, conflicting, stale, incomplete or unverified list data.
- [x] #3 Exercise the working comparison and its failure cases with realistic intercepted profiles, maintaining per-account protections and documenting the boundaries.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Separate owner verification from profile layout. Resolve owner-specific list controls and exact totals from current visible links, accessible labels, titles and grouped text, including outside a header. Recheck when Compare is selected and handle late page content without manual reconnection. Make failure and retry paths specific. Read scrolling lists conservatively and require verified totals and stable ownership for non-mutual results or live operations. Exercise current and legacy layouts, incomplete lists and dispatch guards.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Compare refreshes missing totals for an identified owner. Profile links no longer require a particular Edit profile header. Checked owner-specific routes, compact owner controls, split totals, grouped integers, compatible exact titles and delayed scrolling rows. Independent review led to checking dialog ownership, rejecting contradictory rounded labels and verifying both totals again after the lists close, including zero totals. Lists with missing rows remain ineligible. Strict TypeScript and the 46-test offline suite passed.

The extracted 2.0.2 extension compared both scrolling lists after a delayed viewer and localized totals arrived outside a profile header. Checked owner-scoped buttons, split labels, 1.2K with a compatible 1,234 title, a conflicting title, an unrelated profile, unbound dialogs and incomplete lists. An owner URL or explicit control-to-dialog binding is required. Existing stale relationship, changed target, confirmation and read-only protections all passed in interrupted and normal sessions.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Compare is available once the owner is identified. It rechecks exact totals, scrolls and verifies both lists and explains missing evidence. Unverified or incomplete lists yield no relationship classifications. Updated guidance and reviewed the cleanup screenshot. Strict TypeScript, 48 offline tests and packaged Chromium passed on intercepted pages. Real signed-in markup remains unverified.
<!-- SECTION:FINAL_SUMMARY:END -->
