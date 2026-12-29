---
id: IG-10
title: Offer on-device Chrome AI with clear availability and consent
status: Done
assignee:
  - '@astra'
created_date: '2026-12-29T10:00:58Z'
updated_date: '2026-12-29T10:44:00Z'
labels:
  - v2
dependencies: []
priority: high
type: enhancement
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Chrome can classify captions locally on supported computers. A model download or cloud switch must never surprise someone who opened the panel.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Availability distinguishes unsupported, downloadable and ready states; only a user operation can start setup.
- [x] #2 Each eligible post has isolated structured output validation, bounded input, timeout, cancellation and no fallback.
- [x] #3 Desktop access is optional and its permissions, failure states and data use are clear.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the Chrome Prompt API in the panel with explicit model setup, progress, abort and per-post isolation; expose structured decision checks shared with desktop providers. Move nativeMessaging to optional permissions and require an explicit grant before contact.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Prompt API capability checks, opt-in model setup with progress and abort, isolated structured per-post prompts, and an optional nativeMessaging grant are wired. Inspection uses documented Chrome extension APIs and never downloads a model on panel open.

Fake Prompt API and native-provider tests passed for consent, unavailable, downloading, ready, cancellation, timeout, structured output, no fallback and identity mismatch. Intercepted Chromium verified permission denial/grant/removal and setup progress with zero automatic downloads. The installed Apple helper also returned a valid decision for a synthetic caption.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added opt-in on-device Chrome AI with user-initiated download, progress, per-post model sessions and strict response checks. Desktop access requires a separate permission. Offline and intercepted Chromium tests passed for availability, setup, timeouts, interruption, session destruction, permission changes and provider mismatches. Real Gemini Nano depends on the device and was simulated in tests.
<!-- SECTION:FINAL_SUMMARY:END -->
