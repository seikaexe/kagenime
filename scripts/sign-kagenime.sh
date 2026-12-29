#!/usr/bin/env bash
# Sign the universal APK and AAB locally. No GitHub credentials or secrets are used.
set -euo pipefail
set +x
umask 077
if [[ $# != 3 ]]; then
  printf 'Usage: %s unsigned.apk unsigned.aab output-directory\n' "$0" >&2
  exit 2
fi
: "${KAGENIME_KEYSTORE:?Set KAGENIME_KEYSTORE to the absolute path of the private PKCS12 file}"
[[ -r "$KAGENIME_KEYSTORE" && -s "$1" && -s "$2" ]] || { echo 'Missing key or build input' >&2; exit 2; }
case "$(realpath "$KAGENIME_KEYSTORE")" in
  "$(cd "$(dirname "$0")/.." && pwd -P)"/*) echo 'Move the keystore outside this repository' >&2; exit 2;;
esac
tools="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/36.0.0"
[[ -x "$tools/apksigner" && -x "$tools/aapt" ]] || exit 2
command -v jarsigner >/dev/null
pkg=$("$tools/aapt" dump badging "$1")
grep -Fq "package: name='com.kagenime.app' versionCode='1' versionName='1.0.0'" <<<"$pkg"
unzip -tq "$2"
unzip -Z1 "$2" | grep -x 'base/manifest/AndroidManifest.xml'
mkdir -p "$3"
apk="$3/Kagenime-1.0.0-release.apk"
aab="$3/Kagenime-1.0.0-release.aab"
[[ ! -e "$apk" && ! -e "$aab" ]] || { echo 'Choose a new output directory' >&2; exit 2; }
if [[ -z "${KAGENIME_PASS:-}" ]]; then
  read -rsp 'Keystore password: ' KAGENIME_PASS
  printf '\n'
fi
export KAGENIME_PASS
trap 'unset KAGENIME_PASS' EXIT
"$tools/apksigner" sign --ks "$KAGENIME_KEYSTORE" --ks-type PKCS12 --ks-key-alias kagenime \
  --ks-pass env:KAGENIME_PASS --key-pass env:KAGENIME_PASS --out "$apk" "$1"
jarsigner -keystore "$KAGENIME_KEYSTORE" -storetype PKCS12 -storepass:env KAGENIME_PASS \
  -signedjar "$aab" "$2" kagenime
unset KAGENIME_PASS
"$tools/apksigner" verify --verbose --print-certs "$apk"
jarsigner -verify "$aab"
sha256sum "$apk" "$aab"
