# Training and evaluation

Run these commands from the repository root.

## Learn from amateur footage

**Local videos.** Open a browser-compatible MP4 or WebM in **Open video**, seek to a clear board, calibrate and select **Scan video**. The scanner processes the video at playback speed and pauses for candidate labels. Use fixed, uncut views. A camera change, seek, zoom or board movement needs another empty-board calibration.

**YouTube discovery.** With a YouTube Data API v3 key in the environment variable `YOUTUBE_API_KEY`, run `node tools/youtube.js amateur darts practice board camera`. This optional CLI searches for up to 25 HD Creative Commons candidates and prints links and creators. It needs internet access. Obtain an authorized original or your own export, check rights and attribution, then open that file in the app. Search metadata alone cannot establish permission. This project does not scrape streams, download arbitrary videos or train on links. See [search.list](https://developers.google.com/youtube/v3/docs/search/list) and [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies).

**Personalization.** Enable **Review every detection** in **Teach the detector**. Click where each point enters the board to provide a label. **Ignore** teaches the classifier a negative. **Accept** keeps the score without learning from its own guess. **Fix last tip** corrects an automatic score. **Mark missed tip** records an unseen dart. A manual point without a nearby candidate can score but cannot train the endpoint model. The newest 1,600 endpoint rows are stored in browser local storage. Export the labels JSON before changing browsers or setups. Import replaces the current set.

## How scoring works

1. Four calibration points define a projective transform from image pixels into millimeters on the board. The video is sampled around 10 times per second. A stable-frame gate, exposure compensation and differencing isolate new objects.
2. Connected components and principal axes generate two endpoint candidates per shape. Ten features describe scale, width, density and point distribution along the axis.
3. A logistic classifier ranks tip candidates. Two ridge regressions estimate axial and lateral offsets. The model can refit on labeled local examples using the starter weights as a prior.
4. Geometry assigns sectors and rings. The model score must reach 0.78 with at least a 0.45 lead over the next candidate. Within 2 mm of a wire, the app requests review. These are heuristic gates. The classifier score is not a calibrated probability.
5. The tracker compares against the latest stable board to avoid repeat counts and against the empty reference to identify retrieval.

Single-camera occlusion, shadows, vibration, board movement, compressed videos, bounce-outs, missed boards and darts with very little visible shaft can cause errors. A miss that leaves no visible change needs manual entry. The tracker assumes one new dart per stable interval.

## Reproduce and validate

Run `node tests/test.js` with Node 22 or later. Run `node tools/train.js` to regenerate `weights.js` and repeat the synthetic evaluation. Training uses 3,200 generated scenes, including clutter, with seed 7182. Evaluation uses seed 123456 with separate renders from the same generator. Training and evaluation do not use real photos.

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
