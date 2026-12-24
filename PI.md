# USB camera on Raspberry Pi

The Pi handles capture and machine learning. No browser, monitor, laptop or GPU is needed during play. Hardware speed and real dart accuracy are unverified. The automated checks use synthetic pixels.

## What you need

- Raspberry Pi 4 Model B, 1 GB or more, a suitable 5 V / 3 A USB-C supply and a spare 16 GB or larger microSD. If you already own a 3B+, try the low-load profile below before buying another board.
- A Linux UVC webcam that supports 1280 × 720. A Windows-compatible label alone does not establish this. Try a camera you already own first. The ring uses its own adapter. Never connect the 12 V lighting circuit to the Pi.
- A computer with a microSD reader for first setup and a phone on the same trusted Wi-Fi.

## Install once

1. Use [Raspberry Pi Imager](https://www.raspberrypi.com/software/) on a **spare** card. Writing the card erases it. Choose Raspberry Pi OS Lite (64-bit). Set the hostname to `dartcam`, choose a username and password or SSH key, configure Wi-Fi and country, and enable SSH. [Official instructions](https://www.raspberrypi.com/documentation/computers/imager.html)
2. Insert the card with the Pi off. Connect the webcam by USB-A and then power the Pi. On the computer open a terminal and type `ssh YOUR_USERNAME@dartcam.local` using the username from Imager. If needed use the IP from your router.
3. In that SSH terminal run the following. It installs Debian packages, runs a self-test and installs a systemd service as your normal user. The first run requires internet. Automatic startup means the camera can capture frames even when the phone is disconnected.

```bash
sudo apt-get update
sudo apt-get install -y git
git clone https://github.com/bkang7182/dartcam-ml.git
cd dartcam-ml
bash install-pi.sh --boot
```

4. Scan the private QR or open the printed address on the phone. Bookmark the full link. Close SSH after setup. From the project folder use `node pi.js --link` to print it again if your IP changes. If multiple addresses appear, use the Wi-Fi network shared with your phone.
5. To skip automatic startup, omit `--boot`, run `node pi.js --check` then `node pi.js`. Leave the terminal running. Ctrl+C stops it. Run one server at a time.

## Play

- Under **Game and detector** choose practice, 301 or 501 and select **New game**. Empty the board and press **Calibrate**. Tap the outer edge midway across doubles **20, 6, 3, 11**. Rotate the phone or zoom the page for accuracy. Check the green overlay. Tap **Board empty • start**. This captures the latest frame as the empty reference.
- Recheck the saved positions after reboot and capture a new empty reference. Redo calibration after camera or board movement. Camera failure disarms scoring and starts retries every five seconds.
- Wait for each score. For uncertain calls tap the actual point to teach the model, accept the estimate, or ignore a false alarm. **Fix last tip** corrects a recent automatic call. **Mark missed tip** adds an uncounted dart. Manual points with no nearby detection score without training. Use **Miss** for bounce-outs. Pull darts together. If the turn sticks, press **Board empty • start** on a clear board. This commits an open visit.
- Turn on **Review every dart** for 20–30 varied examples. Then check automatic scores on a fresh set. Watch for shadow errors, hidden points, camera movement and missed throws. Desktop-only features include file scanning, the demo and CSV export.

## Camera troubleshooting

Stop the service before direct camera checks. The check reads eight frames without saving images.

```bash
sudo systemctl stop dartcam
v4l2-ctl --list-devices
v4l2-ctl -d /dev/video0 --list-formats-ext
node pi.js --check
```

Use the camera capture node, not a metadata device. If the camera advertises MJPG at 720p, try `DART_FORMAT=mjpeg node pi.js --check`. To persist settings for the service use `nano ~/.dartcam/camera.env`. Add supported values, one per line, then save and run `sudo systemctl restart dartcam`.

```text
DART_DEVICE=/dev/video0
DART_FORMAT=mjpeg
DART_SIZE=1280x720
DART_FPS=6
```

- Defaults are /dev/video0, auto format, 1280x720 and 6 analyzed frames/s. Supported format settings are auto, mjpeg and yuyv422. Sizes are 640x480, 800x600, 960x540, 1280x720 and 1920x1080. Only select modes listed for your hardware. The analysis rate (3–12) is applied after capture.
- For slower hardware try 640x480 and 4 fps. Frame the board tightly and recheck thin points. Use the largest stable mode. For false alarms raise Change threshold by 5. For missing shafts reduce it by 5. Fix glare, vibration and focus first.
- If access fails check the video group and permissions. The service uses the video group. Your normal user needs video access for a foreground check. [FFmpeg V4L2 inputs](https://ffmpeg.org/ffmpeg-devices.html#video4linux2_002c-v4l2)
- Logs are available via `journalctl -u dartcam -n 40 --no-pager`. For status use `systemctl status dartcam`. Stop automatic capture with `sudo systemctl disable --now dartcam`. Use `sudo poweroff` before removing power.

## Privacy and maintenance

The link grants score control and camera snapshot access. Local HTTP is unencrypted. Use only on trusted private Wi-Fi. Avoid guest networks with client isolation and never expose port 8765 to the internet. The Pi holds current frames in RAM. The phone fetches a still for setup, review or a manual request and polls score messages during play.

Calibration, threshold and the most recent 400 endpoint rows stay in `~/.dartcam/settings.json`. Games are in memory. The private key is in `~/.dartcam/key`. To rotate it, stop the service, move the key to a private backup, restart and run `node pi.js --link`. To start training over move the settings file while stopped. Never commit either file. Desktop and Pi label stores are independent.

To update after a game run `git pull --ff-only` and then `bash install-pi.sh --boot`. Keep the repository in place. The installer writes /etc/systemd/system/dartcam.service. Run `node pi-test.js` for synthetic checks and `node test.js` for shared game and geometry tests.
