#!/usr/bin/env bash
# Run against one disposable Android emulator or a chosen device using ANDROID_SERIAL.
set -euo pipefail
if [[ $# != 2 ]]; then
  echo 'Provide the debug APK followed by the locally signed release APK' >&2
  exit 2
fi
adb get-state
for mode in debug release; do
  pkg=com.kagenime.app
  if [[ "$mode" == debug ]]; then
    pkg="$pkg.debug"
    apk=$1
  else
    apk=$2
  fi
  "${ANDROID_HOME:?}/build-tools/36.0.0/apksigner" verify "$apk"
  adb install -r "$apk"
  adb shell dumpsys package "$pkg" | grep -F 'versionName=1.0.0'
  adb shell am start -W -n "$pkg/com.kagenime.app.MainActivity" | grep -F 'Status: ok'
  sleep 15
  adb shell pidof "$pkg"
  adb shell am force-stop "$pkg"
done
