---
id: IG-23
title: Share a rolling 24-hour action limit across feed and profile changes
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T17:14:07Z'
updated_date: '2026-12-29T17:41:54Z'
labels: []
dependencies: []
priority: high
type: enhancement
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Separate local-day limits allow multiple types of live activity and adjacent sessions around midnight to stack. Give each account one shared rolling limit that counts uncertain attempts. This is a user budget, not an Instagram safety guarantee.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Honor a configurable shared limit over the preceding 24 hours for feed, reviewed selections, follow-backs and unfollows, in addition to the current per-action limits. Zero stops live changes. Do not send a draft or make an AI decision for actions already over budget.
- [x] #2 Preview with the same remaining capacity across posts and within one post. Show the shared allowance in Rules, Activity and profile selection. Maintain legacy preferences and settings file support without including account history or safety holds.
- [x] #3 Verify mixed actions, an exhausted budget, uncertain attempts, local midnight and 24-hour boundaries, settings migration and user-facing behavior with offline tests and the packaged intercepted browser.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a validated rolling total to stored settings and support complete old transfer files. Count all attempted actions over a moving 24-hour window.
2. Apply the remaining slots to each post, live and reviewed requests, AI preflight and cleanup selections. Show both counters.
3. Test the cross-midnight boundaries, mixed action cases and both UIs; review and verify the packaged runtime.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The existing feed-session Web Lock serializes live runs and history reads. A second session cannot reserve the same last slot. Terra reviewed the limit checks and UI. Offline tests cover the exact rolling boundary, midnight, mixed actions, uncertain attempts, zero capacity, preflight and complete v1/v2 imports. The packaged browser verified reduced selections, a blocked second session and the remaining allowance in Rules, Activity and Cleanup.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
ScrollOtter 2.0.4 now defaults each handle to 20 actions over a rolling 24 hours alongside daily limits by action. Zero blocks live changes. Unconfirmed attempts count. Existing preferences and complete legacy imports keep their previous values and gain the new default. Verified with 65 offline tests, packaged Chromium and 320 px layouts. The count covers only ScrollOtter actions in this Chrome profile and gives no guarantee against restrictions.
<!-- SECTION:FINAL_SUMMARY:END -->
