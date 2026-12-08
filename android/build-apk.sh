#!/usr/bin/env bash
# APK derler: JS bundle + statik dosyalar -> assets, MainActivity -> dex, imzali APK.
# Gradle gerektirmez; yalnizca Android SDK cmdline-tools + JDK gerektirir.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_SDK:-/opt/homebrew/share/android-commandlinetools}"
JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk}"
BT="$SDK/build-tools/35.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"

for f in "$ANDROID_JAR" "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner"; do
  [ -e "$f" ] || { echo "Eksik araç: $f" >&2; exit 1; }
done

BUILD="$ROOT/android/build"
ASSETS="$BUILD/assets"
OUT="$ROOT/dist"
rm -rf "$BUILD"
mkdir -p "$ASSETS" "$BUILD/classes" "$BUILD/dex" "$OUT"

# 1) Telefon API katmanini tek bir classic scripte paketle
npx --yes esbuild "$ROOT/mobile/api-local.js" --bundle --format=iife \
  --outfile="$BUILD/api-local.js" --log-level=warning

# 2) Statik dosyalar: yollar file yerine gecici origin'e gore duzeltilir,
#    app.js'den ONCE api-local.js yuklenir ki fetch yakalama kurulmus olsun.
cp "$ROOT/public/style.css" "$ROOT/public/app.js" "$BUILD/api-local.js" "$ASSETS/"
sed -e 's|href="/style.css"|href="style.css"|' \
    -e 's|<script src="/app.js"></script>|<script src="api-local.js"></script><script src="app.js"></script>|' \
    "$ROOT/public/index.html" > "$ASSETS/index.html"

# Paketlenen API katmanini yerinde dogrula
node "$ROOT/mobile/smoke.mjs"

# 3) Manifest + varliklar -> temel APK
"$BT/aapt2" link --manifest "$ROOT/android/AndroidManifest.xml" \
  --version-code 1 --version-name 1.0 \
  -I "$ANDROID_JAR" -A "$ASSETS" -o "$BUILD/base.apk"

# 4) Java -> dex
javac --release 8 -classpath "$ANDROID_JAR" -d "$BUILD/classes" \
  "$ROOT/android/src/com/triplan/app/MainActivity.java"
"$BT/d8" --release --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

# 5) dex'i APK'ye ekle, hizala ve imzala
(cd "$BUILD/dex" && zip -q -j "$BUILD/base.apk" classes.dex)
"$BT/zipalign" -f 4 "$BUILD/base.apk" "$BUILD/aligned.apk"

KS="$ROOT/android/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias triplan -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass android -keypass android \
    -dname "CN=Tri Plan, OU=Personal"
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT/TriPlan.apk" "$BUILD/aligned.apk"
"$BT/apksigner" verify "$OUT/TriPlan.apk"

echo "Hazir: $OUT/TriPlan.apk"
