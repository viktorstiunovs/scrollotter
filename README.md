# ScrollOtter

ScrollOtter is a Chrome side panel for reviewing your Instagram Home feed and comparing followers with accounts you follow. Start with **Rules only** to find relevant posts without spending AI tokens. You can also ask an optional AI provider for suggestions and edit the replies before posting.

The extension uses your existing Instagram session. It runs on desktop Chrome 123+ on Windows, macOS and Linux. It needs no separate login, backend, API key or desktop helper for rules, review, activity or profile cleanup.

<details>
<summary>See Session, Review and Profile cleanup with sample accounts</summary>
<p>
  <img src="artwork/session.png" height="420" alt="Rules-only preview with phrase and creator filters">
  <img src="artwork/review.png" height="420" alt="Review with individual action checkboxes and an editable comment">
  <img src="artwork/cleanup.png" height="420" alt="Profile comparison with one follower selected for a follow-back">
</p>
</details>

**Start in preview.** Live actions change your Instagram account. Comments are public, and following a private account may send a request. Instagram can restrict accounts for automated activity. Check its [Terms of Use](https://help.instagram.com/581066165581870) before using live features. ScrollOtter is independent of Instagram and Meta.

## Install

1. [Download the repository](https://github.com/viktorstiunovs/scrollotter/archive/refs/heads/main.zip) and extract it to a permanent folder. The ready-to-load extension is in `extension/`. For a smaller download, open a successful [GitHub Actions run](https://github.com/viktorstiunovs/scrollotter/actions/workflows/check.yml) and download the `scrollotter-chrome` artifact while signed in. Extract the artifact and the `scrollotter-2.0.4.zip` inside it. Use the folder containing `manifest.json`.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select that folder. Pin **ScrollOtter** in Chrome’s Extensions menu.
3. Open [Instagram Home](https://www.instagram.com/) and sign in. Click the otter icon and check the `@handle` shown in the panel. Expand the readable-post count to see where the handle came from and which controls are available.

The panel connects automatically on Home and your own profile. Refreshing, navigating away or switching tabs stops the current session and clears live consent. When you return, ScrollOtter checks the account again before restoring saved settings and eligible drafts. Use **Reconnect** to retry a failed check or discard unsaved settings.

Account detection works independently of the sidebar and Instagram’s display language when the page provides its signed-in viewer record. If ScrollOtter can’t confirm the active account against the current sign-in or navigation, it limits you to previews and read-only list comparisons. Reading posts and verifying actions are separate checks. They still rely on some English labels, including Like, Follow and the relationship dialogs.

**Updating ScrollOtter or upgrading from Social Snoot:** Stop any session and close the panel. Update the files in the loaded `extension/` folder, then click **Reload** in `chrome://extensions`. If you moved the folder, use **Load unpacked** at its new location. Keep the existing installation until you have checked your settings and Activity. Removing the extension erases its local history. The ID `ljdhomolocjlndcipmacggficdfcneeo`, account storage keys and Mac helper protocol are unchanged. Reopen the panel, check your saved provider and grant desktop access if you use it.

## First preview

1. In **Session**, leave **Rules only** selected. Enter a phrase such as `window light` or a hashtag such as `#shortfilm`. Or enter one or more creators. Use commas or new lines to separate entries. If you enter both lists, a post must match both.
2. Leave **Like** selected, choose three posts and leave **Run live on Instagram** off. Select **Preview feed**. This scrolls the feed and simulates your limits. It sends no likes, saves, follows or comments.
3. Open **Review**. Expand a caption or click **Show in feed** to see a post in context. Expand the skipped-post count to see the main reason each post was skipped, grouped by frequency. Clear **Matches only** to inspect each post. **Discard** removes the saved review.

Instagram can unload earlier posts as you scroll. **Show in feed** and reviewed actions can scroll back to the position recorded during the latest pass and wait briefly for the post to return. ScrollOtter checks the post link, creator, caption, image description and publication time again. It skips changed, missing or duplicate posts. Scroll positions stay in the current page; refreshing clears them.

### Choose what to run

- **Run selected actions live** immediately sends the actions checked in Review, even when automatic live mode is off. Check the totals and edit any comments first. ScrollOtter rechecks the post, available controls, filters and budgets, and reuses the decision without calling AI again.
- **Start live session** runs a new automatic pass from your current feed position. Enable it explicitly in Session each time. Changes to settings clear live mode. Keep a single Instagram tab open and active throughout a live session.
- **Pause** holds the next step. **Stop session** interrupts waits and prevents further dispatch. Both controls stay visible as you scroll through results. A click or provider request already sent can still complete. Check Instagram directly for a pending action, dialog or unsent draft before continuing.

Suggestions, choices and edits can be restored in the same Chrome tab and Instagram account for 30 minutes from the first suggestion. Skip counts and skipped posts stay in the open panel. When every post is skipped, the results expire 30 minutes after the pass ends. A new preview replaces the review as matches arrive. A completed live run clears the old review. Closing the panel stops the run; reopening it never resumes live actions.

### If Instagram shows a warning

ScrollOtter checks for visible warnings when it reads or acts on Home and your own profile. When it recognizes an explicit restriction, automated activity warning or security check for a verified handle, it stops and puts live actions on hold for that account. Reconnecting, restarting Chrome and resetting settings leave the hold in place. Check Instagram directly for any pending action or unsent draft.

Resolve the warning on Instagram and wait for any restriction to end. Once the notice is gone, you can reconnect, preview posts and compare lists while the hold remains. Choose **I’ve resolved it. Recheck account** to verify the same account again and clear the local hold. This never restarts a session or turns on live mode.

The check recognizes specific English notices. It can miss other wording, languages or notices that appear between checks. If Chrome cannot save a permanent hold, the panel warns you. Keep the panel open and resolve the storage problem before continuing. Only Instagram can confirm your account status. No setting or action limit guarantees protection from restrictions.

## Rules and limits

Regular settings are saved for the verified handle when you start a feed session or choose **Rules → Save settings**. They also apply when you run a reviewed selection.

- **Audience:** Creator handles match exactly. Phrases match caption text or an image description, ignoring case. You can require every included phrase and match complete words or hashtags. Exclusions take priority. An age filter skips undated posts. **One post per creator** still permits several actions on that one post.
- **Posts to check:** New accounts start at 20. Existing accounts keep their saved limit. Choose up to 30 to go beyond the first few posts. ScrollOtter scrolls the feed from your current position and waits for more batches. Each distinct readable post counts once, including posts skipped by your filters. The result tells you whether you reached the limit or no new readable posts loaded.
- **Like threshold:** Review shows the exact number beside the post heart or an explicit like total when available. Skip posts at or above the threshold. When enabled, hidden, conflicting and rounded counts also skip the post. ScrollOtter checks the number again before sending an action. Zero turns the filter off.
- **Action limits:** **All actions per 24 hours** defaults to 20 across likes, saves, comments, follows and unfollows, including reviewed actions and profile changes. An attempt stops counting 24 hours after it was recorded, even across midnight. Zero blocks all live actions. Existing accounts keep their individual limits and gain the shared limit. **Rules** shows how many actions the limit you enter would allow. **Activity** shows the remaining allowance at the saved limit for this handle in this Chrome profile. Actions taken manually or on other devices are outside that count.
- **Daily limits by action:** These reset at local midnight. Both the shared and individual limits must have room. Unconfirmed attempts count toward both. Previews simulate the limits without recording attempts. When only part of a post fits, ScrollOtter considers Like, Save, Follow and Comment in that order. Comment cooldowns use rolling 24-hour days per creator.
- **Pacing:** The minimum gap applies between live actions across sessions. Extra wait varies the gap up to the displayed maximum. Verification and pauses can take longer.
- **Working days and hours:** Local time, including the start and excluding the end. Equal times allow the whole day. Monday 22:00–06:00 includes early Tuesday. These controls never schedule an automatic run.
- **Maximum AI requests:** Session shows the smaller of this limit and **Posts to check**. For example, with 20 posts and a budget of five, only the first five eligible posts with text reach the model. The scan still checks the rest and reports how many hit the budget. Zero prevents model calls for that pass. ScrollOtter checks filters, eligible controls, attempts and limits before requesting a decision. Rules, reviewed actions and cleanup use zero model requests.
- **Transfer or reset settings:** Export a private JSON file with filters, AI instructions, action choices and limits. It excludes the account binding, provider, activity, holds, reviews and live consent. Imports accept complete ScrollOtter version 1 and 2 settings files up to 64 KiB. Version 1 files gain the shared limit of 20. Imports, resets and legacy preferences are staged in Rules only. You can preview them, **Save settings** to keep them or **Reconnect** to undo. Save explicitly before using them live.

## Optional AI

Choose **Session → Decision maker**. Expand the readable-post count to test a ready provider with a sample caption. Cloud tests use your subscription allowance. There is no automatic provider switch.

- **Chrome AI:** On supported devices, Chrome’s [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) uses Gemini Nano on the device. Extension support starts with Chrome 138. Availability depends on Chrome, hardware, language, storage and organizational policy. **Set up Chrome AI** can start a model download of several GB. The extension checks availability first and requests setup only from that button.
- **Apple Intelligence:** On a supported Mac with macOS 26+, Apple Intelligence enabled and Xcode Command Line Tools installed, run `./install.command` from this repository. This compiles the Swift helper. Existing installations can keep using it. The installer preserves an existing compatible Chrome registration.
- **ChatGPT or Claude:** Follow the [desktop bridge instructions](native/README.md) for your operating system. Install [Codex CLI](https://developers.openai.com/codex/noninteractive/) or [Claude Code](https://code.claude.com/docs/en/authentication) and sign in with `codex login` or `claude auth login`. Your plan and organization must allow the CLI use. The Mac Swift helper also supports these providers.

Desktop options require **Allow desktop access** before Chrome can contact the helper. **Remove desktop access** revokes the extension-wide permission. The helper uses the selected CLI’s own sign-in. It rejects API-key sign-in. Service limits and any extra usage charges depend on your plan.

Rules only supports Like and Save. AI also offers optional Follow and Comment. Comments require a caption and an empty inline comment field. ScrollOtter skips visible existing replies by you, collapsed comment threads and repeated comment text in its history. Edited comments must be 6–180 characters on one line without links, tags or mentions.

## Profile cleanup

1. With one Instagram tab open, choose **Open my profile for cleanup** or go to your own profile. Check the handle at the top of the panel. A signed-in viewer record or explicit account navigation can identify you even if **Edit profile** is missing.
2. Select **Compare followers and following**. ScrollOtter checks both totals again, waits for late profile details, and opens and scrolls the lists. Comparison makes no relationship changes. If a count is missing or rounded, wait for the full number to load and select **Compare** again. The panel names the control or total it could not verify.
3. Review **Not following you back**, **Followers you don’t follow** or **Mutual follows**. Select individual accounts or choose **Select up to limit**. Filtering clears the selection. Creators listed in **Skip these creators** are protected.
4. The live button runs only the selected follow-backs or unfollows. Both lists are rechecked for each target after pacing. ScrollOtter waits for each list to close and for an unfollow prompt naming the target. It checks delayed dialogs without repeating a click. ScrollOtter stops if the lists disagree, either list is incomplete, or 30 seconds have passed since checking the list the person was absent from. Close any remaining dialog and compare again before starting over.

Follow-backs share the feed’s daily follow limit. Unfollows have a separate daily limit. Both count toward the shared 24-hour limit and respect your working hours, pacing and attempt history. The comparison is a snapshot. Each open list must have your profile’s list URL or an explicit link from its control to the dialog. If Instagram hides accounts, unloads earlier rows or leaves the list’s owner unclear, ScrollOtter stops without classifying missing people.

## Privacy and activity

- **Chrome permissions:** `sidePanel` displays the controls, `scripting` reads and interacts with the active Instagram page, and `storage` keeps local data. Site access is restricted to `https://www.instagram.com/*`. `nativeMessaging` is optional. There is no ScrollOtter analytics endpoint or account server.
- **Account verification:** ScrollOtter reads the signed-in viewer from Instagram’s page data. When the page exposes the numeric `ds_user_id` cookie, ScrollOtter checks it against the viewer ID. These checks happen locally and make no extra requests. The numeric ID is held in memory for the connection and is never saved or sent to an AI provider.
- **Chrome local storage:** Per-handle preferences, a flag for any active hold, and attempts including creator, post ID, time, outcome and attempted comment text. ScrollOtter does not store Instagram’s warning text. A reservation is written before dispatch. It stays recorded if delivery is uncertain, so that target and action will not be retried automatically. Activity shows the latest 100 matching attempts. Filter by action, creator or date, then **Export CSV** for all matching records. Timestamps in the export are UTC.
- **Chrome session storage:** Reviewed post text, decisions, edits and selections, plus a temporary hold if local storage failed. Expired reviews cannot be run or restored and are cleaned up on reconnect. Restarting Chrome or reloading the extension clears session storage. Comparison lists stay in the open panel.
- **AI inputs:** An eligible post can include up to 500 characters of your instructions, 900 of caption and 400 of image description. No image, video or audio files are sent. Chrome AI and Apple Intelligence process the text locally. Codex and Claude send it to their respective services, including in previews. Captions, instructions and exported files can contain names and other personal data. Keep them private.
- **Removal:** Export anything you need first. Removing ScrollOtter in Chrome deletes extension storage, including duplicate protection. Remove the [Go bridge](native/README.md) separately if installed. For a standalone Mac helper, remove its Chrome registration only after checking that it points to `~/Library/Application Support/Social Snoot/Instagram/assistant`, then remove that executable.

## Troubleshooting

- **Cannot identify your account:** Check that you’re signed in to the intended account. Close any open menus or dialogs, reload Instagram Home and select **Reconnect**. If the viewer record is missing, ScrollOtter looks for an explicit profile link or account switcher. A nearby avatar alone cannot prove ownership. If account details disagree or change during a session, ScrollOtter stops.
- **No readable posts:** Scroll to a normal Home post with a visible author, post link and action controls. Reconnect for updated counts. Sponsored, duplicate, ambiguous and own posts are skipped. Instagram layout changes can make controls unreadable.
- **Provider unavailable:** Check the selected provider, permission, helper and CLI sign-in. Try the sample test or choose Rules only. No helper is needed for profile cleanup.
- **Unconfirmed action:** Check Instagram before taking any manual action. “Observed” means the expected state persisted on screen. Only Instagram can confirm server-side delivery.

## Development

The strict TypeScript source is in `src/`. Generated ES modules are committed in `extension/` so a fresh checkout loads directly. Edit TypeScript, run the build and commit its output. Use Node.js 22+ for development:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm test
node node_modules/playwright/cli.js install --no-shell chromium
npm run test:browser
npm run package
```

`npm run build` emits JavaScript. `npm run icons` renders the four Chrome icons from `artwork/otter.svg` with Playwright. Packaging verifies the extension ID, permissions, runtime paths and version, and writes a deterministic, runtime-only ZIP in `dist/`. The [checks workflow](.github/workflows/check.yml) rebuilds the extension and tests the extracted archive on Windows, macOS and Linux. The Linux job also downloads the published artifact and compares its ZIP byte-for-byte with the tested package.

The browser suite uses a disposable Chromium profile, intercepted Instagram fixtures and simulated providers. It does not check live Instagram markup or real subscriptions. On GitHub-hosted Intel Macs, starting a native download can stall Chromium. That runner intercepts the download link’s click and verifies its filename and Blob contents before a native save. Other runners and local checks read the saved file. `npm run test:native` is a separate, optional Apple Intelligence check with a synthetic caption on a configured Mac. See [native checks](native/README.md) for Go tests. No part of the browser suite requires a personal login.
