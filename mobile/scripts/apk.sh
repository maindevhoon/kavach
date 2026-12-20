#!/bin/bash
# Local test APK. Keep the signing key outside the source tree.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the installed Android SDK}"
tools="$ANDROID_HOME/build-tools/37.0.0"
export NODE_ENV=production EXPO_NO_DOTENV=1
unset EXPO_PUBLIC_API_URL EXPO_PUBLIC_CLIENT_ID
npx expo prebuild -p android --no-install
(
  cd android
  "${GRADLE_BIN:-./gradlew}" --max-workers=4 --console plain \
    -Dorg.gradle.jvmargs="-Xmx3200m -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8" \
    -Pandroid.enableMinifyInReleaseBuilds=false \
    -PreactNativeArchitectures="${KAVACH_ABIS:-arm64-v8a,armeabi-v7a}" :app:assembleRelease
)
umask 077
keys="${KAVACH_KEY_DIR:-$HOME/.kavach-signing}"
mkdir -p "$keys" dist
if [[ ! -f "$keys/test.p12" ]]; then
  openssl rand -hex 32 > "$keys/pass"
  keytool -genkeypair -keystore "$keys/test.p12" -storetype PKCS12 \
    -storepass:file "$keys/pass" -alias kavach -keyalg RSA -keysize 3072 \
    -validity 3650 -dname "CN=Kavach Local Test"
fi
apk="dist/Kavach.apk"
"$tools/apksigner" sign --ks "$keys/test.p12" --ks-pass "file:$keys/pass" \
  --out "$apk" android/app/build/outputs/apk/release/app-release.apk
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/zipalign" -c -P 16 4 "$apk"
shasum -a 256 "$apk"
