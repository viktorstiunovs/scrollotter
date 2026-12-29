# Social Snoot · Instagram feed assistant

This standalone Chrome side panel uses your signed-in Instagram account. Choose local rules, Apple Intelligence or a supported subscription through a local CLI. The extension requires no dashboard or API key.

**Updating to 1.3:** run `./install.command` once to update the native helper, then reload the extension in `chrome://extensions` and reopen the side panel. Rules-only sessions and profile cleanup work without the helper.

**Already using the extension from its old folder?** Stop any session and close the panel. In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `extension/` in this repository. Reload alone points to the old folder. Keep the existing installation until you have checked your settings and Activity: removing it can erase local history. The extension ID (`ljdhomolocjlndcipmacggficdfcneeo`) and installed helper are unchanged.

## Set up once

1. For AI, run `./install.command` from this repository's root on a Mac with macOS 26+ and Xcode Command Line Tools. Enable Apple Intelligence in System Settings if using the local model. Repeat installation when the Swift code changes.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `extension/` (the folder containing `manifest.json`). Pin **Social Snoot · Instagram** in the Extensions menu. After editing the extension, use **Reload** on that page.
3. Click the extension and choose **Open Instagram Home** if disconnected. It reuses an open Home tab in this window. Sign in, use the English desktop feed, then choose **Reconnect** and check the handle. If Chrome is already on [Instagram Home](https://www.instagram.com/), the panel connects when opened.

The assistant checks the visible Profile link, the avatar in the navigation sidebar and the username beside **Switch**. Expand the readable-post count to see what it found. It waits briefly for navigation to load, checks the account again before each interaction and stops on conflicting identities. It never uses a remembered handle as proof of who is signed in.

If it cannot identify one account, close open menus and widen Chrome or narrow the side panel until **Profile** appears, then select **Reconnect**. The Apple Intelligence test checks the local model separately from your Instagram connection.

Earlier attempts still count, but only timestamps and targets are known for 1.0 attempts.

## Choose a decision maker

Select **Session → Decision maker**. Your choice is saved per Instagram account when you start a session or save settings. The panel checks local availability or sign-in. Expand the readable-post count to test an AI provider with a sample. Testing a cloud provider uses its allowance.

- **Rules only** never calls a model. Choose Like or Save and set a positive creator or phrase filter in **Rules**. For a pet account try `pug, #puglife, pug puppy` and exclude `giveaway, sponsored`. This matches readable text, not the contents of a video. A creator list and a phrase list must both match when both are set.
- **Apple Intelligence** is the default. Uses the Mac's on-device Foundation Models framework, with no cloud tokens.
- **ChatGPT** uses [Codex CLI](https://developers.openai.com/codex/noninteractive/). Install a current version and run `codex login` with ChatGPT. `codex login status` must show ChatGPT, not an API key.
- **Claude** uses [Claude Code](https://code.claude.com/docs/en/authentication). Install a current version and run `claude auth login` with your Claude account. Your plan and organization must allow non-interactive CLI use.

Both CLI options are for this owner's local setup. The helper looks in `~/.local/bin`, `/opt/homebrew/bin` and `/usr/local/bin`. Sign in with the CLI itself; the extension never receives its credentials. Cloud modes send your instructions and up to 900 caption characters and 400 image-description characters to the selected service, including during preview. Usage limits and any additional usage billing depend on the plan. Unavailable providers stop the run; there is no automatic switch or API-key fallback.

The extension checks audience rules, available controls, attempts, limits and cooldowns before asking AI. If nothing is eligible, it skips the model call. Running reviewed selections reuses the saved decisions.

## First preview

1. Expand the readable-post count under your handle. **Test Apple Intelligence** runs a sample caption on your Mac without reading a post for the test or clicking Instagram controls.
2. Check the available actions. These counts describe the currently loaded posts before filters and daily limits. If no posts are readable, wait for the feed to load, make sure the Profile link and post controls are visible, and **Reconnect**. Ambiguous controls, sponsored posts and your own posts are skipped.
3. On **Session**, enter your interests, choose three posts and leave **Run live on Instagram** off. Select **Preview feed**. In **Review**, expand a caption or choose **Show in feed** to see the original. Turn off **Matches only** to see why other posts were skipped.

## Run a session

Keep just one Instagram tab open for live runs. Reload after switching accounts and reconnect. Check the handle, replace the example interests with your topics and preferred tone, choose actions, then select 1–30 posts. Settings are saved for this handle when starting a session or choosing **Save settings** in Rules. Live mode resets after each session.

- **Preview feed** scrolls through posts without clicking engagement controls. In **Review**, use **All** or **None**, choose individual actions and edit comments. Check the action totals at the bottom. **Run … selected actions live** sends those choices immediately, even when automatic live mode is off. It rechecks controls, filters and budgets, skips changed or unloaded posts and does not ask AI again.
- **Returning to a review:** Reopen the panel on the same tab and Instagram account within 30 minutes of the first suggestion. **Reconnect** if needed, then open **Review**. Only matching posts, selections and edits are restored. Live mode never resumes automatically. Choose **Discard** to clear the review. A new preview replaces it as suggestions arrive; completing a run also clears the previous review.
- **Run live on Instagram** → **Start live session** starts a fresh automatic pass from your current position. It can like, save, follow or request to follow, and submit public comments. **Save** bookmarks a matching post using Instagram's own control. Instagram can restrict accounts for automated activity.
- **Pause** takes effect after the current step. Keep the tab active and choose **Resume** to continue. **Stop session** interrupts waits; a click already sent cannot be recalled. If an Instagram prompt appears or a result is unclear, check Instagram directly, including any unsent draft. The assistant does not dismiss prompts or retry uncertain sends. It checks visible UI, not server-side delivery.

The model sees caption snippets and image alt text, not video, audio or pixels. It skips posts without readable context. Comments require a caption and an empty inline field. The assistant skips commenting when it sees collapsed comments, a visible comment by you or a previously attempted identical comment. Edited comments must be 6–180 characters on one line without links, tags or mentions. Follows require the author's **Follow** button on that post.

The extension uses the English desktop home feed. Changes to Instagram's markup can make a post unreadable. It does not open profiles or comment dialogs to find missing controls.

## Rules and activity

- **Daily limits** count attempts by action, including unconfirmed attempts. Zero disables an action. Counts reset at local midnight. Preview simulates the available budget without consuming it. The minimum gap applies between live actions across sessions.
- **Extra wait** adds a random amount between zero and the configured maximum. A 10-second minimum plus 5 extra seconds gives a 10–15 second spacing target; verification, pauses or slow pages may take longer. Set extra wait to zero for a fixed minimum.
- **Skip posts at this many likes** skips posts at or above the threshold, including videos. With this enabled, hidden or rounded counts also skip the post. Zero disables the filter.
- **Days between comments per creator** uses rolling 24-hour days for the signed-in account. Confirmed and uncertain comment attempts count, as do earlier suggestions during the same preview. Other actions remain eligible. Only this extension's recorded history is available; manual comments on other posts are unknown.
- **Working hours** apply to manual starts and ongoing runs. The start is inclusive and the end exclusive. For example, 22:00 to 06:00 spans midnight. Matching start and end times allow all day. Nothing starts automatically when the window opens.
- **Audience** supports exact handles, case-insensitive phrases and hashtags, and post age. A creator list restricts the feed to those handles. A phrase list matches any substring of the readable caption or image description. Exclusions take precedence. An age filter skips undated posts. **One post per creator** allows multiple actions on one post but skips more posts by that creator in this session.
- **Activity** shows remaining limits and the latest 100 matching attempts. Filter by action or unconfirmed status. **Export CSV** downloads every matching record, including comment text, with UTC timestamps.

## Profile cleanup

1. With only one Instagram tab open, choose **Open my profile for cleanup** under **Session**. When your own profile shows **Edit profile**, select **Reconnect**.
2. Select **Compare followers and following**. The assistant opens and scrolls both lists without using AI or changing relationships. Keep the tab active. It needs exact totals and complete readable lists. If Instagram hides accounts, mixes suggestions into the list or unloads earlier rows, the comparison may stop.
3. Review **Not following you back**, **Followers you don’t follow** or **Mutual follows**. Nothing is selected initially. Choose accounts individually or use **Select up to limit**. Names in **Skip these creators** are protected.
4. The live button runs only the selected follow-backs or unfollows. It rechecks both lists first. A follow-back can send a request. Unfollowing requires a confirmation dialog naming the target. Missing or unexpected evidence stops the batch. Close open dialogs and reconnect before starting over.

Follow-backs share the feed's follow limit. Unfollows have a separate daily limit. Both use working hours, spacing, pause/stop and Activity. Comparison results are temporary. Attempts are retained per action and handle, so even an uncertain attempt cannot be repeated automatically. The comparison is a snapshot: changes between reads may not be visible immediately.

## Local state and checks

Chrome session storage holds the review's readable post text, AI suggestions, edits and selections. Expired reviews cannot be run or restored and are cleaned up on reconnect. Restarting Chrome or reloading the extension clears session storage.

Chrome local storage holds per-handle preferences and attempts, including creator, post ID, action, time, outcome and attempted comment text. An attempt is recorded before dispatch and released if the extension knows no click occurred. An uncertain result stays recorded to prevent repeats. Preview does not add attempts. Changing Chrome profiles or removing the extension loses this history. The helper doesn't read credentials or cookies; Chrome starts it for one decision and it exits.

To uninstall, remove the extension in Chrome, then delete `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/net.socialsnoot.instagram.json` and `~/Library/Application Support/Social Snoot/Instagram/assistant`.

## Development checks

Use Node.js 22+ from this repository's root. `npm test` runs the offline rules and recovery tests without installing dependencies.

For the browser check, install the native helper first, then run:

```sh
npm ci
./node_modules/.bin/playwright install chromium
npm run test:browser
```

The browser check uses a fresh profile, intercepts Instagram with a synthetic feed, checks a real local AI preview, then uses fixed model answers to test browser actions.
