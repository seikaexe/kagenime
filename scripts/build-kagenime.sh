#!/usr/bin/env bash
# This script is intended for a Linux workstation with the toolchain in MOBILE_RELEASE.md
set -euo pipefail
set +x
root=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$root"
: "${ANDROID_HOME:?Set ANDROID_HOME}"
export NDK_HOME="${NDK_HOME:-$ANDROID_HOME/ndk/27.1.12297006}"
tools="$ANDROID_HOME/build-tools/36.0.0"
for tool in node npm cargo rustup java keytool jarsigner unzip sha256sum; do
  command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 2; }
done
[[ -d "$NDK_HOME" && -x "$tools/apksigner" && -x "$tools/aapt" ]] || { echo 'Check Android NDK and Build Tools' >&2; exit 2; }
out="${1:-$root/../Kagenime-1.0.0-$(date +%Y%m%d-%H%M%S)}"
mkdir -p "$(dirname "$out")"
mkdir "$out"
out=$(cd "$out" && pwd -P)
export KAGENIME_KEYSTORE="${KAGENIME_KEYSTORE:-$HOME/.config/kagenime/Kagenime-release.p12}"
case "$(realpath -m "$KAGENIME_KEYSTORE")" in "$root"/*) echo 'Keep signing materials outside this project' >&2; exit 2;; esac
# Do not expose a password to package installers or build scripts.
unset KAGENIME_PASS
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0
npm ci
npm ci --prefix backend --ignore-scripts --no-audit
node --experimental-strip-types --test tests/kagenime-text.mjs community/test.mjs
npm run build
npm run android:sync
outputs=src-tauri/gen/android/app/build/outputs
npm run tauri -- android build --ci --debug --apk
debug=$(find "$outputs/apk/universal/debug" -name '*.apk' -type f -print -quit)
"$tools/apksigner" verify --print-certs "$debug"
cp "$debug" "$out/Kagenime-1.0.0-debug.apk"
npm run tauri -- android build --ci --apk --aab
release=$(find "$outputs/apk/universal/release" -name '*-unsigned.apk' -type f -print -quit)
bundle=$(find "$outputs/bundle" -type f -name '*-release.aab' -print -quit)
[[ -s "$release" && -s "$bundle" ]] || { echo 'No universal release APK or AAB' >&2; exit 1; }
if [[ ! -e "$KAGENIME_KEYSTORE" ]]; then
  read -rp 'Create a new signing key for the first release only? [y/N] ' answer
  [[ "$answer" == y || "$answer" == Y ]] || exit 1
  (umask 077
   mkdir -p "$(dirname "$KAGENIME_KEYSTORE")"
   keytool -genkeypair -storetype PKCS12 -keystore "$KAGENIME_KEYSTORE" -alias kagenime -keyalg RSA -keysize 3072 -validity 13000 -dname 'CN=Kagenime Android')
fi
bash scripts/sign-kagenime.sh "$release" "$bundle" "$out"
(cd "$out" && sha256sum *.apk *.aab > SHA256SUMS && sha256sum -c SHA256SUMS)
printf 'Output directory: %s\n' "$out"
