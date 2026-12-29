<h1 align="center">
  <img src="artwork/otter.svg" width="84" height="84" alt="ScrollOtter logo"><br>
  ScrollOtter
</h1>

<p align="center">
  <strong>WORK IN PROGRESS</strong> &nbsp;·&nbsp; Version 2.0.4
</p>

<p align="center">
  Find posts in your Instagram Home feed and see who follows you back.<br>
  Preview likes, saves and comments in Chrome’s side panel.
</p>

<p align="center">
  <a href="https://github.com/viktorstiunovs/scrollotter/archive/refs/heads/main.zip"><strong>Download ZIP</strong></a> &nbsp;·&nbsp;
  <a href="#install-in-chrome">Install</a> &nbsp;·&nbsp;
  <a href="docs/guide.md">User guide</a>
</p>

![ScrollOtter with sample accounts: a creator filter, an optional AI comment draft and a follower comparison.](artwork/overview.png)

## Install in Chrome

ScrollOtter works in **desktop Chrome 123 or later** on Windows, macOS and Linux. It uses your Instagram sign-in. You don’t need an AI account, API key or desktop helper.

1. [Download the ZIP](https://github.com/viktorstiunovs/scrollotter/archive/refs/heads/main.zip) and unzip it into a permanent folder.
2. Open `chrome://extensions` and turn on **Developer mode**. Click **Load unpacked** and select `scrollotter-main/extension/`, the folder containing `manifest.json`.
3. Sign in to [Instagram Home](https://www.instagram.com/). In Chrome’s **Extensions** menu, pin **ScrollOtter**. Click the otter and check that the panel shows your `@handle`.

Already installed? [Update without losing your settings or history](docs/help.md#update-scrollotter).

## Try a preview

Preview scrolls your feed without liking, saving, following or commenting.

1. In **Session**, choose **Rules only · no AI**. Try a phrase from a visible caption, such as `window light`, or enter a handle under **Only these creators**.
2. Leave **Like** checked, set **Posts to check** to **3** and keep **Run live on Instagram** off. Click **Preview feed**.
3. In **Review**, choose **Show in feed** to revisit a post. If nothing matched, expand the skipped count to see why.

To [compare followers and following](docs/guide.md#compare-followers) without changing either list, go back to **Session** and select **Open my profile for cleanup**.

> [!WARNING]
> The live button in **Review** sends checked actions even when **Run live on Instagram** is off. Instagram can restrict accounts for automated activity. Read [how live actions work](docs/guide.md#live-actions) and Instagram’s [Terms of Use](https://help.instagram.com/581066165581870) first.

## Guides

- [Using ScrollOtter](docs/guide.md) · Filter posts, review matches, compare followers and set limits.
- [Optional AI](docs/ai.md) · Set up Chrome AI, Apple Intelligence, ChatGPT or Claude.
- [Privacy and activity](docs/privacy.md) · See what stays on your device and export your history.
- [Help and updates](docs/help.md) · Reconnect an account, resolve a warning or update ScrollOtter.
- [Development](docs/development.md) · Build, test and package the extension.

ScrollOtter is independent of Instagram and Meta.
