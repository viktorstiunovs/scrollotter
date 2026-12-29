---
id: IG-7
title: Ship the Chrome extension from strict TypeScript
status: Done
assignee:
  - '@astra'
created_date: '2026-12-29T10:00:27Z'
updated_date: '2026-12-29T10:45:28Z'
labels:
  - v2
  - portability
dependencies: []
priority: high
type: enhancement
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The working folder is loaded directly by Chrome and already holds a stable extension identity. The migration must keep a checkout usable by non-developers while giving contributors checked interfaces for settings, browser commands and actions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The extension runtime builds with strict TypeScript, typed browser and application boundaries, and no runtime installation.
- [x] #2 A fresh checkout has a loadable extension folder, unchanged ID and upgrade-compatible storage keys.
- [x] #3 Build, type checking and offline tests use cross-platform commands and a pinned lockfile.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use strict TypeScript source modules in src/ with a pinned compiler, emitting native ES modules into the existing checked-in extension/ path. Type page injection, storage, settings, side panel and policy boundaries. Check the original ID, the tests and generated output on a clean checkout.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Pinned TypeScript 5.9.3 offline. The strict DOM adapters, browser protocol, settings, rules, providers and session engine type-check. The v1 manifest key and unpacked path are preserved.

Cloned 1f7eb29 to a clean path containing spaces, ran an offline lockfile install and strict type checking, deleted all generated JavaScript in the clone and ran npm test. All 34 tests passed, regeneration left no diff, and the archive matched the original ZIP byte for byte. Verified v1 public key and Instagram host scope against 12e4018.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Moved the Chrome runtime to strict TypeScript with checked-in browser-ready ES modules. A clean checkout loaded without a runtime install and passed the offline rebuild, 34 tests and intercepted Chromium on the extracted release. Kept the original ID, install folder and storage bindings.
<!-- SECTION:FINAL_SUMMARY:END -->
