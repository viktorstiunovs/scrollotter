---
id: IG-14
title: Package and document a portable Chrome release
status: In Progress
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T10:00:58Z'
updated_date: '2026-12-29T10:54:44Z'
labels:
  - v2
dependencies: []
priority: medium
type: enhancement
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
People need a verifiable installable download, understandable privacy and setup guidance, and repeatable checks from a fresh repository.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A reproducible versioned archive contains only extension runtime assets with the manifest at its root and a checked extension identity.
- [ ] #2 Continuous integration covers portable checks on desktop operating systems and detects stale generated outputs.
- [x] #3 Documentation covers install, upgrade, optional providers, privacy, troubleshooting and verification limitations. Narrow light and dark panel views pass a final review.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Build a deterministic runtime-only archive, check the unchanged Chrome ID and regenerate from a clean checkout. Cover the packaged extension on Linux, macOS and Windows in CI. Document setup, upgrades, privacy, optional providers and limitations under the ScrollOtter name. Review the narrow panel in both color schemes. Push the verified main branch via git@github.com:viktorstiunovs/scrollotter.git with owner authorization, then compare the remote commit.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
GitHub Actions workflow for Linux, macOS and Windows passes actionlint. Packaging fixture tests cover extension identity and permission changes. SSH is configured for both fetch and push and the owner-authorized push dry run succeeded.

Reviewed light and dark 320-pixel screenshots plus onboarding, filters, activity, cleanup and reconnect views. All 21 archive files match the working extension, including every module import. Confirmed all four pinned action revisions exist. The v1 manifest public key and Instagram host scope match; native access is now optional.

The clean offline clone at 1f7eb29 regenerated the checked-in extension with zero differences. Strict checking, all 34 offline tests, Go test/vet/build, actionlint and Chromium on the extracted archive passed. Builds across time zones yielded an identical 49,724-byte scrollotter-2.0.0.zip, SHA-256 ff919cafac2c87fc5d7623a16e3cce8345b9d7b9511d63a80139d38e9e5dc5c2. The guide shows three real panel captures using synthetic accounts.

Published main through the requested SSH origin. GitHub refs/heads/main, local HEAD and upstream matched 7bf7bad5ce64398ccfeb021a57d7c34073335aff. Downloaded the public source archive via the README link and compared its extension folder with all 21 tested ZIP entries; every file matched byte for byte. Tracking GitHub Actions run 52504045158 for desktop results.

First hosted run: Linux passed npm install, clean rebuild, all offline tests and bridge checks, then exited 1 in the first second of the Playwright --with-deps setup. Public annotations exposed the step and code only; full logs require authentication. Windows passed its registration/reinstall smoke test. Checking a browser-only install on a supported runner image.

Run 52504756256: Ubuntu 24.04 passed all checks and uploaded the artifact. Windows passed all build, test, native registration and Chromium install steps. Its bash extraction step failed immediately with command-not-found exit 127. The runner lacks unzip, so use the hosted PowerShell archive command and run the actual test in its own step.
<!-- SECTION:NOTES:END -->
