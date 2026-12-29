[← ScrollOtter](../README.md)

# Privacy and activity

ScrollOtter uses the Instagram account already signed in to Chrome. It has no account server or analytics endpoint. **Rules only · no AI** matches posts on your device. Instagram still receives the usual page requests as the feed or follower lists load.

## What goes to an AI provider?

If you [choose AI](ai.md), the provider determines where the text goes. **Chrome AI** and **Apple Intelligence** process it on your device. **ChatGPT via Codex** and **Claude Code** send text to their respective services, **even during a preview**.

Each request can include up to 500 characters of your instructions, 900 of the caption and 400 of the image description. ScrollOtter sends no image, video or audio files. Text can still contain names and other personal details.

## What Chrome keeps

- **In this Chrome profile:** Settings for each handle, any active warning hold and a history of attempted actions. Records can include the creator, post ID, time, outcome and attempted comment text. A hold stores an identifier, never the text of Instagram’s warning.
- **Until the browser session ends:** Reviewed post text, decisions, edits and selections. Reviews expire after [30 minutes](guide.md#how-long-does-a-review-last). Expired reviews can’t run or be restored, and ScrollOtter removes them on reconnect. Restarting Chrome or reloading the extension clears session storage.
- **Only while the panel is open:** Follower comparisons and skipped posts. The latest feed positions belong to the Instagram page and disappear on refresh.

If Chrome can’t save a warning hold locally, ScrollOtter tries session storage, then the open panel’s memory. A temporary hold may disappear when you close the panel or browser. If you see a storage warning, keep the panel open, check available storage and [resolve the Instagram warning](help.md#live-actions-are-on-hold) before continuing.

## Read and export Activity

Open **Activity** to see the remaining limits for the current handle. Filter by action, creator or date. The panel shows the latest 100 matching attempts. **Export CSV** includes every matching record and uses UTC timestamps.

- **Observed** means the expected change stayed visible on the page. Only Instagram can confirm delivery.
- **Unconfirmed** means ScrollOtter couldn’t verify the result. Check Instagram before acting again.

ScrollOtter records an attempt before it clicks. If delivery is uncertain, it keeps the record, counts it toward your limits and blocks automatic retries of that action on the same target. Preview suggestions don’t create attempts.

Keep CSV files and [settings exports](guide.md#save-and-transfer-settings) private. A settings export can contain handles and AI instructions. It doesn’t include your history.

## Why Chrome asks for access

- **Side panel** (`sidePanel`) displays ScrollOtter alongside your feed.
- **Site access and scripting** (`scripting`) let the extension read and interact with pages on `https://www.instagram.com/*`. This is the only site in its host permissions.
- **Storage** (`storage`) keeps your settings, reviews, holds and activity in Chrome.
- **Desktop access** (`nativeMessaging`) lets Chrome contact the optional desktop helper. You can revoke it with **Remove desktop access**. This permission applies across accounts.

To check the active account, ScrollOtter reads Instagram’s signed-in viewer details from the page. If the page exposes the numeric `ds_user_id` cookie, ScrollOtter checks it against the viewer ID. This check is local and makes no extra requests. The numeric ID stays in memory for the connection. ScrollOtter doesn’t save it or send it to an AI provider.

## Uninstall ScrollOtter

Export anything you want to keep first. In `chrome://extensions`, choose **Remove** on ScrollOtter. This erases the extension’s stored data, including duplicate protection. Your exported files remain on disk.

If you’re updating, [reload the extension](help.md#update-scrollotter) instead. If you installed a desktop helper, remove it separately:

- **Go bridge:** Follow the [bridge removal instructions](../native/README.md#remove-the-bridge).
- **Standalone Mac helper:** Check the [Chrome registration](../native/README.md#chrome-registration-locations). Remove it only if it points to `~/Library/Application Support/Social Snoot/Instagram/assistant`, then remove that executable.
