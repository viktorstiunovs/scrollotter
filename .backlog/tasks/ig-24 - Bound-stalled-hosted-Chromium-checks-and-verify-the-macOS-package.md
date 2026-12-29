---
id: IG-24
title: Bound stalled hosted Chromium checks and verify the macOS package
status: In Progress
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T17:23:39Z'
updated_date: '2026-12-29T17:56:00Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
GitHub timed out on the Intel Mac after acquiring a runner and completing the rest of the checks. The public job hides the event that stalled. Ensure the packaged intercepted Chromium suite is diagnosable and runs to completion on the supported desktop matrix.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A stalled test reports the operation and calling line before the CI deadline. Reporting preserves earlier failures and only includes synthetic test context.
- [ ] #2 Run packaged browser coverage on macOS, Windows and Linux with the existing live-action safeguards and intercepted fixtures. Verify the downloadable runtime.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Instrument Chromium launch, Playwright operations and teardown with a CI-only watchdog; keep original failure diagnostics.
2. Verify using disposable stalled operations, review and run on hosted macOS. Resolve observed failures.
3. Confirm hosted jobs and runtime contents on the safety release.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Run 52570406219 reached the global 15-minute timeout during the Intel Mac browser step. Validated the watchdog against a forced Chromium evaluate stall, normal progress, a stalled teardown following a deliberate failure, and a simulated launch stall. Terra reviewed the diagnostic; all three cases are covered.

Diagnostic run 52574245726 reported that the settings download event succeeded, followed by no progress for 90 seconds while waiting for the saved file. On GitHub-hosted Intel Macs the intercepted suite now checks the actual download event, filename and corresponding Blob without relying on a native save. Verified with immediate URL revocation. Local Apple Silicon, Windows and Linux still read exported files from disk. Terra reviewed the change. The clean 2.0.4 package passed locally and reproduced byte-for-byte; hosted verification follows.

Run 52577556726 at 29c54dd passed Linux and Windows and produced archive 18167949501. On the Intel Mac a page evaluation stalled in the same export helper with saves denied. The revised check intercepts the real detached download anchor click before its native default action and verifies exactly one Blob link, the expected filename, and exported bytes. The entire packaged browser suite passed locally with the hosted Mac path forced. Focused tests also rejected missing, duplicate and incorrectly named exports, and checked that native downloads were absent and the prototype restored. Independent review passed.
<!-- SECTION:NOTES:END -->
