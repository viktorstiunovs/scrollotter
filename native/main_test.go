package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestFrames(t *testing.T) {
	var b bytes.Buffer
	if err := frameWrite(&b, []byte(`{"ok":true}`)); err != nil {
		t.Fatal(err)
	}
	got, err := frameRead(&b, maxRequest)
	if err != nil || string(got) != `{"ok":true}` {
		t.Fatal(string(got), err)
	}
	for _, n := range []uint32{0, maxRequest + 1, 10} {
		b.Reset()
		_ = binary.Write(&b, binary.NativeEndian, n)
		if _, err := frameRead(&b, maxRequest); err == nil {
			t.Fatal("accepted invalid frame", n)
		}
	}
}

func TestDecision(t *testing.T) {
	for _, s := range []string{
		`{}`,
		`{"reason":"x","like":true,"follow":false,"comment":"","extra":1}`,
		`{"reason":"x","like":null,"follow":false,"comment":""}`,
		`{"reason":"x","like":true,"follow":false,"comment":""} {}`,
		`{"reason":"x","like":false,"like":true,"follow":false,"comment":""}`,
		`{"reason":"x","Like":true,"follow":false,"comment":""}`,
		`{"reason":" ","like":true,"follow":false,"comment":""}`,
	} {
		if _, err := strictDecision([]byte(s)); err == nil {
			t.Fatal("accepted", s)
		}
	}
	if _, err := strictDecision([]byte(`{"reason":"x","like":true,"follow":false,"comment":""}`)); err != nil {
		t.Fatal(err)
	}
}

func TestFakeCodex(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fake executable is a shell script")
	}
	home := t.TempDir()
	dir := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	script := `#!/bin/sh
if [ "$1" = login ]; then echo "Logged in using ChatGPT"; exit; fi
case "$*" in *"secret-post"*) exit 7;; esac
cat >/dev/null
printf '%s' '{"reason":"test","like":true,"follow":false,"comment":""}'
`
	if err := os.WriteFile(filepath.Join(dir, "codex"), []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
	req := []byte(`{"provider":"codex","interests":"x","caption":"secret-post","description":""}`)
	got, err := handle(req, home)
	if err != nil {
		t.Fatal(err)
	}
	var response map[string]json.RawMessage
	if json.Unmarshal(got, &response) != nil || string(response["provider"]) != `"codex"` || len(response["decision"]) == 0 {
		t.Fatal(string(got))
	}
	if _, err = handle([]byte(`{"provider":"codex","caption":"x","description":""}`), home); err == nil {
		t.Fatal("missing field accepted")
	}
}

func TestPathsAndLimit(t *testing.T) {
	p, err := manifestPath(t.TempDir())
	if err != nil || !strings.HasSuffix(p, host+".json") {
		t.Fatal(p, err)
	}
	b := limitedBuffer{cancel: func() {}}
	if _, err := b.Write(make([]byte, maxOutput+1)); err != errOutputLimit {
		t.Fatal("accepted oversized output")
	}
	if _, err := executable(t.TempDir(), "arbitrary"); err == nil {
		t.Fatal("accepted arbitrary executable")
	}
}

func TestRegistrationDoesNotOverwrite(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("registry must not be touched by tests")
	}
	home := t.TempDir()
	t.Setenv("HOME", home)
	path, err := manifestPath(home)
	if err != nil {
		t.Fatal(err)
	}
	if err := registration("install"); err != nil {
		t.Fatal(err)
	}
	if err := registration("install"); err != nil {
		t.Fatal("identical install failed", err)
	}
	if err := registration("uninstall"); err != nil {
		t.Fatal(err)
	}
	if err := registration("install"); err != nil {
		t.Fatal("reinstall failed", err)
	}
	if err := os.WriteFile(path, []byte("unrelated"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := registration("install"); err == nil {
		t.Fatal("accepted unrelated manifest")
	}
	if err := registration("uninstall"); err == nil {
		t.Fatal("removed unrelated manifest")
	}
	if b, err := os.ReadFile(path); err != nil || string(b) != "unrelated" {
		t.Fatal("manifest changed", err)
	}
}

func TestBridgeHelper(t *testing.T) {
	for _, arg := range os.Args {
		switch arg {
		case "bridge-helper-overflow":
			_, _ = os.Stdout.Write(make([]byte, maxOutput+1))
			fallthrough
		case "bridge-helper-timeout":
			time.Sleep(10 * time.Second)
			os.Exit(0)
		}
	}
}

func TestRunLimits(t *testing.T) {
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	home := t.TempDir()
	for _, mode := range []string{"overflow", "timeout"} {
		limit := 150 * time.Millisecond
		if mode == "overflow" {
			limit = 8 * time.Second
		}
		start := time.Now()
		_, err := run(exe, []string{"-test.run=TestBridgeHelper", "--", "bridge-helper-" + mode}, nil, home, limit, false)
		if err == nil {
			t.Fatal(mode, "accepted")
		}
		if mode == "overflow" && err != errOutputLimit {
			t.Fatal("wrong overflow failure", err)
		}
		if time.Since(start) > 3*time.Second {
			t.Fatal(mode, "did not stop promptly")
		}
	}
}

func TestRequestValidation(t *testing.T) {
	for _, s := range []string{
		`null`, `{}`, `{"interests":"","caption":"","description":"","provider":null}`,
		`{"interests":"","caption":"","description":"","probe":null}`,
		`{"interests":"","caption":"","description":"","probe":"true"}`,
		`{"interests":"","caption":"","description":"","other":1}`,
		`{"interests":"","caption":"","description":"","Provider":"apple"}`,
		`{"interests":"","caption":"","description":"","provider":"apple","provider":"codex"}`,
		`{"interests":"","caption":"","description":""} {}`,
	} {
		if _, err := parseRequest([]byte(s)); err == nil {
			t.Fatal("accepted", s)
		}
	}
	if _, err := handle([]byte(`{"interests":"","caption":"","description":"","provider":""}`), t.TempDir()); err == nil || !strings.Contains(err.Error(), "Unknown") {
		t.Fatal(err)
	}
	if _, err := parseRequest([]byte(`{"interests":"","caption":"","description":"","probe":false}`)); err != nil {
		t.Fatal(err)
	}
}

func TestLaunchArguments(t *testing.T) {
	if !validLaunch(nil) || !validLaunch([]string{origin}) || validLaunch([]string{"chrome-extension://other/"}) || validLaunch([]string{origin, "garbage"}) || validLaunch([]string{origin, "--parent-window=abc"}) {
		t.Fatal("invalid origin or launch validation")
	}
	if got := validLaunch([]string{origin, "--parent-window=123"}); got != (runtime.GOOS == "windows") {
		t.Fatal("parent window", got)
	}
}

func TestFakeClaudeStructured(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fake executable is a shell script")
	}
	home := t.TempDir()
	dir := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, ".claude.json"), []byte("non-pristine home"), 0600); err != nil {
		t.Fatal(err)
	}
	t.Setenv("ANTHROPIC_API_KEY", "do-not-inherit")
	script := `#!/bin/sh
test -z "$ANTHROPIC_API_KEY" || exit 8
test "$PWD" != "$HOME" || exit 9
case "$*" in
  *"auth status"*) printf '%s' '{"loggedIn":true,"authMethod":"claude.ai"}';;
  *) case "$*" in *"--safe-mode"*"--restricted"*"--setting-sources"*"--tools"*"--strict-mcp-config"*"--disable-slash-commands"*) ;; *) exit 10;; esac
     case "$*" in *"private-caption"*) exit 11;; esac
     cat >/dev/null
     printf '%s' '{"is_error":false,"structured_output":{"reason":"specific","like":true,"follow":false,"comment":""}}';;
esac
`
	if err := os.WriteFile(filepath.Join(dir, "claude"), []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
	got, err := handle([]byte(`{"provider":"claude","interests":"x","caption":"private-caption","description":""}`), home)
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Provider string          `json:"provider"`
		Decision json.RawMessage `json:"decision"`
	}
	if json.Unmarshal(got, &result) != nil || result.Provider != "claude" || !bytes.Contains(result.Decision, []byte(`"reason":"specific"`)) {
		t.Fatal(string(got))
	}
}

func TestClaudeRejectsAPIKey(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fake executable is a shell script")
	}
	home := t.TempDir()
	dir := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	script := "#!/bin/sh\nprintf '%s' '{\"loggedIn\":true,\"authMethod\":\"api_key\"}'\n"
	if err := os.WriteFile(filepath.Join(dir, "claude"), []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
	_, err := handle([]byte(`{"provider":"claude","probe":true,"interests":"","caption":"","description":""}`), home)
	if err == nil || !strings.Contains(err.Error(), "claude auth login") {
		t.Fatal("accepted API key authentication")
	}
}

func TestProviderErrorIsSanitized(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fake executable is a shell script")
	}
	home := t.TempDir()
	dir := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	script := `#!/bin/sh
if [ "$1" = login ]; then echo "Logged in using ChatGPT"; exit; fi
echo "private provider output" >&2
exit 1
`
	if err := os.WriteFile(filepath.Join(dir, "codex"), []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
	_, err := handle([]byte(`{"provider":"codex","interests":"","caption":"","description":""}`), home)
	if err == nil || strings.Contains(err.Error(), "private") || !strings.Contains(err.Error(), "codex could not respond") {
		t.Fatal("unexpected error", err)
	}
}
