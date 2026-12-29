---
id: IG-17
title: Reconnect the panel automatically on Instagram navigation and refresh
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T12:22:24Z'
updated_date: '2026-12-29T12:58:26Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Refreshing the active Instagram tab or moving between Home and the signed-in profile disconnects the panel and requires a manual Reconnect for each page change.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Automatically verify the active Instagram document on initial load, refresh, same-document navigation, tab return and Home/profile transitions. Tolerate delayed page data; keep manual recovery available.
- [x] #2 Invalidate old connections and pending work on navigation, verify identity before restoring account-specific settings and reviews, and never resume a run or live consent automatically. Ignore unrelated background pages and preserve in-session list navigation.
- [x] #3 Exercise navigation, reload, cancellation and account isolation without live Instagram actions. Update connection guidance.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the existing Chrome tab events to invalidate stale attachments, cancel pending work and schedule one fresh check of the active supported tab in this window. Handle SPA URL changes, document reloads, delayed hydration and tab return. Preserve owner-only cleanup dialog navigation and use fresh identity checks before restoring saved state. Do not retry live actions or enable live mode. Verify the panel through intercepted navigation and cancellation tests.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Activation, refresh and supported URL changes invalidate the previous attachment and schedule an active-document check. The panel aborts stale probes and runs, rechecks identity before restoring saved state, and clears live consent. Independent review caught the need to stop a pending reload before exempting incidental profile list URL changes. Added cancellation and document binding tests, including a late viewer record for the same owner. Strict TypeScript and the 46-test offline suite passed.

A slow intercepted refresh showed Chrome can emit tabs.onUpdated only when the replacement document commits, even though tabs.query already has a pendingUrl. A pre-commit beforeunload notice in the isolated page now immediately invalidates queued page operations and cancels the bound panel. The panel checks the exact sending document and tab. A pending navigation also blocks a fresh connection or live step. No permissions added. The corresponding offline tests bring the suite to 48 passing.

The extracted 2.0.2 extension passed initial attachment, refresh while a provider decision was pending, tab return, unrelated background reloads, same-document account and route changes, Home/profile round trips and list history changes. Two held reloads verified cancellation of an active cleanup and a pending settings read before a new document arrived. The active tab is checked again before publishing the connection. Inspected both narrow panel color schemes and the disconnected message.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The panel automatically rechecks the active account and restores eligible settings and drafts. Navigation cancels stale work and clears live consent. Reconnect remains available for manual recovery. Code review, strict TypeScript, 48 offline tests and the extracted ZIP in intercepted Chromium passed. No live Instagram actions were sent.
<!-- SECTION:FINAL_SUMMARY:END -->
