---
id: IG-1
title: Switch AI per account with availability checks and subscription sign-in
status: Done
assignee:
  - '@opencode'
created_date: '2026-12-29T08:47:59Z'
updated_date: '2026-12-29T09:01:41Z'
labels: []
dependencies: []
priority: high
type: feature
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Keep local Apple Intelligence as the default and allow the owner to choose their existing ChatGPT or Claude subscription for decisions.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Detect availability and explain sign-in and setup, with an explicit per-account choice and no silent cloud fallback.
- [x] #2 Route the sample test and feed requests through the selected supported local CLI or Apple Intelligence and validate replies before use.
- [x] #3 Keep credentials outside the extension, isolate untrusted input from tools and verify failure paths.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Use the existing macOS native host for Apple availability and local CLI subscription checks. Provide a saved per-account chooser, sample test and clear local/cloud status. Pass only text through stdin with tools restricted and no key fallback. Validate provider responses and test sign-in and unavailable paths.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented per-handle provider selection, sign-in diagnostics, test prompts and restricted local CLI adapters. Compiled and installed the updated native helper. Verified Apple Intelligence and a real ChatGPT/Codex synthetic decision, CLI sign-out guidance for Claude and rejection of mismatched responses. Claude subscription inference still requires the owner to sign in.
<!-- SECTION:FINAL_SUMMARY:END -->
