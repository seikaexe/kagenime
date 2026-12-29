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
  if [[ "${GITHUB_ACTIONS:-}" == true && "${KAGE_TEST_WELCOME:-}" == 1 && "$mode" == release ]]; then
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
    # Only exercise the public sign-in button on this fresh, account-free AVD.
    # Never interact with Google screens or copy any account UI to an artifact.
    if timeout 15 adb shell uiautomator dump /sdcard/intro.xml >/dev/null; then
      adb exec-out cat /sdcard/intro.xml > "$RUNNER_TEMP/intro.xml"
      point=$(python3 - "$RUNNER_TEMP/intro.xml" <<'PY'
import re,sys,xml.etree.ElementTree as ET
for node in ET.parse(sys.argv[1]).iter("node"):
    label=node.get("text") or node.get("content-desc","")
    if label.strip() in ("Continue with Google","Lanjutkan dengan Google") and node.get("package")=="com.kagenime.app":
        x1,y1,x2,y2=map(int,re.findall(r"\d+",node.get("bounds")))
        print((x1+x2)//2,(y1+y2)//2)
        break
PY
)
      if [[ -n "$point" ]]; then
        read -r x y <<< "$point"
        adb shell input tap "$x" "$y"
        sleep 5
        echo 'Activity after tapping Google on the disposable emulator'
        adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | head -2 || true
        adb shell pidof "$pkg"
      else
        echo 'Sign-in button unavailable via UI Automator, review the onboarding screenshots'
      fi
    fi
  fi
  adb shell am force-stop "$pkg"
done
