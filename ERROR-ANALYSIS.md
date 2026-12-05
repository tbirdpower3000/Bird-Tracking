# Error analysis (December 2026)

Where the tracker's error comes from, measured in the simulator and explained by physics. Every number here is from a
desktop browser running the simulator, not from a phone.

## How it was measured

- **Flights:** 7 targets (two quadcopter sizes, a cross-wing drone, a delta-wing drone, pigeon, crow, gull), each flown
  along 3 or 4 flight paths, each with 2 random seeds. That gives 48 flights per condition, 240 in all, and 18,960 looks.
- **Camera:** an iPhone 15 Pro ultra-wide camera, 108 degrees across, with a 60 ms delay and 6 ms of blur.
- **Analysis:** `analyse.py` (numpy, pandas, scipy) turns the runs into two tables: one row per flight and one row per
  look, with the physics of each moment.
- **Statistics:**
  - Wilson 95% ranges for the share of right sightings.
  - Poisson ranges for false sightings.
  - The median error, with ranges found by resampling whole flights.
  - Comparisons made flight by flight against the same target, path and seed, with a Wilcoxon signed-rank test.

## 1. Finding the target

| Condition | Right sightings | False per 100 looks | Box error now (median) |
|---|---|---|---|
| Speck finder (VR Portal 2.96.0) | 17.6% (16.4 to 18.9) | 1.2 (0.9 to 1.6) | 1.55 degrees |
| Motion finder, lens width and delay known | 33.9% (32.4 to 35.4) | 1.7 (1.3 to 2.2) | 1.11 degrees |
| Motion finder, lens width and delay learnt from the pictures | 33.9% (32.4 to 35.5) | 1.7 (1.3 to 2.1) | 1.39 degrees |

Flight by flight, the motion finder adds 18.8 points of right sightings (95% range +14.2 to +23.7; Wilcoxon
p = 1e-13). It learnt the lens width (108 degrees) and the delay (60 ms) correctly in 46 of 48 flights. Each flight
starts from what the flights before it learnt, as a phone would. In an earlier run, where every flight started from
nothing, it gave 5.7 false sightings per 100 looks while it was still learning.

By target, the motion finder against the speck finder: crow 72% vs 63%, gull 67% vs 49%, pigeon 60% vs 43%,
small quadcopter 41% vs 6%, larger quadcopter 38% vs 8%, delta wing 34% vs 15%, cross wing 2% vs 0%.

## 2. Where a sighting's error comes from (physics, confirmed)

A sighting's error can be split into two parts, each with a direction in the picture. The physics predicts the size of
each part:

- **The head's turn.** The camera's picture is 60 ms old when it is read. If the tracker uses the head's turn at the
  moment of reading, the sighting is pushed by however far the head turned in those 60 ms. Predicted weight: 1.
- **The lens.** The tracker is told the lens is 100 degrees wide; it is 108. Anything off the middle of the picture is
  then placed too close to the middle. Predicted weight: tan(50°) / tan(54°) − 1 = −0.134 of its distance off the middle.

Fitting the measured errors (across and up, 668 to 1,287 sightings per condition) to these two parts:

| Condition | Head-turn weight (physics: 1, or 0 if corrected) | Lens weight (physics: −0.134, or 0 if corrected) | Left over, rms | R² |
|---|---|---|---|---|
| Speck finder, no corrections | 0.89 | −0.130 | 0.18 degrees | 0.55 |
| Motion finder, no corrections | 0.96 | −0.145 | 0.18 degrees | 0.56 |
| Speck finder, both corrected | 0.04 | −0.031 | 0.15 degrees | 0.39 |
| Motion finder, both corrected | 0.01 | −0.026 | 0.16 degrees | 0.31 |

The fitted weights match the physics. With both corrections, the median sighting error falls from 0.30 to 0.19
degrees. The 0.15 to 0.18 degrees left over is about the size of the finder's own pixel (108 / 320 = 0.34 degrees,
or 0.1 degrees spread evenly over a pixel) plus blur.

**The two errors cancel when only one is corrected.** A person's head trails a moving target, so the target sits off
the middle in the direction it is moving. The lens error then pulls the sighting back, and the head-turn error pushes it
forward. With one corrected, the other shows: the sighting error doubled when only the head turn was corrected. Both
must be corrected together.

## 3. What is left: the tracker's path

| Condition | Sighting (median) | Box now (median) | Ring 1 s ahead (median) |
|---|---|---|---|
| Speck finder | 0.30 | 2.70 | 17.5 |
| Motion finder, both corrected | 0.19 | 1.60 | 8.2 |

(Medians of each flight's median, in degrees.)

The sightings are now accurate to about 0.2 degrees. The box the wearer sees is 1.6 degrees off, and the ring one
second ahead 8 degrees off. That error comes from the tracker drawing a path through the sightings and carrying it
forward: a path fitted over 1.5 seconds lags behind a target that turns. The physical sources measured at each look
explain only a small part of the box's error: a fit of the box's squared error on the squared sources gives R² = 0.05.
The fit also gives the pixel term an impossible weight, because that term is nearly constant and stands in for
everything the sources do not cover. That rules out the sightings as the cause. The tracker's way of following a path
is now the largest source of error, and the next thing to improve.

## What would carry over to the phone

- The motion finder needs the head's turn at the moment each picture was taken. That means keeping a short history of
  the head's turn and knowing the camera's delay.
- It also needs the lens's true width. It can learn both from the pictures themselves, and the phone can keep what it
  learnt.
- The size of the delay, the true lens width and the time a look takes on the phone are all unmeasured until it is
  tried there.

Data and full tables: `D:\bird-tracking-data\analysis2\` on the development PC (`report.md`, `flights.csv`, `looks.csv`).

## 4. A better path-follower, and the standalone tracker

The path-follower was replaced by a Kalman filter (`lead.js`, and the same filter in `birdtrack.js`). It keeps each
target as a centre point with two vectors from it, velocity and acceleration. Its settings were chosen by replaying
recorded flights (`tune.cjs`) on seed 1 only, and then measured on seeds 2 and 3. While on the right target, on the test
flights:

| Path-follower | Box now (median) | Ring 1 s ahead (median) | Box within 3 degrees | Ring within 3 degrees |
|---|---|---|---|---|
| VR Portal's path fit (2.96.0) | 1.24 | 3.73 | 65% | 26% |
| Kalman, centre and vectors | 0.96 | 2.64 | 73% | 38% |

Then three whole trackers were compared on seeds 2 and 3, 48 flights each:

| Tracker | Right sightings | False per 100 looks | Box now (median) | Ring 1 s ahead (median) |
|---|---|---|---|---|
| VR Portal today (speck finder, path fit) | 16.4% (15.3 to 17.6) | 1.4 (1.0 to 1.8) | 1.83 | 24.0 |
| VR Portal with the motion finder, both corrections and the Kalman follower | 34.1% (32.6 to 35.6) | 1.9 (1.5 to 2.4) | 0.48 | 4.8 |
| BirdTrack library, on its own, learning the lens and delay itself | 22.1% (20.8 to 23.5) | 0.0 (0.0 to 0.1) | 0.28 | 3.7 |

The improved tracker finds the most: 21.2 more points of right sightings than today's, flight by flight (95% range
+16.6 to +26.0). The library is the most accurate, and in 48 flights it never followed something that was not there.
It finds fewer, because it waits for 3 sightings before it believes a target. It cannot be compared with the others on
the error-as-an-arrow table: it reports its own smoothed position, not each raw sighting.

## 5. BirdTrack 0.2.0: a finer picture, faint sightings, and still things

These changes followed the first two recommendations in [RESEARCH.md](RESEARCH.md), measured on the same 48 test
flights (seeds 2 and 3):
- the picture is shrunk to 640 values across, not 320;
- faint changes count as sightings, but a target that starts from them must keep a steady path;
- a still dark spot that stays put in the sky while the camera turns starts a target;
- a target that stays at one place in the picture while the camera turns is a mark on the lens.

| | 0.1.0 | 0.2.0 |
|---|---|---|
| Right sightings | 22.1% (20.8 to 23.5) | 27.4% (26.0 to 28.8) |
| False per 100 looks | 0.0 | 0.0 |
| Box error now (median) | 0.28 degrees | 0.15 degrees |
| Ring 1 s ahead (median of flights) | 3.7 degrees | 2.6 degrees |
| Time a look takes, desktop | | 33 ms |

Flight by flight, right sightings rose by 7.4 points, but the 95% range (+0.1 to +15.5) only just clears zero and the
Wilcoxon test does not confirm it (p = 0.17). The gain in accuracy is clear: the box error fell by 0.71 degrees, with a
95% range of 0.35 to 1.15. By target, finds went up for the cross-wing drone (0% to 9%), the larger quadcopter (18% to
28%) and the pigeon (21% to 33%). They went down for the gull (56% to 47%).

Two lessons from the way there:
- **The allowance must be the same angle at every width.** At 640, the first version gave 8 false sightings per 100
  looks. They came from the treeline, because the misalignment allowed when lining pictures up was still one pixel,
  which is half the angle at 640. Allowing two pixels at 640 removed every one of them. Turning off faint sightings or
  still things made no difference to them.
- **A hovering drone needs the head to turn.** In the simulator the person looks straight at the hovering drone and
  barely turns their head, so a thing fixed in the sky cannot be told from a mark on the lens. None of the hovering
  flights found it. In the checks, where the camera turns by 10 degrees, it is found in 17 of 20 looks. In use: look
  around a little.

The cost is the open question. 33 ms a look on the desktop may be 100 ms or more on a phone.

## 6. BirdTrack 0.3.0: matching sightings to targets

This change followed the third recommendation in [RESEARCH.md](RESEARCH.md):
- each target's matching window grows with how far it can have gone since it was last seen: its own speed once known,
  or any plausible speed (up to 40 degrees a second) while it is new;
- a pair is scored by its distance as a share of that window;
- believed targets choose first;
- a target lost in the last 2 seconds takes back a sighting where it should be.

The flaw it fixed was found in the per-flight numbers. A bird circling the person was seen in every look, 0.3 degrees
from the truth, but each sighting started a new target, because a new target's window was 3 degrees and the bird moved
4.6 degrees between looks. No target got past its first sighting.

The same 48 test flights:

| | 0.2.0 | 0.3.0 | VR Portal, improved |
|---|---|---|---|
| Right sightings | 27.4% (26.0 to 28.8) | 45.9% (44.3 to 47.4) | 34.1% (32.6 to 35.6) |
| False per 100 looks | 0.0 | 0.0 | 1.9 |
| Box error now (median) | 0.15 | 0.15 | 0.48 |
| Ring 1 s ahead (median of flights) | 2.6 | 3.2 | 4.8 |

Flight by flight, right sightings rose by 19.9 points over 0.2.0 (95% range +12.2 to +28.4; Wilcoxon p = 2e-9). The
box error did not change. 0.3.0 now finds more than VR Portal's improved tracker, with no false sightings and a third
of its box error. By target, 0.3.0 against the improved tracker:

| Target | 0.3.0 | Improved tracker |
|---|---|---|
| Cross-wing drone | 19% | 2% |
| Small quadcopter | 54% | 42% |
| Larger quadcopter | 52% | 38% |
| Delta wing | 53% | 33% |
| Pigeon | 67% | 62% |
| Crow | 66% | 74% |
| Gull | 63% | 66% |

Along the way, the lens-mark rule of 0.2.0 was found to throw away birds circling the person. A head follows them at a
steady pace, so they stay nearly still in the picture. The rule now needs half a pixel of stillness over 6 sightings with
5 degrees of turning; until then, a target that has not moved at all in the picture waits.

## 7. BirdTrack 0.5.0: an imperfect motion sensor, and the turn put right from the pictures

Every run before this gave the tracker the head's exact turn. A phone's motion sensor is not exact, so the simulator
can now add a realistic error (`?gyro=1`):
- each reading is stamped about 8 ms off its true moment, which is a quarter of a degree while the head turns at 30 degrees
  a second;
- the sensor drifts slowly (a random walk of 0.3 degrees in a second);
- each reading has a little noise (0.05 degrees).

The wearer sees both the room and the box through the same sensor, so a slow drift moves both alike and is no error to
them. The simulator now scores each target where the wearer's sensor puts it. Scoring against the true direction instead
had counted harmless drift as misses and made the error look several times worse than it is.

The change follows the fourth recommendation in [RESEARCH.md](RESEARCH.md). The turn between two pictures is put right
from the pictures themselves: small extra turns, up to about a degree, are tried on the sky's edges, and the one that
lines them up best is used if it is clearly better. A second idea was tried and dropped: steadying the head's turn used
to place each sighting by chaining the corrected turns. It was measured worse on six flights (292 right against 302), and
worse even with an exact sensor.

The same 48 test flights, with the sensor error:

| | 0.4.1 | 0.5.0 |
|---|---|---|
| Right sightings | 54.1% (52.5 to 55.6) | 54.2% (52.6 to 55.7) |
| False per 100 looks | 5.4 (4.7 to 6.2) | 0.8 (0.5 to 1.1) |
| Box error now (median of flights) | 0.40 degrees | 0.35 degrees |
| Ring 1 s ahead (median of flights) | 3.5 degrees | 1.9 degrees |

Flight by flight:
- false sightings fell by 3.4 per 100 looks (95% range 1.9 to 5.0);
- the box and the ring were clearly closer;
- right sightings did not clearly change.

With an exact sensor, 0.5.0 gave the same results as 0.4.0 on every flight. Right sightings were a little higher with
the sensor error (54%) than with an exact sensor (51%). This is not explained; it may come from scoring in the sensor's
frame.

The size of a real phone's error is a guess here; the phone's report will show how often the correction is used
(`bt.turnFix`).
