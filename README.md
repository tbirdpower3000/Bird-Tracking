# Bird Tracking

Spotting and following birds and other small things in the sky from a phone's camera, developed and measured in a
simulator first.

Site: https://tbirdpower3000.github.io/Bird-Tracking/ (the simulator itself: [simulator.html](https://tbirdpower3000.github.io/Bird-Tracking/simulator.html))

## Sky Tracker, the app

https://tbirdpower3000.github.io/Bird-Tracking/app/ is a web app for a phone. Point it at the sky and anything small
that moves against it gets a box, a line to where it is heading, and its speed.

- **Installable:** in Safari, Share then Add to Home Screen; it opens full screen like an app.
- **Offline:** once opened, it works without a connection.
- **Private:** everything happens on the phone; nothing is recorded or sent.
- **Keeps up:** it keeps the screen on while tracking, and looks less often, at a smaller picture, on a slower phone.
- **Copy report:** copies how fast it ran and what it learnt about the camera, to send back for tuning.
- **Try it without the camera:** a demo sky with two things crossing it.

It has not yet been tried on a phone.

## The BirdTrack library

`birdtrack.js` is the tracker on its own. It has no dependencies, so it can be used in any web page, in a worker, or in
Node.

```js
const bt = BirdTrack.create({ across: 100, aspect: 9 / 16, lead: 1 });
bt.head(timeMs, quaternion);               // the camera's turn, as often as it is known (a phone's motion sensor)
const targets = bt.frame(video, timeMs);   // a camera picture as it arrives: a video, a canvas, or { width, height, data }
// targets: [{ id, dir, velocity, acceleration, speed, ahead, hits, age, sure, methods, name }]
localStorage.setItem('cal', JSON.stringify(bt.calibration));   // the lens width and camera delay it learnt
```

How it works:
- **Finding.** Two methods look at every picture at once. A motion finder compares each picture with the one before,
  after allowing for how far the camera turned in between. A spot finder looks for small dark spots against plain sky.
  The boxes of any other recogniser can be added too.
- **Merging.** Sightings of the same thing by more than one method are merged and count for more.
- **Following.** Each target is a centre point with a velocity and an acceleration, kept by a Kalman filter, so the
  tracker can say where it will be a second from now. Several targets can be followed at once.
- **Calibrating itself.** It learns the lens's width and the camera's delay from the pictures, and a phone can keep what
  it learnt.
- **A sensor that is not exact.** The motion sensor's turn between two pictures is put right from the pictures, by
  lining up the sky's edges, so a reading a few milliseconds off does not make clouds look like things moving.
- **Looking in the background.** `BirdTrack.worker(...)` has the same calls but does its looking in a background
  thread, so the view never waits for it. In a desktop browser with a turning camera and a look four times a second, the
  longest pause between pictures fell from 67 ms to 17 ms (60 pictures a second throughout), and from 300 ms to 17 ms with
  the page's processor slowed four times; the page now spends about 0.1 ms on each look. It gives the same targets as the
  plain tracker. Sky Tracker uses it from 1.1.0.
- **The graphics chip.** In the background thread, where WebGPU is offered (Safari from iOS 26, Chrome), the heaviest step,
  lining each pixel up with the last picture and comparing, runs on the graphics chip, with the same answer. In Chrome on
  an RTX 3060 a whole look took 13 ms instead of 21 at 640 across, 40 instead of 128 at 1280, and 85 instead of 429 at
  1920. `bt.gpu` says where it was done.
- **Still things.** Something that stays put in the sky is found once the camera has turned a little. Marks on the
  lens are ignored.

`birdtrack.test.cjs` checks it in Node, with pictures made from plain numbers (`npm test`). GitHub runs the checks
after every push. `example.html` is a plain web page that uses only the library, the phone's camera and its motion
sensor; it has not yet been tried on a phone.

Install it in another project with `npm install github:tbirdpower3000/Bird-Tracking`.

## The simulator

Things in the sky fly by simple physics, and the phone camera's picture is drawn as the phone would take it: its field
of view, picture size, delay and motion blur. A person holding the phone is simulated too: they turn their head toward
the target a moment late, no faster than a person can, with a slight tremor. The simulator knows where each target
really is, so it can measure:

- how often the target is found;
- how often something else is mistaken for it;
- how far off the tracker's box is, now and one second ahead.

The phone is an iPhone 15 Pro using its ultra-wide camera: about 108 degrees across a 16:9 picture, 1280 by 720
pictures at 60 a second ([Apple](https://support.apple.com/en-mk/111829)). The targets are birds (pigeon, crow and
gull) and other small flying shapes of several sizes and speeds, made as general outlines at real size.

## Results so far (December 2026)

Every version is measured on the same 48 simulated flights. These results come from a desktop browser, not a phone.

| Version | Right sightings | False sightings per 100 looks | Box error (median) |
|---|---|---|---|
| BirdTrack 0.1 | 22.1% | 0.0 | 0.50° |
| BirdTrack 0.2 | 27.4% | 0.0 | 0.20° |
| BirdTrack 0.3 | 45.9% | 0.0 | 0.25° |
| BirdTrack 0.4 | 51.3% | 0.1 | 0.20° |
| BirdTrack 0.5, with a realistic sensor error | 54.2% | 0.8 (5.4 without the correction) | 0.35° |

Every run, and the change from the one before, is in [RESULTS.md](RESULTS.md). Keep a new run with
`python track.py add <run output> --name "<name>" --note "<what changed>"`, and compare any two with
`python track.py compare "<run A>" "<run B>"`.

## Files

- `app/`: Sky Tracker, the web app (page, manifest, offline worker, icons).
- `birdtrack.js`, `birdtrack.test.cjs`, `example.html`: the tracker library, its checks, and a minimal page using it.
- `simulator.html`: the simulator. `index.html`: the site's front page.
- `flight.js`, `flight.test.cjs`: flight physics and its checks against worked figures.
- `models.js`, `spec.json`: the shapes, and the targets, phone, wind and person.
- `world.js`, `dataset.js`, `data.html`, `make-data.cjs`: labelled training pictures of the sky for teaching a
  recogniser. They are drawn, not photographed, so real pictures should be added before relying on a recogniser
  trained on them.
- `analyse.py`, `methods.py`, `track.py`: statistics, each method measured on its own, and the run-by-run record.
- `tune.cjs`, `sim-flights.json`, `summarise.cjs`: tuning by replaying recorded flights, and running every flight by
  script.

Further write-ups: [ERROR-ANALYSIS.md](ERROR-ANALYSIS.md) (where the error comes from),
[METHODS.md](METHODS.md) (each method on its own), [RESEARCH.md](RESEARCH.md) (a review of published methods).

## Licence

Apache 2.0.
