#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
support="$HOME/Library/Application Support"
bin="$support/Social Snoot/Instagram"
hosts="$support/Google/Chrome/NativeMessagingHosts"
manifest="$hosts/net.socialsnoot.instagram.json"
origin="chrome-extension://ljdhomolocjlndcipmacggficdfcneeo/"
mkdir -p "$bin" "$hosts"
if [[ -e "$manifest" || -L "$manifest" ]]; then
  if [[ ! -f "$manifest" || -L "$manifest" ||
        "$(plutil -extract name raw "$manifest")" != net.socialsnoot.instagram ||
        "$(plutil -extract type raw "$manifest")" != stdio ||
        "$(plutil -extract allowed_origins raw "$manifest")" != 1 ||
        "$(plutil -extract allowed_origins.0 raw "$manifest")" != "$origin" ]]; then
    echo "Unexpected Chrome registration. Check $manifest before installing." >&2
    exit 1
  fi
fi
build=$(mktemp -d "$bin/.scrollotter.XXXXXX")
trap 'rm -rf "$build"' EXIT
swiftc -parse-as-library -target "$(uname -m)-apple-macos26.0" Assistant.swift Subscription.swift -o "$build/assistant"
mv "$build/assistant" "$bin/assistant"
if [[ -f "$manifest" ]]; then
  echo "Kept your existing Chrome host: $(plutil -extract path raw "$manifest")"
else
  file="$build/host.json"
  plutil -create xml1 "$file"
  plutil -insert name -string net.socialsnoot.instagram "$file"
  plutil -insert description -string "ScrollOtter for Mac" "$file"
  plutil -insert path -string "$bin/assistant" "$file"
  plutil -insert type -string stdio "$file"
  plutil -insert allowed_origins -array "$file"
  plutil -insert allowed_origins.0 -string "$origin" "$file"
  plutil -convert json "$file"
  ln "$file" "$manifest"
fi
echo "ScrollOtter Mac helper installed. Load or reload this folder in chrome://extensions:"
echo "$PWD/extension"
