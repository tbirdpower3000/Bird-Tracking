# Bird tracking

A simulator for testing how well a phone can spot and follow birds and small drones in the sky, built to develop the
Bird tracker in [VR Portal](https://github.com/tbirdpower3000/VR-Portal).

Open it: https://tbirdpower3000.github.io/bird-tracking/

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
- `index.html`: the simulator.
- `sim-drone.json` and `summarise.cjs`: running every flight by script and turning the results into tables.

Page options:

- `?sky=deep`: a deep blue sky.
- `?speckw=160`: the drone finder as it was before VR Portal 2.96.0.
- `?engine=local`: use a VR-Portal folder beside this one.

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

## Licence

Apache 2.0, as VR Portal.
