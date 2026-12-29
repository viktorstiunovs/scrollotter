---
id: IG-15
title: Detect the active Instagram account across languages and layouts
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T11:31:04Z'
updated_date: '2026-12-29T12:10:20Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
ScrollOtter can fail to connect on compact and localized Instagram pages because it needs English navigation or account-switcher text. Identify the signed-in user without asking people to widen Instagram or change language.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Detect the current account on compact, wide and localized home pages without needing an English label or a visible sidebar. Recognize the owner on a localized own-profile page.
- [x] #2 Detect stale, conflicting and changed ownership before continuing. Never infer the owner from a suggested profile, post author, or arbitrary avatar. Preserve per-account data and live checks.
- [x] #3 Add regression coverage for different layouts and languages, remove width-based recovery advice and document the verification boundary.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the signed-in viewer record already in Instagram’s page JSON as the primary language-independent identifier on Home and profile pages. Validate the handle and numeric account IDs; compare the page-visible account ID when present. Keep the existing explicit navigation fallback for older layouts. Recheck inside each synchronous action, pin the account to the connected document, and reject missing or contradictory evidence. Recognize the own-profile edit URL across translations. Update recovery copy and docs, add offline and intercepted browser regressions, review, then verify the packaged patch and hosted checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Traced the failure to English Profile, Switch and Edit profile labels in the page adapters. Added a shared isolated-world check for the signed-in PolarisViewer module, cross-checked against the page-visible numeric account cookie and XIGSharedData ID where available. Owner-only profile links can establish identity separately from exact cleanup totals. Initial strict compilation and 37 offline tests passed. Terra review identified that bootstrap data alone may become stale after a same-document switch, so feed writes now also require current sign-in or navigation evidence.

Reproduced the exact 2.0.0 width error with no navigation and a valid signed-in viewer. Version 2.0.1 identified the same simulated account. Applied the same navigation checks to both page adapters after review raised a translated switch during profile cleanup. Added coverage for Arabic right-to-left labels, Spanish Home and profile screens, and a switch during a pending unfollow confirmation.

The packaged test exposed Chrome dropping null object fields when passing arguments into executeScript, producing a false change on the second account check for legacy layouts. Confirmed the difference in a disposable browser and normalized the omitted fields. Added offline coverage. Profile comparisons also stay read-only if current sign-in or navigation cannot independently confirm a change, and confirmation checks the latest evidence even after navigation disappears.

Independent review confirmed the feed and profile switch blockers are resolved. An offline clean install rebuilt all 22 runtime files from source, passed strict TypeScript and 38 tests, and reproduced the same 52,563-byte ZIP in a different time zone. Full Chromium verification using the extracted extension and intercepted pages passed, including profile changes and loss of navigation during confirmation. Added a final explicit assertion that a stale account cannot insert a comment draft.

The final extracted ZIP passed the intercepted Chromium suite, including both no-draft and no-click assertions after a translated account switch. Clean clone 4285717 reproduced the runtime and archive byte for byte with no tracked or untracked differences. Chrome permissions and identity are unchanged. No live Instagram actions were sent.

GitHub Actions run 52515215927 passed for 4285717 on Windows, Ubuntu and macOS, including the packaged Chromium test on each platform. GitHub published scrollotter-chrome artifact 18141504277. The anonymous main download matched every tested runtime file. https://github.com/viktorstiunovs/scrollotter/actions/runs/52515215927
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
ScrollOtter 2.0.1 identifies the signed-in viewer from Instagram page data without relying on sidebar width or translated labels. It checks account evidence before live actions and limits unconfirmed accounts to previews and read-only comparisons. Updated setup and troubleshooting guidance. Strict TypeScript, 38 offline tests, intercepted Chromium, a reproducible clean build, and the three desktop CI jobs passed. Live Instagram markup was not tested; some post and relationship controls still depend on English labels.
<!-- SECTION:FINAL_SUMMARY:END -->
