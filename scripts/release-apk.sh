#!/usr/bin/env bash
# Build a signed release APK: dist/tender-<version>.apk
# The keystore lives outside the repo. Point KEYSTORE_PROPS at a file holding:
#   storeFile=/path/to/tender-release.jks
#   keyAlias=tender
#   password=...
set -euo pipefail
cd "$(dirname "$0")/.."

KEYSTORE_PROPS="${KEYSTORE_PROPS:-$HOME/.tender-keys/keystore.properties}"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"

prop() { grep "^$1=" "$KEYSTORE_PROPS" | cut -d= -f2-; }
VERSION="$(node -p "require('./app.json').expo.version")"

if [ "${SKIP_BUILD:-0}" != 1 ]; then
  CI=1 npx expo prebuild --clean -p android --no-install
  # arm64 only: every current Android phone and Seeker; keeps the APK small
  (cd android && ./gradlew assembleRelease -q -PreactNativeArchitectures=arm64-v8a)
fi

mkdir -p dist
IN=android/app/build/outputs/apk/release/app-release.apk
OUT="dist/tender-$VERSION.apk"
"$BT/zipalign" -f -p 4 "$IN" dist/aligned.apk
"$BT/apksigner" sign --ks "$(prop storeFile)" --ks-key-alias "$(prop keyAlias)" \
  --ks-pass "pass:$(prop password)" --key-pass "pass:$(prop password)" --out "$OUT" dist/aligned.apk
rm -f dist/aligned.apk dist/*.idsig
"$BT/apksigner" verify --print-certs "$OUT" | grep -E "Signer #1 certificate (DN|SHA-256)"
shasum -a 256 "$OUT"
