---
id: IG-16
title: Read inline like totals and keep discovering posts while scrolling
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T12:22:11Z'
updated_date: '2026-12-29T12:58:26Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The current Home layout displays a bare number beside each action icon. ScrollOtter skipped a post whose heart showed 318, next to 13 comments and 34 shares. The scanner can stop on the initial batch because the feed scrolls inside its own container and new posts mount later.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Use the exact heart count in preview, review and dispatch without taking numbers from comments, shares, views or captions. Preserve explicit labels and safe handling of hidden, rounded or conflicting totals.
- [x] #2 Move through the actual feed, tolerate delayed or replaced posts, avoid duplicates and continue until the chosen post budget, cancellation or a bounded lack of progress. Show the limit and stopping reason.
- [x] #3 Cover the reported action row and dynamically loading feeds in tests and document the behavior.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Read only exact numbers associated with the post heart, preserve explicit labelled totals, and reject ambiguous neighbours at every recheck. Scroll the feed’s actual vertical container, wait for new posts while there is progress, keep a finite stall budget and deduplicate post IDs. Keep saved limits, show progress and the stop reason, and use a longer default for new accounts. Verify the screenshot layout, delayed appended and replaced posts, threshold changes, pause and stop.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The reader now checks exact label and inline heart evidence together and displays verified likes in Review. Independent review caught conflicting siblings, including digits preceding the next action inside a wrapper; both have regressions. The scanner follows the vertical feed pane and distinguishes movement from a stalled batch. The default is 20 posts, existing saved limits remain unchanged and the AI budget remains separate. Strict TypeScript and the 46-test offline suite passed.

The packaged Chromium check read the reported 318 likes alongside 13 comments and 34 shares, rejected conflicting visible and accessible values, and refused a newly ineligible dispatch. A pane with three initial posts, a delayed batch of four and a replacement batch of three reached exactly ten distinct posts while the window stayed still. Pause, cancellation and finite stalls are covered. A clean offline install reproduced all 22 runtime files and the 56,699-byte ZIP across time zones (SHA-256 f627bb4aacac0b0793f515a2c60b37391373429a45bd9c7a8a029e45f7d5c3ed).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
ScrollOtter 2.0.2 recognizes exact post-heart totals, shows them in Review, and scrolls the active feed until its selected limit or a bounded stall. Documented the 20-post default and preserved existing limits. Code review, strict TypeScript, 48 offline tests, and packaged Chromium passed using intercepted fixtures. Live Instagram markup remains unverified.
<!-- SECTION:FINAL_SUMMARY:END -->
