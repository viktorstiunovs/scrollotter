---
id: IG-25
title: Rewrite the ScrollOtter README for first-time users and organize the guides
status: Done
assignee:
  - '@astra'
  - '@terra'
created_date: '2026-12-29T18:47:12Z'
updated_date: '2026-12-29T18:58:51Z'
labels:
  - documentation
dependencies: []
priority: medium
type: docs
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Give prospective users a clear, illustrated introduction, a safe first preview and a quick path to installation. Keep detailed instructions available in linked guides for readers who need them.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The README opens with the ScrollOtter logo, current version and a bold work-in-progress notice. It explains the product, installation, first preview and live-action risk in plain language.
- [x] #2 Move advanced usage, privacy, optional AI, troubleshooting and developer material into navigable guides without losing instructions or safety details.
- [x] #3 Check relative links, images, version, interface labels and rendered desktop and narrow layouts, and independently review the changes.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Check the existing README against the manifest, panel text, real screenshots and desktop bridge guide.
2. Write a short front page around the first preview, with the otter mark, version, status and a clear boundary before live actions. Move instructions and references to linked, task-oriented guides.
3. Independently review and validate the content, images, links and wide/narrow renders before publishing.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The README starts with the existing otter mark, a bold WORK IN PROGRESS notice and version 2.0.4 from the manifest. The screenshot strip uses synthetic accounts. Review caught a possible mix-up between rules-only and AI suggestions; separate labels resolved it and Terra confirmed the fix. Verified all 60 local links and images (35 anchored links) across seven Markdown files, checked eight distinct public URLs and confirmed the ZIP installation path. Rendered with Chromium and GitHub styles at 320, 375 and 914 px in light and dark themes. Verified UI labels, ID, permissions and package metadata. No runtime files changed.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Replaced the long README with an illustrated quick start and a clear warning about live actions. Added focused guides to using ScrollOtter, setup and troubleshooting, privacy and activity, optional AI, and development. Linked the existing desktop bridge guide in both directions. Independent review, link checks, installation ZIP and layout checks passed. The visible version must be kept in sync at release time; the development guide records this.
<!-- SECTION:FINAL_SUMMARY:END -->
