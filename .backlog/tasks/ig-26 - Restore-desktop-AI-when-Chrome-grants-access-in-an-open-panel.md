---
id: IG-26
title: Restore desktop AI when Chrome grants access in an open panel
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-30T08:06:05Z'
updated_date: '2026-12-30T08:22:28Z'
labels: []
dependencies: []
priority: high
type: bug
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A user saw a raw JavaScript error when selecting ChatGPT after granting desktop access. The panel needs to reach the optional desktop helper from an already open extension without losing settings or weakening the permission boundary.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Reproduce the permission and messaging mismatch. Restore readiness checks, sample tests and decisions for desktop providers when Chrome can expose native messaging, with a clear recovery instruction if the API remains missing.
- [x] #2 Keep desktop access optional and revocable. Never contact a helper without permission, retry a submitted request, change provider, or grant live consent. Preserve existing settings, timeouts, cancellation and response checks.
- [x] #3 Cover the stale API, denial and re-grant with regression checks. Verify the packaged extension with isolated Chromium, document the fix and have the change independently reviewed.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Trace the grant, readiness probe and decision paths and reproduce the missing method with a disposable Chromium profile.
2. Restore desktop messaging for the existing panel without changing install permissions, dropping input or sending twice. Keep errors actionable when Chrome cannot support it.
3. Add regression tests, verify a real Chrome permission change, check the packaged extension and run independent review before publishing.

4. When the already open panel lacks the native method, request it from a new, empty same-extension document after checking permission. Use one dispatch, clean up the document on all outcomes, and show recovery steps if Chrome still lacks the method.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The panel subscribes to runtime.onMessage at startup. Chromium 141 caches that runtime object per document; an extension page first opened without nativeMessaging lacks both sendNativeMessage and connectNative. An isolated same-extension document opened with permission reaches the browser host lookup. Existing tests install a sendNativeMessage mock before permission is granted, hiding this failure.

Verified with a disposable Chromium 141 profile: after real optional permission removal, contains() changed to false while the open document kept its method and the fresh document correctly omitted it. Loaded a copy of the registered Chrome host manifest only inside the disposable profile; a pre-authorized extension frame reached the real Codex helper and got {ready:true} from the sign-in probe, with no inference or Instagram actions.

Paired panel verification: installed a disposable fixture to seed prior consent and loaded each unmodified optional manifest. Simulated only the stale parent method via deletion. With real Chrome permission checks and native transport, 2.0.4 displayed the reported TypeError and the new extracted 2.0.5 build returned Signed in on this computer through the installed Codex helper. A local Apple Intelligence sample, consent removal, unsaved input and Preview checks passed. The cloud sample and permission prompt use test doubles in the regression suite. No live Instagram activity or cloud inference.

Independent Terra review recommended a session-level pause/budget test. Added the test, and Terra confirmed the finding resolved. All 71 Node tests, strict TypeScript, Go tests, race detector and vet passed. The clean rebuild reproduced all 23 packaged files and the 61,973-byte ZIP (SHA-256 30c359aa05a38e0d45aeda8f772df3cecfa334971dabb522ce3c6e6d90ebdf7b). Updated the help and AI guides and checked 60 local links and images.

A 320 px intercepted panel with no native messaging method in either document showed the close-and-reopen guidance without overflow or script errors. The test button stayed hidden and removing permission restored Allow desktop access.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
ScrollOtter 2.0.5 recovers when an open panel has desktop permission but its cached Chrome runtime lacks native messaging. The panel loads a temporary same-extension document, rechecks permission, sends at most once and removes the document. If messaging is still unavailable, the panel explains how to recover. The extracted ZIP passed the full intercepted Chromium suite, including denied access, ChatGPT setup and sample, removal and re-grant. All 71 offline tests and bridge checks passed. The installed Codex helper confirmed sign-in and Apple Intelligence handled a local sample. The permission prompt and paid inference were simulated; no live Instagram actions were sent. Terra reviewed the change and verified pause and request-count coverage.
<!-- SECTION:FINAL_SUMMARY:END -->
