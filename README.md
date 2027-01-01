# powerlifting-video-analyzer

Analyzes squat, bench press and deadlift videos in the browser. The video never leaves the device.

- Bar speed, bar path and sticking point for each rep
- 35 body points: 33 from Google's MediaPipe pose model, plus the neck base and pelvis centre worked out from them
- The loaded bar drawn from the weight you enter
- Pause timing, estimated RPE and suggested 1 to 5 rep maxes
- A training log that replaces the general speed-to-RPE figures with your own after four or more sets of a lift

## Run it

Needs Node.js 20 or later, Python 3 and curl.

```bash
npm run setup   # installs MediaPipe and downloads the pose models, about 54 MB
npm start       # then open http://localhost:8000
npm test
```

`site/` is a plain static site with no build step, so any static host works once `npm run setup` has filled `site/lib`.

## Files

| File | What it does |
|---|---|
| `site/core.js` | Reps, speed, pauses, body checks, RPE and maxes. No browser code |
| `site/track.js` | Finds and follows the plate, and measures camera movement |
| `site/app.js` | The page: video, drawing, charts and log |
| `site/sample.js` | The simulated squat set the page opens on |

On claude.ai the log is saved to the artifact's database and CSV export is available. Elsewhere the log stays in the browser and the CSV button is hidden.

## Accuracy

- Film side-on with a still phone. Every speed is scaled from the circled plate, so a badly fitted circle makes every number wrong.
- Speeds at a 1RM come from [Helms et al. 2017](https://pubmed.ncbi.nlm.nih.gov/27243918/). Speed per rep in reserve is fitted to group averages from [a 2025 study](https://peerj.com/articles/19797/) for squat and bench. The deadlift figure is a rougher estimate.
- Tested on simulated lifts, one real side-on deadlift set, and squat and bench attempts from one meet filmed from the front or at an angle. Depth and bench position checks have not been tested on real side-on video.

## License

[MIT](LICENSE). MediaPipe, which `npm run setup` downloads, is Google's and has its own Apache 2.0 license.
