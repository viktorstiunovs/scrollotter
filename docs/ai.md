[← ScrollOtter](../README.md)

# Set up optional AI

Use **Rules only · no AI** to match posts for likes and saves. If you’d like help deciding which posts fit your interests, or want draft comments and follow suggestions, choose an AI provider.

## Choose and check a provider

In **Session → Decision maker**, select a provider. ScrollOtter checks whether it’s ready and never switches providers automatically.

### On this device

- **Chrome AI · on device** uses Gemini Nano through Chrome’s [Prompt API](https://developer.chrome.com/docs/ai/prompt-api). You need Chrome 138 or later and a supported device. Hardware, language, storage and workplace policies can affect availability. The model download can be several GB. It only starts when you choose **Set up Chrome AI**.
- **Apple Intelligence · Mac** needs a supported Mac with macOS 26 or later, Apple Intelligence enabled and Xcode Command Line Tools installed. In Terminal, run `./install.command` from the top of the extracted repository to build the Swift helper. The installer preserves a compatible Chrome registration. If you already have the helper, you can keep using it.

### With a subscription

1. For **ChatGPT · Codex CLI**, install [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) and run `codex login`. For **Claude · Claude Code**, install [Claude Code](https://code.claude.com/docs/en/authentication) and run `claude auth login`.
2. Sign in with your subscription. The helper rejects API-key sign-in. Check that your plan and organization allow CLI access. Usage limits and extra charges depend on your plan.
3. [Install the desktop bridge](../native/README.md#setup) for your operating system. The Mac Swift helper also supports both providers.

### Test the connection

Apple Intelligence, ChatGPT and Claude require **Allow desktop access** before Chrome can contact the helper. After you allow access, ScrollOtter checks the connection automatically. If the panel still shows an error, see [desktop AI troubleshooting](help.md#an-ai-provider-is-unavailable). **Remove desktop access** revokes this permission for all accounts.

Once the provider is ready, expand **Initial feed check** and click its test button. The test uses a sample caption and takes no Instagram actions. Cloud tests use your subscription allowance.

## Preview and control requests

In **AI engagement instructions**, describe the posts you want and how you want to sound. For example:

> Look for practical lighting tips from filmmakers. If the post shows a technique but leaves out a detail, ask one short question about how they did it.

Choose at least one allowed action. Leave **Run live on Instagram** off and click **Preview feed**.

**Cloud providers receive text even during previews.** A request can include up to 500 characters of your instructions, 900 of the caption and 400 of the image description. ScrollOtter sends no media files. [Read about privacy](privacy.md).

Set **Rules → AI budget and pacing → Maximum AI requests** for each preview or live session. Session shows the smaller of this number and **Posts to check**. With 20 posts and a budget of five, only the first five eligible posts with text reach the model. ScrollOtter checks filters, controls, history and limits first. It keeps scanning after the budget runs out and reports how many posts hit the limit.

Set the budget to zero to prevent model calls during a scan. Rules only, [reviewed actions](guide.md#live-actions) and profile cleanup always use zero requests.

## Review comments before posting

Comments are public. To read and edit each one before posting, use **Preview feed** and open **Review**. An automatic live session can post comments without a review.

The post needs a caption and an empty inline comment field. ScrollOtter skips comments when it sees a reply from you, a collapsed comment thread or the same comment text in your history. Keep edits to 6–180 characters on one line, without links, tags or mentions.

If a provider is unavailable, check its selection, desktop permission, helper and CLI sign-in, then try the sample test or choose **Rules only · no AI**. See [help](help.md) for other troubleshooting.
