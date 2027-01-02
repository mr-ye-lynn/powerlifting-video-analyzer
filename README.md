# powerlifting-video-analyzer

Analyzes squat, bench press and deadlift videos in the browser, and keeps a history of every lift. Videos are analyzed on the device and never uploaded, unless you choose to keep them with your lifts on claude.ai.

- A coach panel beside the lift: score out of 100, phase, bar height, live speed and joint angles, checks and a tip
- Saves the clip with the tracking, panel and original sound as a new video file
- 35 body points: 33 from Google's MediaPipe pose model, plus the neck base and pelvis centre worked out from them
- Every rep checked side by side, and any rep laid over another as a white ghost
- Works out the lift, the lifter, the plate and the start and end of the set by itself, ignores other people, and asks for one tap when it is not certain
- Lets you tap the right person under Fix the tracking. The app then follows them through the clip and finds their bar
- Keeps hold of the lifter when a spotter steps in close, and leaves a moment blank rather than show the wrong person. If it still slips, tap the lifter again at that moment: taps add up
- On a bench press a people model finds everybody in the picture and picks the one lying down with their hands at the bar. A spotter is never followed instead: if the lifter can't be made out, it shows no body and asks for a tap
- Bar speed, bar path, estimated reps in reserve and 1RM with a likely range, suggested 1 to 5 rep maxes, and the loaded bar drawn from the weight you enter
- Pause timing when you tick "Paused?" and give a count. One count is one second
- Measures round, angled and edge-on plates, both ends of the bar from in front or behind, or the hands when no plate can be seen
- History: every analyzed set is saved by itself and reopens with its tracking. Notes, dates, filters, sets added by hand, CSV export, deleting several lifts at once, and the video too if you ask
- Progress: estimated 1RM over time, heaviest sets and sets per week
- The estimates move toward your own speeds each time you say how many reps you had left

## Run it

Needs Node.js 20 or later, Python 3 and curl.

```bash
npm run setup   # installs MediaPipe, ONNX Runtime and Mediabunny, and downloads the models, about 110 MB. Needs Python 3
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
| `site/people.js` | Picks out the lifter, the lift and the set from a quick scan. No browser code |
| `site/who.js` | Tells the lifter from a spotter through the whole set, by position, clothing colours and the bar. No browser code |
| `site/finder.js` | Finds everybody in a picture with the people model, whichever way up they are |
| `site/lifter.js` | Works out who of them is on the bench. No browser code |
| `site/bench.js` | Keeps to that one body through the set. No browser code |
| `tools/shrink.py` | Optional: halves the people model to 20 MB, as the hosted app uses it |
| `site/frames.js` | Decodes the clip's frames in order |
| `site/track.js` | Finds and follows the plate, and measures camera movement |
| `site/app.js` | The analyze screen: video, drawing, charts, and saving each lift |
| `site/history.js` | The History and Progress screens |
| `site/store.js` | Where lifts are kept: claude.ai or the browser |
| `site/pack.js` | Squeezes a set's tracking into a short string and back |
| `site/dom.js` | Small page helpers |
| `site/sample.js` | The simulated squat set the page opens on |

On claude.ai the history is saved to the signed-in person's private part of the artifact's database, and kept videos to its files. Elsewhere everything stays in the browser's IndexedDB.

## Accuracy

- Scores use this app's own pass marks, in `checks()` in `site/core.js`. They are coaching rules of thumb, not a federation's judging standard.
- Film side-on with a still phone. Every speed is scaled from the marked plate, so a badly fitted outline makes every number wrong.
- From in front or behind you get speed, bar tilt and side-to-side movement, but no depth, joint angles or forward drift. This was tested on two clips from the front. The two clips from behind were overhead presses with no usable plates, so a squat or deadlift from behind with plates in view is still untested.
- With no plate to measure, the scale comes from the lifter's height and the bar follows the hands. That is less exact, and its error has not been measured.
- Speeds at a 1RM come from [Helms et al. 2017](https://pubmed.ncbi.nlm.nih.gov/27243918/). Speed per rep in reserve is fitted to group averages from [a 2025 study](https://peerj.com/articles/19797/) for squat and bench. The deadlift figure is a rougher estimate. Speed by share of 1RM comes from studies of the [squat](https://pmc.ncbi.nlm.nih.gov/articles/PMC12127943/), [bench](https://pmc.ncbi.nlm.nih.gov/articles/PMC12274453/) and [deadlift](https://pmc.ncbi.nlm.nih.gov/articles/PMC7429441/).
- The reps in reserve and 1RM estimates have not been checked against sets taken to a known failure. [One squat study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10901726/) found general speed figures can miss by more than two reps, and a lifter's own figures by less than two.
- Tapping the lifter was tested on the crowded clip at several moments, three front and back view clips, and a phone-size page. A lifter who is small and half hidden by plates keeps the right bar and reps, but their body drops out for part of the set, and the result says so.
- Keeping the lifter apart from spotters was tested on three short meet clips against hand-marked head positions, with the lifter tapped. On a fourth the app finds the lifter but asks for the plate. In the worst one the wrong person fell from 59% of moments to 3%, and 24% are now left blank. When the lifter and a spotter are both half hidden by the rack, the body can still be a little off, and angles and speed are missing for that stretch. A tapped or crowded clip takes longer to analyze.
- Finding the bench presser was checked by eye on ten short clips (meet and gym, from the side, the head end and the foot end). In eight the right person was picked with no tap, though one filmed from the foot end needs Bench chosen first. In the other two the lifter is mostly hidden: no body is shown until they are tapped. Who is followed is right more often than every joint is: a trunk hidden behind plates is a guess, and a shoulder or knee can jump.
- On a bench press, heels and toes are never shown and arms only when they move with the bar, so elbow, forearm and foot checks are often missing. With too few checks left the set gets no score. In one clip a window was taken for the plate, so check the yellow outline before pressing Analyze. A bench press takes longer to analyze, about a second for every fifth of a second of video on a slow computer.
- Picking the lifter by itself was tested on one deadlift clip, the same clip with two moving people added beside the lifter, and four angled meet clips. Angled, hand-held clips often need a tap, and a bench presser partly out of frame is measured by the bar alone.
- Tested on simulated lifts, one real side-on deadlift set, and squat and bench attempts from one meet filmed from the front or at an angle. Depth and bench position checks have not been tested on real side-on video.

## License

[MIT](LICENSE). MediaPipe, which `npm run setup` downloads, is Google's and has its own Apache 2.0 license. Mediabunny, which writes the videos, is under MPL 2.0. The people model is [RTMO-s](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmo) from OpenMMLab, under Apache 2.0, and ONNX Runtime, which runs it, is Microsoft's, under MIT.
