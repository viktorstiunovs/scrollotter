---
id: IG-21
title: Show skip reasons and AI usage across longer sessions
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T16:05:19Z'
updated_date: '2026-12-29T16:21:55Z'
labels: []
dependencies: []
priority: medium
type: enhancement
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A twenty-post preview can spend its five-decision allowance early. Users must look through individual results to tell whether they hit a filter, a daily limit or their AI budget. The stop controls can scroll out of reach.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Show the effective AI limit before scanning, including zero, and distinguish paid or local decisions from rules-only and reviewed actions. Keep request counts accurate and make budget exhaustion visible.
- [x] #2 Group skipped posts by understandable reason, including a no-match preview and a mixed result, without attributing skipped posts to restored reviews. Preserve the individual reasons and choices.
- [x] #3 Keep Pause and Stop reachable in a scrolling review, check narrow light and dark layouts and cover reports, reset, budget and live decisions with tests.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Show the effective model allowance beside the post limit and identify each request as it starts. Report one primary skip reason per skipped post, grouped locally without provider text or extra saved data. Keep progress and session controls reachable. Check mixed, empty and restored results with unit tests and narrow light and dark browser fixtures.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The session shows its effective AI request ceiling before scanning, the current request while working and consumption on completion. Skips are grouped by a fixed primary reason with details per post. An all-skip session expands the breakdown. Review and session controls now stay usable during a long scan. Reason counters stay in memory and clear with their source results. Added tests for filters and model declines with different explanations.

Count AI decisions only after access and model setup succeed. Permission denial, model setup, Rules only and reviewed selections never increment this count. Restored matches have a separate label because the original skipped posts are deliberately absent. Independent review found no regressions in these changes.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Session shows the effective AI budget, decision progress and actual request count. Review groups one primary reason per skipped post while retaining individual details. Pause and Stop stay visible in a long scan. Offline tests, intercepted zero-budget, mixed and restored reviews, plus 320px light and dark screenshots confirmed the behavior. Skip counts remain local to the panel.
<!-- SECTION:FINAL_SUMMARY:END -->
