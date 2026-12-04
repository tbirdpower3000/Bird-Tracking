# Research: how others find and follow tiny things in the sky (December 2026)

A checked review of 2020–2026 work, for improving BirdTrack:
- 104 research agents read 22 sources and pulled out 101 claims;
- 25 of those claims were checked, each by three independent readers;
- 20 held up and 5 were refuted.

Most findings rest on one preprint each, often measured on the authors' own data and in settings unlike ours: fixed
cameras, drone-view footage of the ground, or larger targets. No source shows any of these methods running in a
phone's browser; the phone column below is an engineering judgement from the stated costs.

## What holds up

1. **The approach is the field's standard approach.** Current detectors of small drones from moving cameras all do
   what BirdTrack does: they turn the earlier picture to line up with the new one, take the difference and skip edges.
   They fit the turn from the picture itself (points tracked across the picture, fitted with RANSAC). BirdTrack takes it
   from the motion sensor, which is a valid special case when the camera only turns and the sky is far away. None of
   them models depth. False alarms from trees and poles are left to later filtering by trajectory and by appearance.
   ([MGMD](https://arxiv.org/html/2410.10527v1), [GL-YOMO](https://arxiv.org/html/2411.02582v1),
   [Wang and Zhang](https://arxiv.org/pdf/2605.22605))
2. **Evidence gathered over several frames helps the smallest targets most.**
   - Adding a multi-frame motion detector raised recall from 0.560 to 0.617 ([GL-YOMO](https://arxiv.org/html/2411.02582v1)).
   - Four aligned frames raised average precision from 0.652 to 0.751 ([Rozantsev et al.](https://ar5iv.labs.arxiv.org/html/1411.7715)).
   - Using time cut bird misses by 20–50% for 20–79 px birds ([Yoshihashi et al.](https://arxiv.org/pdf/2105.08253)).
3. **A cheap stand-in for track-before-detect.** Each pixel's change is accumulated between a front and a rear time
   window, and only straight-ish trajectories are kept. The reported results: 94–99% found with no false alarms, at a
   cost of a few additions per pixel ([TESS](https://arxiv.org/html/2405.09054v1)). It assumes near-straight paths, so it
   would need a hover allowance.
4. **Full particle-filter track-before-detect is too costly for a phone** without a GPU. In one simulation, 100
   particles never found the target and 100,000 were needed ([Tang et al.](https://link.springer.com/content/pdf/10.1186/1687-1499-2013-38.pdf)).
5. **Nearest-neighbour matching breaks in clutter.**
   - With 10 clutter points, a Kalman filter with nearest matching lost the track (477 px error); JPDA held it at 4 px.
     Real flights showed about a 2x gain, not 10x ([Ge et al.](https://arxiv.org/pdf/2207.08301)).
   - JPDA with a hover/cruise/evasive model set cut identity switches by 64% ([Khosravi et al.](https://arxiv.org/html/2603.11586v1)).
6. **Cheap matching changes help tiny, agile birds.** Wider gates, a centre-distance cost and a smoothed heading took a
   challenge score from 44.2 to 55.2 ([YOLOv8-SMOT](https://arxiv.org/html/2507.12087v2)).
7. **Local optical flow helps.** Seeding each target's prediction with optical flow around it improved matching of
   small, fast objects ([FOLT](https://arxiv.org/pdf/2308.07207)).

## Not answered

The review did not settle two questions:
- how well drones can be told from birds by motion alone (wingbeat flicker, smoothness, hovering, speed);
- what won the Drone-vs-Bird and Anti-UAV challenges.

Both need their own research.

## Ranked changes for BirdTrack

| # | Change | Aimed at | In a phone's browser |
|---|---|---|---|
| 1 | Evidence over several frames on the steadied 320 px sky (front and rear time windows per pixel), with targets confirmed by a consistent trajectory | targets under 4 px; the share found | yes (a few additions a pixel; WebGL or a 320 px loop) |
| 2 | A reference picture from further back, or a slow background, plus a hover model beside the moving ones (IMM) | hovering drones | yes |
| 3 | Matching: wider gates scaled to speed, a centre-distance cost and a smoothed heading; then JPDA among nearby targets | clutter, crossing targets, false locks | yes (few targets) |
| 4 | A small image-based correction of the turn (a grid of tracked points) where clouds or edges show misalignment | leftover motion-sensor error | yes, if kept small |
| 5 | Particle-filter track-before-detect only in small crops round uncertain targets | the faintest targets | doubtful |

Each change can be measured with the simulator and `analyse.py` before it is kept, as the earlier changes were.
