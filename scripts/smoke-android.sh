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
  if [[ "${KAGE_TEST_WELCOME:-}" == 1 && "$mode" == release ]]; then
    [[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
    dir="${GITHUB_WORKSPACE:?}/onboarding"
    mkdir -p "$dir"
    size=$(adb shell wm size | tr -d '\r' | sed -n 's/.*: //p' | tail -1)
    w=${size%x*}
    h=${size#*x}
    adb exec-out screencap -p > "$dir/welcome.png"
    for page in information login; do
      adb shell input swipe $((w/2)) $((h*78/100)) $((w/2)) $((h*18/100)) 380
      sleep 3
      adb exec-out screencap -p > "$dir/$page.png"
    done
    adb shell pidof "$pkg"
  fi
  adb shell am force-stop "$pkg"
done
