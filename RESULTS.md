# Results, run by run

Every test run of the simulator kept with `python track.py add`, in order, and the change from the run before it, measured flight by flight on the flights both share. A change is called better or worse only when its 95% range lies wholly on one side of zero. All from the desktop simulator, not a phone. Raw runs: `D:\bird-tracking-data`.

## Every run

| Run | Added | Flights (seeds) | Right sightings | False per 100 looks | Box error (median of flights, deg) | Ring 1 s ahead (median of flights, deg) | A look on the desktop (ms) |
|---|---|---|---|---|---|---|---|
| VR Portal 2.96.0 tracker | 2026-12-04 | 48 (2,3) | 16.4% (15.3 to 17.6) | 1.4 (1.0 to 1.8) | 3.70 | 24.0 | 8 |
| VR Portal tracker, improved | 2026-12-04 | 48 (2,3) | 34.1% (32.6 to 35.6) | 1.9 (1.5 to 2.4) | 0.80 | 4.8 | 10 |
| BirdTrack 0.1.0 | 2026-12-04 | 48 (2,3) | 22.1% (20.8 to 23.5) | 0.0 (0.0 to 0.1) | 0.50 | 3.7 | - |
| BirdTrack 0.2.0 (first try) | 2026-12-04 | 48 (2,3) | 29.1% (27.6 to 30.5) | 8.0 (7.1 to 8.9) | 0.60 | 6.8 | 26 |
| BirdTrack 0.2.0 | 2026-12-04 | 48 (2,3) | 27.4% (26.0 to 28.8) | 0.0 (0.0 to 0.1) | 0.20 | 2.6 | 33 |
| BirdTrack 0.3.0 | 2026-12-04 | 48 (2,3) | 45.9% (44.3 to 47.4) | 0.0 (0.0 to 0.1) | 0.25 | 2.9 | 33 |
| BirdTrack 0.4.0, motion only | 2026-12-04 | 48 (2,3) | 45.9% (44.3 to 47.4) | 0.0 (0.0 to 0.1) | 0.25 | 2.9 | 34 |
| BirdTrack 0.4.0, motion + spots | 2026-12-04 | 48 (2,3) | 51.3% (49.7 to 52.9) | 0.1 (0.0 to 0.3) | 0.20 | 1.9 | 34 |
| BirdTrack 0.4.0, motion + spots + recogniser | 2026-12-04 | 48 (2,3) | 51.8% (50.2 to 53.4) | 0.4 (0.2 to 0.6) | 0.20 | 2.1 | 22 |
| VR Portal 2.97.0 tracker | 2026-12-04 | 48 (2,3) | 48.7% (47.1 to 50.4) | 0.1 (0.0 to 0.3) | 0.20 | 2.2 | - |
| BirdTrack 0.4.1, sensor error | 2026-12-05 | 48 (2,3) | 54.1% (52.5 to 55.6) | 5.4 (4.7 to 6.2) | 0.40 | 3.5 | 33 |
| BirdTrack 0.5.0, sensor error | 2026-12-05 | 48 (2,3) | 54.2% (52.6 to 55.7) | 0.8 (0.5 to 1.1) | 0.35 | 1.9 | 34 |
| BirdTrack 0.5.0 | 2026-12-05 | 48 (2,3) | 51.3% (49.7 to 52.9) | 0.1 (0.0 to 0.3) | 0.20 | 1.9 | 34 |
| VR Portal 2.99.3 tracker | 2026-12-05 | 48 (2,3) | 47.9% (46.0 to 49.7) | 0.2 (0.1 to 0.4) | 0.20 | 2.6 | - |

## Change from the run before

| Run | Against | Flights paired | Right sightings, points | False per 100 | Box error, deg | Ring, deg |
|---|---|---|---|---|---|---|
| VR Portal tracker, improved | VR Portal 2.96.0 tracker | 48 | better: +21.19 (+16.68 to +25.97) | no clear change: +0.05 (-0.82 to +0.86) | better: -9.47 (-13.61 to -5.57) | better: -16.22 (-20.35 to -12.16) |
| BirdTrack 0.1.0 | VR Portal tracker, improved | 48 | worse: -16.14 (-23.35 to -10.23) | better: -1.54 (-2.16 to -0.98) | no clear change: -0.93 (-2.70 to +0.27) | no clear change: +2.67 (-1.25 to +6.79) |
| BirdTrack 0.2.0 (first try) | BirdTrack 0.1.0 | 48 | better: +8.60 (+1.29 to +16.45) | worse: +6.92 (+5.19 to +8.78) | worse: +7.68 (+3.73 to +12.02) | no clear change: +2.31 (-2.03 to +7.04) |
| BirdTrack 0.2.0 | BirdTrack 0.2.0 (first try) | 48 | no clear change: -1.22 (-3.20 to +0.65) | better: -6.92 (-8.78 to -5.19) | better: -6.67 (-10.72 to -3.20) | better: -4.47 (-8.22 to -1.34) |
| BirdTrack 0.3.0 | BirdTrack 0.2.0 | 48 | better: +19.90 (+12.09 to +28.88) | no clear change: +0.00 (+0.00 to +0.00) | no clear change: +0.09 (-0.01 to +0.22) | no clear change: +0.18 (-0.82 to +1.25) |
| BirdTrack 0.4.0, motion only | BirdTrack 0.3.0 | 48 | no clear change: +0.00 (+0.00 to +0.00) | no clear change: +0.00 (+0.00 to +0.00) | no clear change: +0.00 (+0.00 to +0.00) | no clear change: +0.00 (+0.00 to +0.00) |
| BirdTrack 0.4.0, motion + spots | BirdTrack 0.4.0, motion only | 48 | better: +5.69 (+3.05 to +8.65) | no clear change: +0.17 (+0.00 to +0.50) | better: -0.15 (-0.27 to -0.05) | better: -2.82 (-5.21 to -0.92) |
| BirdTrack 0.4.0, motion + spots + recogniser | BirdTrack 0.4.0, motion + spots | 48 | better: +0.75 (+0.16 to +1.51) | no clear change: +0.02 (-0.41 to +0.35) | worse: +0.01 (+0.00 to +0.03) | worse: +0.25 (+0.02 to +0.55) |
| VR Portal 2.97.0 tracker | BirdTrack 0.4.0, motion + spots + recogniser | 48 | worse: -1.44 (-2.60 to -0.30) | no clear change: -0.07 (-0.33 to +0.18) | no clear change: -0.05 (-0.11 to +0.00) | no clear change: -0.22 (-0.80 to +0.24) |
| BirdTrack 0.4.1, sensor error | VR Portal 2.97.0 tracker | 48 | no clear change: +4.49 (-1.60 to +11.78) | worse: +4.09 (+2.60 to +5.77) | worse: +8.34 (+3.38 to +13.75) | worse: +7.18 (+2.52 to +13.01) |
| BirdTrack 0.5.0, sensor error | BirdTrack 0.4.1, sensor error | 48 | no clear change: +0.28 (-1.11 to +1.59) | better: -3.35 (-4.99 to -1.92) | better: -7.47 (-12.77 to -2.96) | better: -6.03 (-11.51 to -1.78) |
| BirdTrack 0.5.0 | BirdTrack 0.5.0, sensor error | 48 | no clear change: -4.08 (-11.13 to +1.54) | better: -0.68 (-1.22 to -0.17) | better: -0.16 (-0.25 to -0.07) | no clear change: -0.61 (-1.44 to +0.49) |
| VR Portal 2.99.3 tracker | BirdTrack 0.5.0 | 48 | no clear change: -0.83 (-3.07 to +1.48) | no clear change: +0.03 (-0.32 to +0.35) | worse: +0.04 (+0.01 to +0.08) | no clear change: +0.47 (-0.06 to +1.03) |

## Right sightings by target

| Run | crow | gull | lancet | mavic | mini | pigeon | shahed |
|---|---|---|---|---|---|---|---|
| VR Portal 2.96.0 tracker | 60% | 45% | 0% | 6% | 6% | 37% | 16% |
| VR Portal tracker, improved | 74% | 66% | 2% | 38% | 42% | 62% | 33% |
| BirdTrack 0.1.0 | 46% | 56% | 0% | 18% | 28% | 21% | 29% |
| BirdTrack 0.2.0 (first try) | 53% | 48% | 11% | 29% | 29% | 31% | 37% |
| BirdTrack 0.2.0 | 45% | 47% | 9% | 28% | 30% | 33% | 34% |
| BirdTrack 0.3.0 | 66% | 63% | 19% | 52% | 54% | 66% | 53% |
| BirdTrack 0.4.0, motion only | 66% | 63% | 19% | 52% | 54% | 66% | 53% |
| BirdTrack 0.4.0, motion + spots | 80% | 71% | 22% | 60% | 57% | 68% | 59% |
| BirdTrack 0.4.0, motion + spots + recogniser | 81% | 71% | 22% | 62% | 58% | 68% | 59% |
| VR Portal 2.97.0 tracker | 78% | 66% | 20% | 57% | 54% | 67% | 59% |
| BirdTrack 0.4.1, sensor error | 77% | 69% | 17% | 81% | 73% | 62% | 60% |
| BirdTrack 0.5.0, sensor error | 79% | 68% | 18% | 78% | 75% | 64% | 59% |
| BirdTrack 0.5.0 | 80% | 71% | 22% | 60% | 57% | 68% | 59% |
| VR Portal 2.99.3 tracker | 78% | 71% | 19% | 51% | 50% | 68% | 60% |

## What each run changed

- **VR Portal 2.96.0 tracker**: VR Portal's Bird tracker as on the site: speck finder, path fit, told 100 degrees, head turn at the moment of looking.
- **VR Portal tracker, improved**: Motion finder (learning the lens and delay), head turn and time at the picture's moment, the true lens width, the Kalman follower.
- **BirdTrack 0.1.0**: The standalone library: motion finder at 320, Kalman follower, self-calibration, believed after 3 sightings.
- **BirdTrack 0.2.0 (first try)**: Picture at 640, faint sightings, still things, lens-mark rule; lining-up allowance left at one pixel (half the angle): treeline false sightings.
- **BirdTrack 0.2.0**: The lining-up allowance kept at the same angle (two pixels at 640).
- **BirdTrack 0.3.0**: Matching windows scaled to speed (40 deg/s while new), scored as a share of the window, believed targets first, lost targets taken back; lens-mark rule made stricter.
- **BirdTrack 0.4.0, motion only**: 0.4.0 with the spot finder off (the methods of 0.3.0).
- **BirdTrack 0.4.0, motion + spots**: The motion finder and the spot finder at once, sightings merged; a spot-only target believed once it has moved 1 degree.
- **BirdTrack 0.4.0, motion + spots + recogniser**: Also the phone's object recogniser (MediaPipe EfficientDet-Lite0), its boxes given as an outside method with their names.
- **VR Portal 2.97.0 tracker**: VR Portal's Bird tracker with Follow: drones using BirdTrack 0.4.1 inside the engine (head turn, view and drawing as the home gives them).
- **BirdTrack 0.4.1, sensor error**: 0.4.1's methods (correction off) with a realistic motion-sensor error (?gyro=1: readings stamped about 8 ms off, a slow drift, a little noise), scored as the wearer sees it.
- **BirdTrack 0.5.0, sensor error**: The same error, with the turn between pictures put right from the pictures (refine).
- **BirdTrack 0.5.0**: 0.5.0 with an exact sensor, as the earlier runs.
- **VR Portal 2.99.3 tracker**: VR Portal's Bird tracker with BirdTrack 0.5.0 inside the engine (exact sensor, as the simulator gives VR Portal its head).
