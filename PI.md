# USB camera on Raspberry Pi

The Pi handles capture and machine learning. No browser, monitor, laptop or GPU is needed during play. Hardware speed and real dart accuracy are unverified. The automated checks use synthetic pixels.

## Three-camera ring

Use the [10-page ring manual](DartCam-Ring.pdf) for the integrated version. The original single-camera setup remains the default. The new design uses a Pi 4, an uncut LED kit on its own supply and three USB cameras with one view per device. For a camera-free session see [manual practice](#phone-practice-and-export).

### Check the cameras on the table

The [HBVCAM 100° OV9732 kit](https://www.hbvcam.com/products/hbvcam-ov9732-100-degrees-3pcs-1mp-camera-module-for-autodarts-scoring-system.html) is a candidate. Confirm three simultaneous Linux UVC capture devices, MJPEG, usable close focus, cable length and current demand before ordering. A camera switcher or single mosaic stream will not work. Test USB stability before committing to a particular mount. Use a suitable self-powered hub if peripheral current exceeds the Pi budget.

1. Complete **Install once** below through `bash install-pi.sh --boot`. Connect all three cameras. Run the following from the same project folder as your normal user after the first install.

```bash
bash setup-ring.sh
```

2. The helper selects three distinct USB capture nodes by port, stops the service briefly and opens all three with FFmpeg. A passing probe reads 12 grayscale frames per camera. On probe failure it starts the old service and leaves the settings unchanged. A successful run writes `~/.dartcam/camera.env` and saves any previous file as `camera.env.backup`. Run after finishing a game because restarting clears scores.
3. Scan the printed private link on the same trusted Wi-Fi. Cover one camera at a time. Switch A, B and C and refresh each still. Verify three different pictures. Label the cables and leave the USB ports unchanged. Check stability for ten minutes with the light on before mounting.
4. If auto-selection fails, inspect `v4l2-ctl --list-devices`, `ls -l /dev/v4l/by-path/*index0` and the formats on each camera. Supply three capture paths in the desired order. For example, only if your nodes match, use `bash setup-ring.sh /dev/video0 /dev/video2 /dev/video4`. By-path names stay tied to the ports. Avoid metadata nodes.
5. Default ring settings request 1280×720 MJPEG at five analyzed frames/s per view. For a lighter load try `DART_SIZE=640x480 DART_FPS=4 bash setup-ring.sh` if supported. Try `DART_FORMAT=auto` if the cameras lack MJPEG. Lowering analysis FPS alone does not reduce USB capture bandwidth. Inspect the actual picture and avoid clipped doubles.
6. For foreground use after installing dependencies, stop the service and run `DART_DEVICES=/dev/video0,/dev/video2,/dev/video4 node pi.js --check` followed by the same command without `--check`. Substitute your own paths. To restore single-camera service remove the DART_DEVICES line from the service environment file, check the remaining settings and run `sudo systemctl restart dartcam`.

### Calibrate and play

- Fit the ring. Select A, **Calibrate**, then tap the **outside edge at the middle of double 20, 6, 3 and 11**. Do the same on B and C. Rotated images are fine. Mirrored views will fail. Check the green rings and wires over the whole board. Only start with the board empty. Repeat if cameras shift, USB order changes or the ring is refitted.
- Each view has its own perspective transform, change threshold, endpoint model and training rows in `~/.dartcam/ring.json`. Four points correct perspective only. Curved wire mismatches require a lower-distortion lens or a different angle. Check focus on both the nearest and farthest double.
- Detection groups estimates over 600 ms. Two confident predictions must name the same bed, lie within 6 mm of each other and each be at least 2 mm from a wire to post automatically. This is voting on board-plane points. It does not triangulate the dart in 3D. Disagreements without a qualifying pair go to review. A completely missed dart needs manual entry.
- Turn on **Review every dart** initially. Tap the true entry on the clearest view to teach that camera. Accept keeps the proposed bed. Ignore labels candidate detections as false alarms. Pull darts together and wait for two cameras to see the board clear. If the turn sticks, use **Next visit** with the board empty. A lost camera disarms the ring. Verify alignment before restarting.
- A bench test and ideal pinhole simulation cannot measure field accuracy. Record correct automatic calls, incorrect automatic calls, reviews, missed darts, false alarms and retrieval errors on separate real throws. Compare the proposed score with the actual bed before correcting it.

## Phone practice and export

Use **New game** to start a selected mode. The local app supports free practice, 301 and 501 for one or two players. The solo drills use the same score inputs as a regular game.

| Drill | Goal |
| --- | --- |
| Around the clock | Hit 1 through 20 in order, any multiplier, then either bull. |
| Doubles ladder | Throw three at each double from D1 through D20. Count hits over 60 darts. |
| Treble 20 sprint | Score as many T20s as possible in 30 throws. |
| Finish 40, 61, 81, 121 or 170 | Double out in one visit. A bust or unsuccessful visit resets the attempt on advance. |

Open **Enter a score** to tap a bed or use the selectors. Use **Export CSV** before a new game or shutdown. The download contains corrected throws, raw dart points, visit-level win and bust flags. It excludes images and calibration. A bust cancels all points for that visit in countdown play.

To try the phone workflow without any camera, run `node pi.js --practice` on a computer with Node.js 18+ and open the displayed private Wi-Fi URL. Stop the regular service first if it already uses port 8765. To make an offline copy run `node tools/build-practice.js` from the project root. Open the resulting `DartCam-Practice.html` in a browser. Run `node --test tests/ring-test.js` to test the build.

## What you need

- Raspberry Pi 4 Model B, 1 GB or more, a suitable 5 V / 3 A USB-C supply and a spare 16 GB or larger microSD. If you already own a 3B+, try the low-load profile below before buying another board.
- A Linux UVC webcam that supports 1280 × 720. A Windows-compatible label alone does not establish this. Try a camera you already own first. The ring uses its own adapter. Never connect the 12 V lighting circuit to the Pi.
- A computer with a microSD reader for first setup and a phone on the same trusted Wi-Fi.

## Install once

A private checkout requires a GitHub account with access. Alternatively download the ZIP while signed in, copy the extracted project to the Pi, and run the installer in that folder. ZIP installs need a fresh download for updates.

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

Stop the service before direct camera checks. The check reads twelve frames per device without saving images.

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

To update after a game run `git pull --ff-only` and then `bash install-pi.sh --boot`. Keep the repository in place. The installer writes /etc/systemd/system/dartcam.service. Run `node tests/pi-test.js` for synthetic checks and `node tests/test.js` for shared game and geometry tests.
