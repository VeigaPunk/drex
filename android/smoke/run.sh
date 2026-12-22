#!/usr/bin/env bash
# Installs a release APK on the connected emulator and walks the paths that shrinking or
# packaging can break: start, sample data, and a shared image read by the on-device OCR.
# Usage: run.sh <apk> <output directory>
set -euo pipefail
apk=$1
out=$2
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"

screen() { adb exec-out uiautomator dump /dev/tty 2>/dev/null || true; }

fail() {
  echo "FAILED: $1" >&2
  adb exec-out screencap -p > "$out/failure.png"
  screen | grep -o 'text="[^"]\+"' >&2 || true
  adb logcat -d -b crash >&2
  exit 1
}

wait_for() {
  for _ in $(seq 20); do
    screen | grep -qF "text=\"$1" && { echo "seen: $1"; return; }
    sleep 1
  done
  fail "no \"$1\" on screen"
}

tap() {
  wait_for "$1"
  local x1 y1 x2 y2
  read -r x1 y1 x2 y2 < <(screen | grep -oP "text=\"\Q$1\E[^>]*?bounds=\"\K[^\"]+" | head -1 | tr -cs '0-9' ' ' | xargs)
  adb shell input tap $(((x1 + x2) / 2)) $(((y1 + y2) / 2))
}

shot() { adb exec-out screencap -p > "$out/$1.png"; }

adb install -r "$apk"
adb logcat -c
adb shell am start -W -n dev.drex.app/.MainActivity
wait_for "Explore sample data"
shot onboarding
tap "Explore sample data"
wait_for "History"
shot history

adb push "$here/receipt.png" /sdcard/Pictures/receipt.png
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/receipt.png > /dev/null
id=
for _ in $(seq 20); do
  id=$(adb shell content query --uri content://media/external/images/media --projection _id:_display_name | tr -d '\r' | sed -n 's/.*_id=\([0-9]*\), _display_name=receipt.png.*/\1/p' | tail -1)
  [ -n "$id" ] && break
  sleep 1
done
[ -n "$id" ] || fail "the receipt image is not in the media store"
uri="content://media/external/images/media/$id"
# An app that shares gets EXTRA_STREAM copied into the clip, which carries the read grant; am does not
# do that, so the grant travels on the data URI instead.
adb shell am start -W -n dev.drex.app/.share.ShareActivity -a android.intent.action.SEND -d "$uri" -t image/png \
  --eu android.intent.extra.STREAM "$uri" --grant-read-uri-permission
wait_for "Into which account?"
shot share
tap "Nubank pessoal"
tap "Read receipt"
wait_for "Check before saving"
wait_for "The id was read from an image"
shot ocr

[ -z "$(adb logcat -d -b crash)" ] || fail "the app crashed"
echo "Smoke test passed"
