[← ScrollOtter](../README.md)

# Help and updates

[Installation](#install-the-right-folder) · [Updates](#update-scrollotter) · [Connection](#the-account-is-wrong-or-the-panel-says-preview-only) · [Feed](#no-readable-posts-or-no-matches) · [Followers](#the-follower-comparison-stopped) · [Warnings](#live-actions-are-on-hold)

## Install the right folder

Follow the [Chrome installation steps](../README.md#install-in-chrome). If Chrome says the manifest is missing, open the folder you selected. You should see `manifest.json` directly inside it.

- **From the public ZIP:** Unzip `scrollotter-main.zip` and select `scrollotter-main/extension/`. Keep this folder in place. Chrome loads the extension from here.
- **From GitHub Actions:** For a smaller download, sign in to GitHub and open a successful [checks run](https://github.com/viktorstiunovs/scrollotter/actions/workflows/check.yml). Under **Artifacts**, download `scrollotter-chrome`. Extract it, then extract the versioned ZIP inside. Select the folder that contains `manifest.json`.

If you can’t see the otter, open Chrome’s **Extensions** menu and pin **ScrollOtter**. The extension works in desktop Chrome 123 or later on Windows, macOS and Linux.

## Update ScrollOtter

**Keep the existing installation.** Removing it deletes local settings, history and duplicate protection. These steps also work when upgrading from Social Snoot.

1. Stop any session and close the panel. [Download the latest ZIP](https://github.com/viktorstiunovs/scrollotter/archive/refs/heads/main.zip) and extract it.
2. Replace the contents of the `extension` folder Chrome already loads with the new `extension` files.
3. Open `chrome://extensions` and click **Reload** on ScrollOtter. If you moved the folder, use **Load unpacked** at its new location.
4. Reopen the panel on [Instagram Home](https://www.instagram.com/). Verify the handle, saved settings, **Activity** and selected AI provider. Grant desktop access if you use a helper and Chrome asks again.

The extension ID (`ljdhomolocjlndcipmacggficdfcneeo`), account storage keys and Mac helper protocol are unchanged. If you see **Review legacy settings**, [check them before saving](guide.md#save-and-transfer-settings).

## The account is wrong or the panel says Preview only

Sign in to the intended account. Keep one Instagram tab open, close any menus or dialogs and reload Home or your own profile. The panel reconnects automatically. **Reconnect** repeats the check and discards unsaved settings.

On Home, expand **Initial feed check** to see how ScrollOtter identified the account and which controls it can read. The signed-in account details can work in any display language, even without a sidebar. ScrollOtter can also use an explicit profile link or account switcher. A nearby avatar alone isn’t enough.

If ScrollOtter can identify a handle but can’t verify the active account for changes, you can still preview posts or compare lists. Conflicting account details stop the session. Refreshing, navigating away or switching tabs also stops a run and clears live mode.

## No readable posts or no matches

**No readable posts:** Scroll to a regular Home post with a visible creator, post link and action buttons. Choose **Reconnect** to refresh the count. ScrollOtter skips your own posts, sponsored content, duplicates and posts it can’t identify reliably. Some controls, including Like, Follow and parts of the relationship dialogs, rely on English labels. Changes to Instagram’s layout can also affect them.

**Posts checked, no matches:** In **Review**, expand the skipped count. If you filled in both phrases and creators, both must match. Also check the like threshold, available actions and remaining limits. [How the filters work](guide.md#fine-tune-the-results).

## The follower comparison stopped

Close any open list or prompt and check that you’re on your own profile. Wait for both exact totals to load, then click **Compare followers and following** again. The panel tells you which control or count it couldn’t verify. It can identify your profile even if **Edit profile** is missing.

ScrollOtter needs a complete list with a clear link to your profile, either through its URL or the control that opened it. Rounded totals without an exact count, hidden accounts, unloaded rows, or suggestions mixed into the list can prevent a reliable comparison.

Before any live change, ScrollOtter rechecks both lists. If the lists disagree, a prompt is unclear, or 30 seconds have passed since it checked the list the person was absent from, it stops. It waits for delayed dialogs without repeating a click. Check Instagram before starting over.

## Live actions are on hold

If Instagram shows a restriction, automated activity warning or security check, **stop and follow Instagram’s instructions**. Only Instagram can confirm your account status.

When ScrollOtter recognizes a visible warning on Home or your profile, it stops. For a verified handle, it also blocks live actions for that account. Reconnecting, restarting Chrome or resetting settings won’t clear a saved hold.

1. Resolve the warning on Instagram and wait for any restriction to end. Check for pending actions or an unsent draft.
2. Once the notice is gone, reconnect to the same account. You can preview posts and compare lists while the hold remains.
3. With one Instagram tab open, select **I’ve resolved it. Recheck account**. A successful check clears ScrollOtter’s local hold. Live mode stays off and no session restarts.

If the panel says it couldn’t save a permanent hold, **keep the panel open** and resolve the [storage problem](privacy.md#what-chrome-keeps) before continuing. Detection covers specific English notices. It can miss other languages, unfamiliar wording and notices that appear between checks.

## An action is unconfirmed

Check Instagram directly before trying anything manually. **Unconfirmed** can mean the click went through but ScrollOtter couldn’t verify the result. The attempt stays in [Activity](privacy.md#read-and-export-activity) and won’t be retried automatically.

## An AI provider is unavailable

**`chrome.runtime.sendNativeMessage is not a function`** means the panel opened before Chrome made desktop messaging available. [Update ScrollOtter](#update-scrollotter) to 2.0.5 or later. If you need a quick fix, save your settings, close the panel and reopen it. Select the same provider again. You can leave desktop access enabled.

Check the selected provider in **Session**, then follow the [provider setup and test steps](ai.md#choose-and-check-a-provider). You can switch to **Rules only · no AI** for feed previews. Profile comparison works without a provider or desktop helper.

For removal instructions, see [Uninstall ScrollOtter](privacy.md#uninstall-scrollotter).
