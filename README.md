# DartCam ML

A Raspberry Pi watches a steel-tip dartboard and sends scores to a phone over local Wi-Fi. Choose the removable three-camera light ring or use a single webcam. A standalone practice app also works without any hardware.

**Prototype.** The starter model learned from simulated silhouettes. Real-world scoring accuracy, physical fit and Pi throughput are unmeasured. The project includes no private recordings or YouTube footage.

[Get the ZIP](https://github.com/bkang7182/dartcam-ml/archive/refs/heads/main.zip) · [Three-camera build manual](DartCam-Ring.pdf) · [Pi setup](PI.md#three-camera-ring)

## Light ring and three USB cameras

The [10-page illustrated guide](DartCam-Ring.pdf) has a linked parts list on page 2 and full-size hole guides on page 10. Three matching rails at 2, 6 and 10 o’clock carry the cameras. Three wing nuts release the assembly with the lights and cameras still attached. It uses two full vinyl lengths and an uncut 78-inch LED strip. The only power tool is a drill. Use a hand saw or precut wood. This design takes inspiration from [Target OMNI](https://www.targetdarts.com/us/omni-auto-scoring-system-us) and runs independently.

1. **Check before buying.** The [HBVCAM OV9732 100° three-camera kit](https://www.hbvcam.com/products/hbvcam-ov9732-100-degrees-3pcs-1mp-camera-module-for-autodarts-scoring-system.html) was listed at $28 with a hub. Confirm three simultaneous Linux UVC streams and clear focus at 9–19 inches. The kit is unverified. Estimated priced items total $52.66 including cameras, vinyl, LEDs, wood, wood screws and two packs of ties. Add quick-release bolts, wing nuts, washers, camera mounts, protection, Pi, supply, storage, taxes and shipping as needed.
2. **Test first.** Follow [the Pi instructions](PI.md#three-camera-ring). Run `bash install-pi.sh --boot` and then `bash setup-ring.sh`. Confirm three distinct images before drilling. Scan the private QR and calibrate each view. Start on an empty board.
3. **Play.** The Pi checks for agreement between two views before automatically scoring. Review uncertain throws on the phone. Use the practice drills or play 301 or 501. Export the current game as CSV before resetting.

## Try it without hardware

Run `node pi.js --practice` for a manual session over trusted Wi-Fi. To create a standalone file, run `node tools/build-practice.js` and open `DartCam-Practice.html`. On Windows, `Start-DartCam.cmd` launches the desktop camera console with a simulated board.

## Project guide

- [Pi installation, private pairing and camera troubleshooting](PI.md)
- [Desktop demo, single-camera build and parts](docs/desktop.md)
- [Training tools and validation results](docs/model.md)

Use Node.js 22 or later and FFmpeg for the full test suite. Run from the repository root.

```sh
node tests/test.js
node tests/pi-test.js
node --test tests/ring-test.js
```
