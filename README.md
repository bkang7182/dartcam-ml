# DartCam ML

A single USB webcam watches a steel-tip dartboard. A Raspberry Pi or laptop finds new darts and calculates scores. A phone on the same Wi-Fi displays the current visit, remaining points and recent turns. You can enable score controls on the phone.

**Prototype.** The bundled model is trained on simulated dart silhouettes. Real board accuracy is unmeasured. No YouTube footage, API keys or private recordings are bundled.

[Download the complete ZIP](https://github.com/bkang7182/dartcam-ml/archive/refs/heads/main.zip) · [Illustrated build guide](DartCam-Build-Guide.pdf) · [Full-size drilling template](DartCam-Corner-Template.pdf)

## Raspberry Pi • headless USB webcam

[Pi installation and troubleshooting](PI.md) · [Illustrated manual](DartCam-Build-Guide.pdf) · [Corner templates](DartCam-Corner-Template.pdf)

On Raspberry Pi OS Lite, connect a Linux UVC webcam and run `bash install-pi.sh --boot` in the cloned repo to install packages and enable the camera service. Scan the private QR code in your terminal. Your phone handles setup and scoring corrections. The Pi runs detection even without a browser. Confirm an empty board before each session. The link gives access to camera stills. Use trusted private Wi-Fi.

Start at 720p and 6 analyzed frames/s on a Pi 4. Physical Pi throughput and accuracy remain unmeasured. Run `node pi-test.js` for the simulated camera pipeline. [PI.md](PI.md) covers the real camera check and lower-load settings.

## Parts budget

The [11-page illustrated manual](DartCam-Build-Guide.pdf) has the camera setup steps, numbered assembly diagrams and links to the parts. Use the new [full-size corner pair](DartCam-Corner-Template.pdf) for a centered 24-inch backer with an 18-inch cleat. The screw centers now sit farther out toward the sides. Check actual rail clearance first. If you already drilled the previous layout and it fits securely, keep those holes.

| Menards item | SKU | Qty | Subtotal |
| --- | ---: | ---: | ---: |
| [Patriot bright white LED kit, 78 in](https://www.menards.com/main/lighting-ceiling-fans/indoor-lighting/under-cabinet-lighting/patriot-lighting-reg-6-6-led-tape-light/cl-tp78bw/p-1642874270152138-c-7490.htm) | 3462242 | 1 | $11.99 |
| [VPI black vinyl base, 4 x 48 in](https://www.menards.com/main/flooring-rugs/wall-base/vpi-reg-4-x-48-x-080-vinyl-wall-base/vc480l01m/p-1444445972157-c-6613.htm) | 7117030 | 2 | $4.48 |
| [Furring strip, 1 x 2 x 8 ft](https://www.menards.com/main/building-materials/lumber-boards/boards/1-x-2-furring-strip/1031515/p-1444431620938-c-13115.htm) | 1031515 | 1 | $1.93 |
| [Grip Fast #8 x 1-1/2 in, 9 screws](https://www.menards.com/main/hardware/fasteners-connectors/screws/wood-screws/grip-fast-reg-8-x-1-1-2-phillips-drive-zinc-flat-head-wood-screw-9-count/2332080/p-9639598970077178-c-8940.htm) | 2332080 | 1 | $1.28 |
| [Gardner Bender 8 in release ties, 20](https://www.menards.com/main/electrical/electrical-tools-accessories/cable-ties/gardner-bender-reg-release-cable-tie-20-pack/47-208/p-1642874296826020-c-6443.htm) | 3641299 | 1 | $2.49 |
| [Emtec 32 GB microSD](https://www.menards.com/main/electrical/home-electronics/computer-accessories/emtec-micro-sd-card/ecmsdm32ghc10gp/p-1487056764559-c-13536.htm) | 3018325 | 1 | $12.99 |

Lighting and mounting hardware total **$22.17** before tax. The card is an extra $12.99 if needed. The complete example with a Pi, supply, microSD and camera is **$108.89**. Prices are planning estimates, excluding the existing board, backer, tools, stand, shipping and taxes. Reuse a steady shelf, a compatible USB webcam and any suitable lumber first. No store stock is guaranteed.

## Desktop mode • try it without a board

1. Extract the whole ZIP. On Windows, double-click **Start-DartCam.cmd**. It uses [Node.js LTS](https://nodejs.org/en/download) with no npm packages. Other systems can run `node server.js` from the extracted folder.
2. Open [the laptop console](http://127.0.0.1:8765) in current Chrome or Edge if it didn't open automatically. Keep the terminal running.
3. Select **Try demo** and press **Throw demo dart** three times. Wait for each score. The demo draws a dart on a canvas and feeds the changed pixels through the detector. Expected visit: T20 + Bull + D11 = **132**. Press **Clear demo board** to see it move to recent visits.
4. Select **Practice**, **301** or **501**, choose solo or two players and press **New game**. Use **Enter a score** for manual play. Countdown games require a double or inner bull to finish. A bust cancels the visit. The last dart can be undone before the next visit. **Reopen last visit** recovers a visit just after clearing.

For a quick offline demo you can also open `index.html` directly. Use the Node launcher for Wi-Fi and the camera console. Export a CSV before closing or switching sources. Scores are held in memory.

## Build it in an afternoon

The [illustrated PDF](DartCam-Build-Guide.pdf) includes a bill of materials, cut list, front and section drawings, camera views, wiring instructions and score verification. The [corner template](DartCam-Corner-Template.pdf) fits a centered board on a 24-inch square plywood backer. Print on US Letter at 100% and check both ruler marks before drilling. Use the two mirrored templates on diagonally opposite corners.

- Mount a removable vinyl hoop on four small wooden posts secured to the plywood. Put a cuttable, single-color LED kit with a separate adapter on the inside. Follow its power and cutting instructions. Keep the camera on a separate stand or stable shelf.
- Start with the lens **18 inches to the right, 8 inches below and 22 inches forward** of the bull, aimed back at the center. Mirror the physical mount if needed. Keep the image unmirrored. This is a starting geometry, not a tested fixture. Keep people, stands and cables out of the lane.
- Use a fixed 1080p webcam. Aim for at least 400 pixels across the outer double ring, preferably 600 or more. Check that all doubles are visible. Reduce glare, disable autofocus hunting if possible, and keep lighting steady.
- Select **Start camera** and allow camera access. Choose the external camera in the selector if multiple cameras are available. With no darts on the board, click the **outside edge at the center of each double** in order **20 → 6 → 3 → 11**. Check the green overlay against the actual wires and bull. Recalibrate if anything moves.
- Throw one dart at a time, allowing it to settle. Wait for the score or review. Resolve a review before throwing again. Pull all darts together after the visit. If the turn does not advance, use **Board empty** on the cleared board.

## Phone app for desktop mode

On the laptop expand **Phone scoreboard** and select **Share scores**. Put both devices on a trusted private Wi-Fi network and scan the QR code with the phone. When multiple links appear choose the laptop's Wi-Fi address. Enable **Allow score controls** only if you want the phone to submit scores, resolve reviews or undo darts. To correct an automatic score, undo it and enter the replacement. To teach the actual point, use the laptop view.

The phone opens a mobile web app. It does not need a store install, camera access or Bluetooth. The laptop sends only scoreboard data, not the live view. Keep the laptop awake. Private LAN HTTP is unencrypted. Anyone with the random link on that network can view the scores and use any controls you enable. Stop sharing or press Ctrl+C in the terminal. Restarting the server creates a new link. Do not expose port 8765 to the internet. Guest and university Wi-Fi may isolate devices. Use a trusted network that permits local connections.

## Learn from amateur footage

**Local videos.** Open a browser-compatible MP4 or WebM in **Open video**, seek to a clear board, calibrate and select **Scan video**. The scanner processes the video at playback speed and pauses for candidate labels. Use fixed, uncut views. A camera change, seek, zoom or board movement needs another empty-board calibration.

**YouTube discovery.** With a YouTube Data API v3 key in the environment variable `YOUTUBE_API_KEY`, run `node youtube.js amateur darts practice board camera`. This optional CLI searches for up to 25 HD Creative Commons candidates and prints links and creators. It needs internet access. Obtain an authorized original or your own export, check rights and attribution, then open that file in the app. Search metadata alone cannot establish permission. This project does not scrape streams, download arbitrary videos or train on links. See [search.list](https://developers.google.com/youtube/v3/docs/search/list) and [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies).

**Personalization.** Enable **Review every detection** in **Teach the detector**. Click where each point enters the board to provide a label. **Ignore** teaches the classifier a negative. **Accept** keeps the score without learning from its own guess. **Fix last tip** corrects an automatic score. **Mark missed tip** records an unseen dart. A manual point without a nearby candidate can score but cannot train the endpoint model. The newest 1,600 endpoint rows are stored in browser local storage. Export the labels JSON before changing browsers or setups. Import replaces the current set.

## How scoring works

1. Four calibration points define a projective transform from image pixels into millimeters on the board. The video is sampled around 10 times per second. A stable-frame gate, exposure compensation and differencing isolate new objects.
2. Connected components and principal axes generate two endpoint candidates per shape. Ten features describe scale, width, density and point distribution along the axis.
3. A logistic classifier ranks tip candidates. Two ridge regressions estimate axial and lateral offsets. The model can refit on labeled local examples using the starter weights as a prior.
4. Geometry assigns sectors and rings. The model score must reach 0.78 with at least a 0.45 lead over the next candidate. Within 2 mm of a wire, the app requests review. These are heuristic gates. The classifier score is not a calibrated probability.
5. The tracker compares against the latest stable board to avoid repeat counts and against the empty reference to identify retrieval.

Single-camera occlusion, shadows, vibration, board movement, compressed videos, bounce-outs, missed boards and darts with very little visible shaft can cause errors. A miss that leaves no visible change needs manual entry. The tracker assumes one new dart per stable interval.

## Reproduce and validate

Run `node test.js` with Node 22 or later. Run `node train.js` to regenerate `weights.js` and repeat the synthetic evaluation. Training uses 3,200 generated scenes, including clutter, with seed 7182. Evaluation uses seed 123456 with separate renders from the same generator. Training and evaluation do not use real photos.

| Synthetic check | Result |
| --- | ---: |
| Simulated darts | 1,000 |
| Cleared shape and wire gates | 697 |
| Correct automatic segment | 694 |
| Wrong automatic segment | 3 |
| Outside automatic gate | 303 |
| Median tip error on accepted darts | 0.74 mm |
| Synthetic clutter shapes passing the shape gate | 0 / 1,000 |

These numbers measure controlled silhouettes with sampled board positions, not end-to-end game accuracy. To measure your setup, turn on **Test accuracy without learning**, clear the log, and play a fresh 60 throws. Confirm each actual score, record missed throws and reject false alarms. Save the test CSV. Report coverage, correct automatic scores divided by automatic calls, missed throws and false alarms separately. Do not train on the test visits.

Board conventions follow the [WDF steel-tip dimensions](https://site.dartswdf.com/wp-content/uploads/2020/05/2018-02-28_WDF_Playing_and_Tournament_Rules_rev20.pdf) with nominal radial boundaries at 6.35, 15.9, 99, 107, 162 and 170 mm. Wire construction and click error can shift the practical boundaries.
