# powerlifting-video-analyzer

Analyzes squat, bench press and deadlift videos in the browser. The video never leaves the device.

- A coach panel beside the lift: score out of 100, phase, bar height, live speed and joint angles, checks and a tip
- Saves the clip with the tracking, panel and original sound as a new video file
- 35 body points: 33 from Google's MediaPipe pose model, plus the neck base and pelvis centre worked out from them
- Every rep checked side by side, and any rep laid over another as a white ghost
- Bar speed, bar path, estimated RPE, suggested 1 to 5 rep maxes, and the loaded bar drawn from the weight you enter
- Pause timing when you tick "Paused?" and give a count. One count is one second
- A training log that replaces the general speed-to-RPE figures with your own after four or more sets of a lift

## Run it

Needs Node.js 20 or later, Python 3 and curl.

```bash
npm run setup   # installs MediaPipe and Mediabunny, and downloads the pose models, about 55 MB
npm start       # then open http://localhost:8000
npm test
```

`site/` is a plain static site with no build step, so any static host works once `npm run setup` has filled `site/lib`.

## Files

| File | What it does |
|---|---|
| `site/core.js` | Reps, speed, pauses, checks, scores, rep comparison, RPE and maxes. No browser code |
| `site/panel.js` | Draws the coach panel, for the page and the saved video |
| `site/export.js` | Writes the saved video |
| `site/track.js` | Finds and follows the plate, and measures camera movement |
| `site/app.js` | The page: video, drawing, charts and log |
| `site/sample.js` | The simulated squat set the page opens on |

On claude.ai the log is saved to the artifact's database. Elsewhere it stays in the browser.

## Accuracy

- Scores use this app's own pass marks, in `checks()` in `site/core.js`. They are coaching rules of thumb, not a federation's judging standard.
- Film side-on with a still phone. Every speed is scaled from the circled plate, so a badly fitted circle makes every number wrong.
- Speeds at a 1RM come from [Helms et al. 2017](https://pubmed.ncbi.nlm.nih.gov/27243918/). Speed per rep in reserve is fitted to group averages from [a 2025 study](https://peerj.com/articles/19797/) for squat and bench. The deadlift figure is a rougher estimate.
- Tested on simulated lifts, one real side-on deadlift set, and squat and bench attempts from one meet filmed from the front or at an angle. Depth and bench position checks have not been tested on real side-on video.

## License

[MIT](LICENSE). MediaPipe, which `npm run setup` downloads, is Google's and has its own Apache 2.0 license. Mediabunny, which writes the videos, is under MPL 2.0.
