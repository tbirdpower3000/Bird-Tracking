# Bird tracking

A simulator for testing how well a phone can spot and follow birds and small drones in the sky, built to develop the
Bird tracker in [VR Portal](https://github.com/tbirdpower3000/VR-Portal).

Site: https://tbirdpower3000.github.io/Bird-Tracking/ (the simulator itself: [simulator.html](https://tbirdpower3000.github.io/Bird-Tracking/simulator.html))

## The BirdTrack library

`birdtrack.js` is the tracker on its own. It has no dependencies and does not need VR Portal or three.js, so it can be
used in any web page, in a worker, or in Node.

```js
const bt = BirdTrack.create({ across: 100, aspect: 9 / 16, lead: 1 });
bt.head(timeMs, quaternion);         // the camera's turn, as often as it is known (a phone's motion sensor, a headset)
const targets = bt.frame(video, timeMs);   // a camera picture as it arrives: a video, a canvas, or { width, height, data }
// targets: [{ id, dir, velocity, acceleration, speed, ahead, hits, age, sure }] ; bt.at(id, timeMs) at any moment
localStorage.setItem('cal', JSON.stringify(bt.calibration));   // the lens width and camera delay it learnt
```

Each target is a centre point with two vectors starting from it, velocity and acceleration, kept by a Kalman filter.
Sightings come from a motion finder that allows for the camera's own turn. The library learns the lens's width and the
camera's delay from the pictures. It can follow several targets at once. Version 0.2.0 looks at a picture 640 values
across, takes faint sightings when their path is steady, finds a still thing (a hovering drone) once the camera has
turned, and ignores marks on the lens. Version 0.3.0 matches sightings to targets with windows scaled to how fast each
can move; on 48 test flights it found the target in 46% of looks, with no false sightings and a 0.15 degree median
error (see ERROR-ANALYSIS.md, section 6).

- `birdtrack.test.cjs` checks it in Node, with pictures made from plain numbers (`npm test`). GitHub runs the checks
  after every push.
- `example.html` is a plain web page that uses only the library, the phone's camera and its motion sensor. It has not
  been tried on a phone yet.

Install it in another project with `npm install github:tbirdpower3000/Bird-Tracking`.

## What it does

A bird or a drone flies by simple physics. The phone camera's picture is drawn as the phone would take it: its field
of view, picture size, delay and motion blur. The Bird tracker's own code, loaded from VR Portal's engine, is given
those pictures exactly as the VR Portal home gives it the real camera. The simulator knows where the target really
is, so it can measure:

- how often the target is found;
- how often something else is mistaken for it;
- how far off the tracker's box is, now and one second ahead.

A person holding the phone is simulated too. They turn their head toward the target a moment late, no faster than a
person can, with a slight tremor.

## Targets

General shapes at real size, from public figures for size and speed. They are outlines for sighting tests, not
copies of any real aircraft.

| Target | Size | Speed |
|---|---|---|
| Mini quadcopter (DJI Mini class) | 0.25 m across | up to 16 m/s |
| Quadcopter (DJI Mavic 3 class) | 0.38 m motor to motor | up to 21 m/s ([DJI](https://www.dji.com/mavic-3-classic/specs)) |
| Loitering drone with cross wings (Lancet type) | 1.65 m long, 1.0 m wings | 30 m/s cruising, 83 m/s diving ([Army Recognition](https://armyrecognition.com/military-products/army/unmanned-systems/unmanned-aerial-vehicles/lancet-3-loitering-munition-kamikaze-drone-russia-data-fact-sheet)) |
| Delta-wing drone (Shahed type) | 3.5 m long, 2.5 m across | 51 m/s ([CSIS](https://missilethreat.csis.org/missile/shahed-131-and-136/)) |
| Pigeon, crow, gull | 0.65, 1.0 and 1.25 m wingspan | 11 to 14 m/s |

Sources disagree on the loitering drone's wingspan (up to 1.65 m). The smaller figure is used here.

The phone is an iPhone 15 Pro using its ultra-wide camera, as the VR Portal home does. Apple gives that camera
120 degrees corner to corner ([Apple](https://support.apple.com/en-mk/111829)), which is about 108 degrees across a
16:9 picture. The camera delivers 1280 by 720 pictures at 60 a second.

## Files

- `drone.js`: flight physics, for quadcopters and for fixed wings and birds.
- `drone.test.cjs`: checks of the physics against worked figures (run with `node drone.test.cjs`). GitHub runs them
  after every push.
- `models.js`: the shapes.
- `spec.json`: the targets, the phone, the wind and the person.
- `simulator.html`: the simulator. `index.html`: the site's front page.
- `birdtrack.js`, `birdtrack.test.cjs`, `example.html`: the standalone tracker (see above).
- `motion.js`, `lead.js`: the motion finder and the Kalman follower as tried inside VR Portal's tracker in the simulator.
- `tune.cjs`: chooses the follower's settings by replaying recorded flights (tuned on one seed, tested on others).
- `sim-drone.json` and `summarise.cjs`: running every flight by script and turning the results into tables.
- `world.js`, `dataset.js`, `data.html` and `make-data.cjs`: training pictures (see below).

Page options:

- `?sky=deep`: a deep blue sky.
- `?speckw=160`: the drone finder as it was before VR Portal 2.96.0.
- `?engine=local`: use a VR-Portal folder beside this one.
- `?noise=4`: camera grain.
- `?motionacross=108&motionpicq=1`: give the motion finder the lens's true width and the head's turn at the moment the
  picture was taken (see below).

## What it has shown so far (December 2026)

These results come from a desktop browser. They show which approach works better, not how a phone will do.

- VR Portal's drone finder lost a target as soon as you followed it with your head, could not see against a deep
  blue sky, and was too coarse for small drones. All three were fixed in VR Portal 2.96.0. Across 72 flights:
  - **Birds:** the share of time a bird was boxed went from 6–21% to 68–75%.
  - **Drones:** from 2–9% to 8–20%.
- The object recogniser in the phone's library did not find any of the drones and almost none of the birds.
- The limit is size in the picture. Nothing under about 4 pixels wide is found, and through the ultra-wide lens most
  drones at their usual distances are that small. A narrower lens would make them several times larger. Whether a
  web page can use one is still to be found out on the phone.

## The motion finder

The motion finder compares each picture with the one before it, after turning the earlier picture by the amount the
head turned in between (the phone's motion sensor knows this). The sky, trees and houses then line up again, and only
something that really moved stands out. Places where the earlier picture had a sharp edge, such as the tips of trees or
a roof, are skipped, because they never line up exactly.

Across the same 24 flights (1,896 looks):

| Finder | Right sightings | False sightings | Typical error |
|---|---|---|---|
| Speck finder (VR Portal 2.96.0) | 347 | 24 | 2.3 degrees |
| Motion finder, told the camera is 100 degrees wide and given the head's turn at the moment of looking | 420 | 371 | 15.9 degrees |
| Motion finder, given the lens's true width (108 degrees) and the head's turn when the picture was taken | 665 | 36 | 1.6 degrees |
| The same, with camera grain | 642 | 38 | 1.8 degrees |

It finds the small quadcopter nine times as often as the speck finder, and the larger one four times as often. It
also holds a hovering drone, which the speck finder never finds. It only works well when it knows two things exactly:
how wide the lens is, and how the head was turned when the picture was taken, which is about 60 ms before the page
sees it. Both would have to be measured on the phone before it could replace the speck finder.

## Several methods at once

Version 0.4.0 runs the motion finder and a spot finder together, and takes the boxes of any outside recogniser
(`bt.frame(picture, time, extra)`). Sightings of the same thing by more than one method are merged and count for more.
Each target reports which methods saw it and what it was called. On the 48 test flights, motion and spots together
found the target in 51% of looks, against 46% for motion alone, with 0.1 false sightings per 100 looks.

`python methods.py <run output>` measures each method on its own inside such a run, by target model: how often it saw
the target, how far off, and its false sightings. See [METHODS.md](METHODS.md):
- The spot finder sees quadcopters best: 81–85% of looks, against 60% for motion alone.
- It is the most precise (0.14 degrees) and reported no false sightings.
- The phone's own object recogniser saw the target in under 1% of looks: these targets are too small for it.

## Results, run by run

Every test run is kept with `python track.py add <run output> --name "<name>" --note "<what changed>"`. That keeps a
small summary in `results/runs/` and rewrites [RESULTS.md](RESULTS.md): every run, and the change from the run before,
measured flight by flight on the flights both share, with a 95% range. `python track.py compare "<run A>" "<run B>"`
compares any two runs.

## Error analysis

`analyse.py` turns runs into statistics and a physics error budget. The findings are in
[ERROR-ANALYSIS.md](ERROR-ANALYSIS.md); a checked review of how others do it, with ranked changes, is in [RESEARCH.md](RESEARCH.md). The sightings are accurate to about 0.2 degrees once the lens width and the camera's delay are
corrected together. The tracker's way of following a path is now the largest source of error.

## Training pictures

`make-data.cjs` draws pictures of the sky as the phone's camera takes them, each with a label for every bird or drone
in it, in the layout used to train YOLO object detectors:

```
node make-data.cjs --n 10000 --seed 1 --out D:/bird-tracking-data/dataset
```

Each picture is a 640 by 640 part of the camera's full-size picture. The labels are exact, worked out from each
shape's own corners. There are four classes: quadcopter, cross-wing drone, delta-wing drone and bird. The kind,
colour and size of each target vary, as do its distance (2 to 90 pixels across), where it is in the sky, which way it
faces and how it leans. A bird's wings can be at any point of the beat. Across pictures, the sky (clear, deep blue,
overcast, hazy, sunset), the sun, the camera's grain and its focus also vary. About one picture in twelve has nothing
in it. About one in four has a bird or two as well. `data.html` shows samples with their boxes drawn on.

These pictures are drawn, not photographed. A detector trained only on them may do worse on a real camera's pictures,
so real pictures taken with the phone should be added to the training set before relying on it.

## Licence

Apache 2.0, as VR Portal.
