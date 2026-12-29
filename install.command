#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
support="$HOME/Library/Application Support"
bin="$support/Social Snoot/Instagram"
hosts="$support/Google/Chrome/NativeMessagingHosts"
mkdir -p "$bin" "$hosts"
swiftc -parse-as-library -target "$(uname -m)-apple-macos26.0" Assistant.swift Subscription.swift -o "$bin/assistant.new"
mv "$bin/assistant.new" "$bin/assistant"
cat > "$hosts/net.socialsnoot.instagram.json" <<EOF
{
  "name": "net.socialsnoot.instagram",
  "description": "Social Snoot local Instagram decisions",
  "path": "$bin/assistant",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://ljdhomolocjlndcipmacggficdfcneeo/"]
}
EOF
echo "Local AI installed. In chrome://extensions enable Developer mode, then Load unpacked:"
echo "$PWD/extension"
