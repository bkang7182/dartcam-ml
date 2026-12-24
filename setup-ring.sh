#!/usr/bin/env bash
# Select three UVC capture paths, test them concurrently, then change the service.
set -euo pipefail
cd "$(dirname "$0")"
if [[ $(id -u) == 0 ]]; then echo 'Run as the same normal user as install-pi.sh.'; exit 1; fi
if [[ $# == 0 ]]; then
  shopt -s nullglob
  declare -A used=()
  for dev in /dev/v4l/by-path/*usb*video-index0; do
    target=$(readlink -f "$dev")
    if [[ -c "$target" && -z "${used[$target]:-}" ]]; then
      used[$target]=yes
      set -- "$@" "$dev"
    fi
  done
fi
if [[ $# != 3 ]]; then
  echo 'Need three USB cameras. Choose one capture node per camera from the list.'
  v4l2-ctl --list-devices || true
  echo 'Example only: bash setup-ring.sh /dev/video0 /dev/video2 /dev/video4'
  exit 1
fi
for path in "$@"; do
  if [[ ! "$path" =~ ^/dev/[-a-zA-Z0-9_/.:+]+$ || ! -c "$path" ]]; then
    echo "Invalid video path: $path"; exit 1
  fi
done
if [[ $(readlink -f "$@" | sort -u | wc -l) != 3 ]]; then echo 'Duplicate device.'; exit 1; fi
export DART_DEVICES="$1,$2,$3"
export DART_FORMAT="${DART_FORMAT:-mjpeg}" DART_SIZE="${DART_SIZE:-1280x720}" DART_FPS="${DART_FPS:-5}"
printf 'A  %s\nB  %s\nC  %s\n' "$@"
if ! systemctl is-active --quiet dartcam; then echo 'Run bash install-pi.sh --boot first.'; exit 1; fi
umask 077
file="$HOME/.dartcam/camera.env"
tmp=$(mktemp "$file.XXXXXX")
sudo systemctl stop dartcam
trap 'rm -f "$tmp"; sudo systemctl start dartcam' EXIT
node pi.js --check
if [[ -f "$file" ]]; then
  cp "$file" "$file.backup"
  sed -E '/^[[:space:]]*DART_(DEVICES|FORMAT|SIZE|FPS)=/d' "$file" > "$tmp"
fi
printf '\nDART_DEVICES=%s\nDART_FORMAT=%s\nDART_SIZE=%s\nDART_FPS=%s\n' \
 "$DART_DEVICES" "$DART_FORMAT" "$DART_SIZE" "$DART_FPS" >> "$tmp"
mv "$tmp" "$file"
sudo systemctl start dartcam
trap - EXIT
node pi.js --link
echo 'Cover each lens in turn and refresh A, B and C. Check that all three differ.'
