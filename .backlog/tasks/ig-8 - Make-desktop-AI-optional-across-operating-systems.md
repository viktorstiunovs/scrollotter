---
id: IG-8
title: Make desktop AI optional across operating systems
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T10:00:57Z'
updated_date: '2026-12-29T10:44:00Z'
labels:
  - v2
dependencies: []
priority: high
type: enhancement
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The macOS-only native host leaves other desktop users without their own CLI integrations. Keep local CLI authentication on the computer and Apple Intelligence confined to supported Macs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A standalone per-user bridge supports Codex and Claude with no credential extraction, general-purpose execution API or silent provider fallback.
- [x] #2 Installation and removal work by documented per-platform paths with fixed extension origin, bounded requests, timeouts and tests including cross-builds for Windows, Linux and macOS.
- [x] #3 Existing Mac users retain Apple Intelligence and the v1 native protocol.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Add a standard-library Go bridge for Codex and Claude with platform-specific per-user registration, isolated CLI execution and framed I/O tests. Retain the existing Mac Apple host and legacy protocol. Test with synthetic inputs and cross-compile without changing the owner installation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Terra built the optional Go host. Review found a promoted buffer method could bypass output limits and a registry default-value issue on reinstall. Both now have fixes; fake-provider tests, Go vet and six platform cross-builds passed. Runtime verification continues.

Verified Go test, vet and CGO-disabled builds for darwin/linux/windows on amd64 and arm64. Compiled and ran the Mac installer with a disposable HOME: first install succeeded, a registered Go host survived, and an unrelated registration stayed untouched. No owner registration was changed.

The final Mac upgrade check used a temporary HOME: first install, conflicting host refusal, Go registration, repeat Swift install, real Apple forwarding of synthetic text, uninstall and rollback all passed. A race-instrumented test exposed a delayed provider exit after overflow. The bridge now cancels the command on overflow and preserves the cause. Three race-test runs, vet, six final cross-builds and independent re-review passed. Swift output is also bounded during reading.

The final native bridge also completed real readiness probes without submitting prompts: installed Apple and Codex both reported ready. The signed-out Claude CLI returned actionable subscription sign-in guidance. Real Claude inference remains unverified.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added a Go bridge for Codex and Claude with restricted commands, per-user registration, bounded messages and timeouts. Preserved the Mac Apple host and legacy protocol. Fake CLI tests, race detector, vet, six amd64/arm64 builds and an isolated Mac install, Apple forwarding and rollback passed. Confirmed Apple and Codex readiness; Claude requires sign-in. Windows and Linux execution is delegated to the desktop CI matrix.
<!-- SECTION:FINAL_SUMMARY:END -->
