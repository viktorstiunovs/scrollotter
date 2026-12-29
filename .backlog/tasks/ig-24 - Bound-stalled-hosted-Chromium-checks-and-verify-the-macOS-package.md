---
id: IG-24
title: Bound stalled hosted Chromium checks and verify the macOS package
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T17:23:39Z'
updated_date: '2026-12-29T18:12:03Z'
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
- [x] #2 Run packaged browser coverage on macOS, Windows and Linux with the existing live-action safeguards and intercepted fixtures. Verify the downloadable runtime.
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

Run 52580073157 (de2a744) passed clean rebuilds, bridge checks, extraction and intercepted packaged Chromium on Ubuntu 24.04, macOS 26 Intel and Windows. The Windows install/reinstall check passed. The Linux upload produced scrollotter-chrome artifact 18170206050. Both public main.zip and the clean Apple Silicon build matched the 22 tested runtime files. ScrollOtter 2.0.4 ZIP SHA-256: ac8c89a56b8e8b6c38e06f9df3df0750a8106067f4341cc3c7af5651f2abc022. The Actions artifact itself requires authentication, so the Linux job additionally downloads its own upload for a byte comparison. actionlint passed and the comparison accepted identical bytes and rejected missing, changed and truncated files.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The 90-second CI watchdog identified the hosted Intel Mac stall in settings export, even when Chromium was told to deny the save. That runner now checks the actual download link click, filename and Blob contents before the native action. Local Apple Silicon, Windows and Linux verify on-disk exports. All three GitHub jobs passed in run 52580073157, and the public download matched the reproducible 2.0.4 runtime. The Linux workflow also compares the downloaded Actions artifact with the ZIP it tested. Reviewed by Terra. Native saving on hosted Intel Macs remains outside this check.
<!-- SECTION:FINAL_SUMMARY:END -->
