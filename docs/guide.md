[← ScrollOtter](../README.md)

# Using ScrollOtter

Start on [Instagram Home](https://www.instagram.com/) with the otter panel open. Check the `@handle` at the top. Each account has its own settings, activity and limits in this Chrome profile.

[Find posts](#find-posts) · [Review matches](#review-matches) · [Compare followers](#compare-followers) · [Live actions](#live-actions) · [Limits](#action-limits) · [Settings](#save-and-transfer-settings)

## Find posts

Suppose you’re looking for lighting ideas from filmmakers you follow. In **Session**, choose **Rules only · no AI** and enter `window light, #shortfilm` in **Phrases or hashtags**. A post matches if either term appears in its caption or image description. To narrow the search to particular filmmakers, add their handles under **Only these creators**.

Choose **Like**, **Save** or both, leave **Run live on Instagram** off and click **Preview feed**. ScrollOtter checks which actions are available and shows what would fit within your limits. A preview uses none of your action allowance.

**Posts to check** starts at 20 for new accounts. You can choose up to 30. The scan starts where you are in the feed and scrolls to load more. Each distinct readable post counts once, including posts your filters skip. A scan can end early if no more readable posts load.

### Fine-tune the results

Open **Rules → Audience**. If you use an [AI decision maker](ai.md), you’ll also find the phrase and creator fields here.

- **Phrases and creators.** Separate entries with commas or line breaks. Phrases ignore case. Handles match exactly. You can fill in either list; when you fill in both, a post must match both.
- **Word matching.** Turn on **Require every included phrase** to find posts with all your terms. **Match complete words and hashtags** keeps `art` from matching `party`. It applies to included and skipped phrases.
- **Exclusions.** Enter terms such as `giveaway, #ad` in **Skip if mentioned**. Add handles to **Skip these creators** to protect them during profile cleanup too. Exclusions always win.
- **Age and frequency.** A **Post age** limit skips undated posts. **One post per creator per session** can still suggest several actions on that one post.
- **Like counts.** Set **Skip posts at this many likes** to `100` to skip posts with 100 or more likes. ScrollOtter checks the total again before acting. With this filter on, it also skips hidden, rounded or conflicting counts. Set it to `0` to switch the filter off.

[See the Session panel](../artwork/session.png)

## Review matches

Open **Review** after a preview. Expand a long caption or choose **Show in feed** to read the original. When Instagram shows an exact like count, you’ll see it beside the result.

Suggestions start checked. **None** clears them all so you can pick individual actions. You can edit suggested comments before sending. To leave Instagram unchanged, stop here or use **Discard** to delete the saved review.

**Wondering what got skipped?** Expand the skipped count to see the most common reasons first. Clear **Matches only** to inspect individual skips. If nothing matched, the panel shows the skips automatically.

### How long does a review last?

You can reopen the panel in the same Chrome tab and account to recover suggestions, selections and edits for **30 minutes from the first suggestion**. The panel shows the expiry time. Only the open panel keeps skipped posts and their counts. If every post was skipped, results expire 30 minutes after the scan ends.

A new preview replaces the saved review as matches arrive. A completed live run clears it. Restarting Chrome or reloading the extension clears temporary reviews.

Instagram sometimes unloads posts as you scroll. **Show in feed** and reviewed actions can scroll back to the last known position and wait briefly for a post to reappear. ScrollOtter rechecks the link, creator, caption, image description and posting time. It skips changed, missing or duplicate posts. Refreshing the page clears those scroll positions.

[See Review with an editable comment](../artwork/review.png)

## Compare followers

1. Keep one Instagram tab open. Choose **Open my profile for cleanup** in Session or visit your own profile. Check your handle.
2. Click **Compare followers and following**. ScrollOtter opens and scrolls both lists. This uses no AI and makes no relationship changes.
3. Choose a group under **Relationship**. **Not following you back** lists people you follow who don’t follow you. **Followers you don’t follow** shows the reverse. **Mutual follows** is read-only.
4. Search by handle if needed. Changing the filter or group clears the selection. You can stop here or check individual accounts. **Select up to limit** checks eligible accounts within your remaining allowance.

Only the **Follow back** or **Unfollow** button marked **live** starts a change. Check the selected names and count first. A follow-back uses the same daily follow limit as a feed follow. Unfollows have their own daily limit. Both use the shared 24-hour allowance.

The comparison is a snapshot. After each wait, ScrollOtter rechecks both lists for the next person. It waits for dialogs to close and checks that an unfollow prompt names the right person. If evidence changes or gets too old, it stops. [Why a comparison might stop](help.md#the-follower-comparison-stopped).

[See the profile comparison](../artwork/cleanup.png)

## Live actions

**Live actions change your Instagram account.** Comments are public. Following a private account may send a request. Instagram can restrict automated activity, even with limits in place. Check its [Terms of Use](https://help.instagram.com/581066165581870) before continuing.

Keep a single Instagram tab open and active. There are two ways to act on feed posts:

- **Run a selection from Review.** Check the totals and read any comments. A button such as **Run 3 selected actions live** starts immediately, even when **Run live on Instagram** is off in Session. ScrollOtter checks each post, its controls, your filters and limits again. It uses the reviewed decisions without another AI request.
- **Start a new automatic session.** In **Session**, turn on **Run live on Instagram**, then click **Start live session**. This scans from your current position and can send enabled actions, including comments, without asking about each post. Changing settings clears the checkbox.

**Pause** waits after the current step. **Stop session** interrupts waits and prevents new actions. A click or AI request already sent can still complete. Check Instagram for any open dialog, pending action or unsent draft before continuing.

Closing the panel, reloading the page, navigating away or switching tabs stops the session. Reopening the panel never resumes live actions. If Instagram shows a warning, [resolve it on Instagram first](help.md#live-actions-are-on-hold).

## Action limits

In **Rules → Action limits**, two limits apply at once:

- **All actions per 24 hours** defaults to **20** across likes, saves, follows, comments and unfollows, including reviewed actions and profile changes. Choose a whole number from 0 to 100. **Zero blocks all live actions.**
- **Daily limits by action** reset at local midnight. You can set different limits for each action. An unconfirmed attempt counts against both limits.

For example, a like at 11 pm still counts toward the shared limit after midnight. It drops out exactly 24 hours after the attempt. If only some actions on a post fit, the order is Like, Save, Follow, then Comment.

**Rules** shows what you’d have left at the limit you enter. [Activity](privacy.md#read-and-export-activity) shows what’s left at your saved limit. These counts cover this handle in this Chrome profile. They don’t include actions you take manually or on other devices.

### Timing

- **Days between comments per creator** uses full 24-hour periods. Zero turns off the cooldown.
- **AI budget and pacing** controls the minimum gap between live actions, even across sessions. Extra wait varies the gap up to the displayed maximum. Pauses and checks can take longer. The [AI request limit](ai.md#preview-and-control-requests) is separate.
- **Working days and hours** use your local time. The start is included and the end is excluded. Monday 22:00–06:00 includes early Tuesday. Equal times allow the whole selected day. These settings never start a session for you.

## Save and transfer settings

Choose **Rules → Save settings** to keep changes for this handle. Starting a feed preview or live run, including a reviewed selection, also saves ordinary edits. **Reconnect** restores saved settings and discards unsaved edits.

Under **Rules → Transfer or reset settings**:

1. **Export JSON** saves filters, AI instructions, action choices and limits. Keep the file private. It excludes your account, AI provider, reviews, activity, warning holds and permission to run live.
2. **Import JSON** accepts complete ScrollOtter settings files up to 64 KiB. Version 2 includes the shared limit. Version 1 gets the default of 20.
3. Imports, **Reset to defaults** and **Review legacy settings** open in Rules only for you to check. You can preview them without saving. Choose **Save settings** before running live, or **Reconnect** to undo.
