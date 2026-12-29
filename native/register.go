package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
)

func manifestPath(home string) (string, error) {
	switch runtime.GOOS {
	case "darwin":
		return filepath.Join(home, "Library", "Application Support", "Google", "Chrome", "NativeMessagingHosts", host+".json"), nil
	case "linux":
		return filepath.Join(home, ".config", "google-chrome", "NativeMessagingHosts", host+".json"), nil
	case "windows":
		return filepath.Join(home, "AppData", "Local", "ScrollOtter", host+".json"), nil
	default:
		return "", errors.New("unsupported platform")
	}
}

func registration(action string) error {
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	path, err := manifestPath(home)
	if err != nil {
		return err
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	exe, err = filepath.Abs(exe)
	if err != nil {
		return err
	}
	manifest, err := json.MarshalIndent(struct {
		Name        string   `json:"name"`
		Description string   `json:"description"`
		Path        string   `json:"path"`
		Type        string   `json:"type"`
		Allowed     []string `json:"allowed_origins"`
	}{host, "ScrollOtter desktop AI", exe, "stdio", []string{origin}}, "", "  ")
	if err != nil {
		return err
	}
	manifest = append(manifest, '\n')
	if action == "install" {
		if err = os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			return err
		}
		f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			if !os.IsExist(err) || !matchesManifest(path, manifest) {
				return errors.New("manifest already exists")
			}
			return registerPlatform(path, true)
		}
		_, writeErr := f.Write(manifest)
		closeErr := f.Close()
		if writeErr != nil || closeErr != nil {
			_ = os.Remove(path)
			return errors.New("manifest write failed")
		}
		if err = registerPlatform(path, true); err != nil {
			_ = os.Remove(path)
			return err
		}
		return nil
	}
	if !matchesManifest(path, manifest) {
		return errors.New("manifest not owned by this executable")
	}
	if err = registerPlatform(path, false); err != nil {
		return err
	}
	return os.Remove(path)
}

func matchesManifest(path string, manifest []byte) bool {
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() {
		return false
	}
	current, err := os.ReadFile(path)
	return err == nil && bytes.Equal(current, manifest)
}
