[← ScrollOtter](../README.md) · [AI setup](../docs/ai.md)

# ScrollOtter desktop AI bridge

This is a separate, per-user bridge for the existing extension ID
`ljdhomolocjlndcipmacggficdfcneeo`. It speaks the v1
`net.socialsnoot.instagram` native-messaging protocol. Codex and Claude require
their subscription CLI sign-in; API-key authentication is rejected. No keys
are read or passed by the bridge. Apple requests are forwarded only on macOS
to the existing `~/Library/Application Support/Social Snoot/Instagram/assistant`.

## Setup

Install [Go 1.23 or newer](https://go.dev/dl/) and the native executable (`codex` or `claude`) for
your platform. Use `codex login` with ChatGPT or `claude auth login` with a
Claude subscription. The bridge
searches `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, and
`/bin` on Unix. On Windows it searches `%USERPROFILE%\.local\bin` and
`%USERPROFILE%\AppData\Local\Microsoft\WinGet\Links` for `.exe` files only;
`.cmd` wrappers are deliberately not supported.

Run these commands from `native/` in the repository. On macOS you can also
use the Swift helper alone if you have macOS 26+ and Xcode Command Line Tools.

**Linux or macOS:**

```sh
mkdir -p "$HOME/.local/bin"
go build -o "$HOME/.local/bin/instagram-bridge" .
"$HOME/.local/bin/instagram-bridge" install
```

**Windows PowerShell:**

```powershell
$bin = "$HOME\.local\bin"
New-Item -ItemType Directory -Force $bin | Out-Null
go build -o "$bin\instagram-bridge.exe" .
& "$bin\instagram-bridge.exe" install
```

Chrome launches that exact path. Repeating installation at the same path is safe;
different manifests or registry default values are never replaced. It does not
modify the old `assistant` binary. Do not run this as administrator.

In ScrollOtter, select a desktop provider under **Session** and choose
**Allow desktop access**. Expand the readable-post count and run the sample
test. Cloud tests send a synthetic caption to the provider and use its allowance.

### Upgrade from the macOS v1 host

The existing Mac helper still works. You only need these steps to switch from
the Swift registration to the Go bridge. `install.command` can also install or
update the Swift binary after Go registration without taking over the host.

Back up the existing manifest listed below somewhere outside
`NativeMessagingHosts`, then remove **only that manifest** and run the bridge's
`install` command. Keep the existing `assistant` binary in place for Apple
Intelligence. To revert, run the bridge's `uninstall` and restore your backup
to its original filename. Do not overwrite another registration if it has
changed in the meantime.

## Chrome registration locations

The manifest is installed at:

* macOS: `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/net.socialsnoot.instagram.json`
* Linux: `~/.config/google-chrome/NativeMessagingHosts/net.socialsnoot.instagram.json`
* Windows: `%USERPROFILE%\AppData\Local\ScrollOtter\net.socialsnoot.instagram.json`,
  registered at
  `HKCU\Software\Google\Chrome\NativeMessagingHosts\net.socialsnoot.instagram`.

## Remove the bridge

Run the same binary at the same path with `uninstall` to remove its matching
manifest and, on Windows, its matching registry default value. It refuses to
remove a changed or unrelated registration. Delete the bridge binary yourself.
Windows leaves the registry key and any other values intact; it can be installed
again when the default value is absent.

## What the bridge can do

Requests are limited to 32 KiB and output to 256 KiB; the bridge uses private
temporary working directories, fixed provider commands and a restricted
environment. CLI options depend on the installed provider versions and may
need updating if their security flags change. Provider processes still access
their own local subscription state and contact their services.
Chrome's supplied origin must exactly match the extension ID; a direct stdin
smoke test may omit the origin. On Windows the optional Chrome parent-window
argument is also accepted. This origin check is not authentication against
other local processes, which can run the bridge directly.

## Checks

Run `go test ./...` and `go vet ./...` from `native/`. The tests use fake
provider processes, temporary directories and framed messages. The Windows
registration smoke test runs separately on the disposable GitHub runner.
Neither verification requires access to a subscription.
