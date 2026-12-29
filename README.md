# Social Snoot · Instagram feed assistant

This standalone Chrome side panel uses your existing signed-in Instagram account and Apple Intelligence on this Mac. No server, API key or Node installation is needed to run it.

**Already using the extension from its old folder?** Stop any session and close the panel. In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `extension/` in this repository. Reload alone points to the old folder. Keep the existing installation until you have checked your settings and Activity: removing it can erase local history. The extension ID (`ljdhomolocjlndcipmacggficdfcneeo`) and installed helper are unchanged.

## Set up once

1. Enable Apple Intelligence on a Mac with macOS 26+ and Xcode Command Line Tools. Run `./install.command` from this repository's root to compile and register the local helper. Repeat only when the Swift code changes.
2. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `extension/` (the folder containing `manifest.json`). Pin **Social Snoot · Instagram** in the Extensions menu. After editing the extension, use **Reload** on that page.
3. Click the extension and choose **Open Instagram Home** if disconnected. It reuses an open Home tab in this window. Sign in, use the English desktop feed, then choose **Reconnect** and check the handle. If Chrome is already on [Instagram Home](https://www.instagram.com/), the panel connects when opened.

The assistant checks the visible Profile link, the avatar in the navigation sidebar and the username beside **Switch**. Expand the readable-post count to see what it found. It waits briefly for navigation to load, checks the account again before each interaction and stops on conflicting identities. It never uses a remembered handle as proof of who is signed in.

If it cannot identify one account, close open menus and widen Chrome or narrow the side panel until **Profile** appears, then select **Reconnect**. The Apple Intelligence test checks the local model separately from your Instagram connection.

Earlier attempts still count, but only timestamps and targets are known for 1.0 attempts.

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
- **Working hours** apply to manual starts and ongoing runs. The start is inclusive and the end exclusive. For example, 22:00 to 06:00 spans midnight. Matching start and end times allow all day. Nothing starts automatically when the window opens.
- **Audience** supports exact handles, case-insensitive phrases and hashtags, and post age. A creator list restricts the feed to those handles. A phrase list matches any substring of the readable caption or image description. Exclusions take precedence. An age filter skips undated posts. **One post per creator** allows multiple actions on one post but skips more posts by that creator in this session.
- **Activity** shows remaining limits and the latest 100 matching attempts. Filter by action or unconfirmed status. **Export CSV** downloads every matching record, including comment text, with UTC timestamps.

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
