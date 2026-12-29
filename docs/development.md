[← ScrollOtter](../README.md)

# Develop and test ScrollOtter

The strict TypeScript source is in `src/`. Generated ES modules are committed in `extension/`, so a fresh checkout can be loaded directly in Chrome. Edit TypeScript, run the build and commit its output.

## Build and check

Use Node.js 22 or later from the repository root:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm test
node node_modules/playwright/cli.js install --no-shell chromium
npm run test:browser
npm run package
```

`npm run build` emits JavaScript. `npm run icons` renders the four Chrome icons from `artwork/otter.svg` with Playwright.

Packaging checks the extension ID, permissions, runtime paths and version, then writes a deterministic, runtime-only ZIP in `dist/`. When you change the extension version, update the version at the top of the [README](../README.md) to match.

## Understand the checks

The [checks workflow](../.github/workflows/check.yml) rebuilds the checked-in extension and tests the extracted package on Windows, macOS and Linux. The Linux job publishes the `scrollotter-chrome` artifact, downloads it again and compares the ZIP byte-for-byte with the tested package.

Browser tests use a disposable Chromium profile, intercepted Instagram fixtures and simulated providers. They do not verify live Instagram markup or real subscriptions, and need no personal login. On GitHub-hosted Intel Macs, native downloads can stall Chromium, so that runner intercepts the download click and verifies the filename and Blob contents before a native save. Other runners and local checks read the saved file.

`npm run test:native` is a separate, optional Apple Intelligence check with a synthetic caption on a configured Mac. See the [desktop bridge guide](../native/README.md) for Go tests and bridge setup.
