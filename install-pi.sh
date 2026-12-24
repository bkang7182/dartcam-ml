#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $(id -u) == 0 ]]; then echo "Run as your normal user."; exit 1; fi
sudo apt-get update
sudo apt-get install -y --no-install-recommends nodejs ffmpeg v4l-utils qrencode
node -e "if (Number(process.versions.node.split('.')[0]) < 18) throw Error('Use a current Raspberry Pi OS with Node 18 or newer')"
node tests/pi-test.js
node --test tests/ring-test.js
v4l2-ctl --list-devices || echo "Connect the webcam."
if [[ "${1:-}" != "--boot" ]]; then
  echo 'Run node pi.js --check to check the camera, then node pi.js to start.'
  exit 0
fi
if [[ ! "$PWD" =~ ^/[a-zA-Z0-9_./-]+$ ]]; then
  echo "Use a simple path like ~/dartcam-ml for the boot service."; exit 1
fi
mkdir -p "$HOME/.dartcam"
chmod 700 "$HOME/.dartcam"
sudo tee /etc/systemd/system/dartcam.service >/dev/null <<UNIT
[Unit]
Description=DartCam USB camera station
After=network.target
[Service]
Type=simple
User=$(id -un)
SupplementaryGroups=video
WorkingDirectory=$PWD
Environment=HOME=$HOME
EnvironmentFile=-$HOME/.dartcam/camera.env
ExecStart=/usr/bin/node $PWD/pi.js --service
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
UMask=0077
[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable dartcam.service
sudo systemctl restart dartcam.service
sleep 2
sudo systemctl is-active dartcam.service
node pi.js --link
