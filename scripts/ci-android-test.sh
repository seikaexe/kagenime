#!/usr/bin/env bash
# Disposable runner only. No release key, test key or password is published.
set -euo pipefail
set +x
: "${RUNNER_TEMP:?Run this on GitHub Actions}"
tools="$ANDROID_HOME/build-tools/36.0.0"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
work=$(mktemp -d "$RUNNER_TEMP/kagenime.XXXXXX")
cleanup() {
    if [[ $? != 0 && -f "$work/emulator.log" ]]; then
        tail -35 "$work/emulator.log"
        adb logcat -b crash -d -t 75 || true
    fi
    adb emu kill >/dev/null 2>&1 || true
    rm -f "$work/test.p12" "$work/test.pass"
    unset TEST_PASS
}
trap cleanup EXIT
cd "$work"
curl -fsSL --retry 3 https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar -o bundletool.jar
echo "a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29  bundletool.jar" | sha256sum -c -
aab="$GITHUB_WORKSPACE/inputs/Kagenime-unsigned.aab"
java -jar bundletool.jar validate --bundle="$aab"
export TEST_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -storetype PKCS12 -keystore test.p12 -storepass:env TEST_PASS -alias smoke -keyalg RSA -keysize 2048 -validity 2 -dname "CN=Temporary emulator test"
"$tools/apksigner" sign --ks test.p12 --ks-key-alias smoke --ks-pass env:TEST_PASS --key-pass env:TEST_PASS --out release.apk "$GITHUB_WORKSPACE/inputs/Kagenime-unsigned.apk"
jarsigner -keystore test.p12 -storepass:env TEST_PASS -signedjar release.aab "$aab" smoke
jarsigner -verify release.aab
(umask 077; printf '%s' "$TEST_PASS" > test.pass)
unset TEST_PASS
sdkmanager "emulator" "system-images;android-35;google_apis;x86_64" "platform-tools" "build-tools;36.0.0" >/dev/null
# Keep recent command-line tools and the emulator on the same writable AVD directory.
export ANDROID_USER_HOME="$work/.android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
device="$ANDROID_AVD_HOME/kagenime.avd"
avdmanager create avd --name kagenime --package "system-images;android-35;google_apis;x86_64" --path "$device" --device pixel --force <<< no
test -s "$device/config.ini"
# Some CLI revisions store the index under a different SDK preferences path.
printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-35\n' "$device" > "$ANDROID_AVD_HOME/kagenime.ini"
emulator -list-avds | grep -x kagenime
if [[ -e /dev/kvm && ! -w /dev/kvm ]]; then
  sudo setfacl -m "u:$(id -un):rw" /dev/kvm
fi
adb start-server
emulator -avd kagenime -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect >emulator.log 2>&1 &
pid=$!
for i in $(seq 1 150); do
  if ! kill -0 "$pid" 2>/dev/null; then tail -50 emulator.log; exit 1; fi
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then break; fi
  sleep 3
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] || { tail -40 emulator.log; exit 1; }
adb shell input keyevent 82
adb shell getprop ro.build.version.release
adb shell getprop ro.product.cpu.abi
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
bash "$GITHUB_WORKSPACE/scripts/smoke-android.sh" "$GITHUB_WORKSPACE/inputs/Kagenime-debug.apk" "$work/release.apk"
# Test the AAB by generating device-specific splits using the disposable emulator key.
adb uninstall com.kagenime.app
java -jar bundletool.jar build-apks --bundle=release.aab --output=generated.apks --connected-device --ks=test.p12 --ks-key-alias=smoke --ks-pass=file:test.pass --key-pass=file:test.pass
java -jar bundletool.jar install-apks --apks=generated.apks
adb shell am start -W -n com.kagenime.app/com.kagenime.app.MainActivity | grep -F 'Status: ok'
sleep 15
adb shell pidof com.kagenime.app
adb shell dumpsys package com.kagenime.app | grep -F 'versionName=1.0.0'
echo 'APK debug, APK release and AAB splits installed and launched on API 35'
