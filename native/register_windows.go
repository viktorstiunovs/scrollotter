package main

import (
	"errors"
	"syscall"
	"unsafe"
)

const registryKey = `Software\Google\Chrome\NativeMessagingHosts\` + host

var advapi = syscall.NewLazyDLL("advapi32.dll")
var createKey = advapi.NewProc("RegCreateKeyExW")
var setValue = advapi.NewProc("RegSetValueExW")
var deleteValue = advapi.NewProc("RegDeleteValueW")

func registryDefault(key syscall.Handle) (string, bool, error) {
	var kind, size uint32
	err := syscall.RegQueryValueEx(key, nil, nil, &kind, nil, &size)
	if err == syscall.ERROR_FILE_NOT_FOUND {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	if kind != 1 || size < 2 || size > 65536 || size%2 != 0 {
		return "", true, errors.New("invalid registry value")
	}
	buf := make([]uint16, size/2)
	if err = syscall.RegQueryValueEx(key, nil, nil, &kind, (*byte)(unsafe.Pointer(&buf[0])), &size); err != nil {
		return "", true, err
	}
	if kind != 1 || size < 2 || size%2 != 0 || buf[size/2-1] != 0 {
		return "", true, errors.New("invalid registry value")
	}
	for _, c := range buf[:size/2-1] {
		if c == 0 {
			return "", true, errors.New("invalid registry value")
		}
	}
	return syscall.UTF16ToString(buf[:size/2]), true, nil
}

func registerPlatform(path string, install bool) error {
	subkey, err := syscall.UTF16PtrFromString(registryKey)
	if err != nil {
		return err
	}
	var key syscall.Handle
	err = syscall.RegOpenKeyEx(syscall.HKEY_CURRENT_USER, subkey, 0, syscall.KEY_QUERY_VALUE|syscall.KEY_SET_VALUE, &key)
	if err == syscall.ERROR_FILE_NOT_FOUND && install {
		result, _, _ := createKey.Call(uintptr(syscall.HKEY_CURRENT_USER), uintptr(unsafe.Pointer(subkey)), 0, 0, 0, syscall.KEY_QUERY_VALUE|syscall.KEY_SET_VALUE, 0, uintptr(unsafe.Pointer(&key)), 0)
		if result != 0 {
			return syscall.Errno(result)
		}
	} else if err != nil {
		return err
	}
	defer syscall.RegCloseKey(key)
	current, exists, err := registryDefault(key)
	if err != nil {
		return err
	}
	if exists && current != path {
		return errors.New("registration not owned")
	}
	if install {
		if exists {
			return nil
		}
		value, err := syscall.UTF16FromString(path)
		if err != nil {
			return err
		}
		result, _, _ := setValue.Call(uintptr(key), 0, 0, 1, uintptr(unsafe.Pointer(&value[0])), uintptr(len(value)*2))
		if result != 0 {
			return syscall.Errno(result)
		}
		return nil
	}
	if !exists {
		return errors.New("registration missing")
	}
	result, _, _ := deleteValue.Call(uintptr(key), 0)
	if result != 0 {
		return syscall.Errno(result)
	}
	return nil
}
