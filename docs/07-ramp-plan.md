# Ramp plan

Status: the owner asked for everything (A and B). A (tilted floor, up to 20°, all robots) is built. B (ramp and platform) is built.

## What a child should learn

The question in `docs/03-app-plan.md` is: **can it climb, and can it stop going down?**

- A heavy robot may not get up a slope that an empty one manages.
- Going downhill, it takes longer to stop. On a wet or soapy slope it may not stop at all.
- A tall load can tip on a slope that is safe on a flat floor.
- At home: measure a slope as rise ÷ length along the ground, using a book as a ramp.

## Our robots on a slope

Calculated from the current part data (design values, not measured from real robots). Dry floor, standing start.

| Robot | Weight | Steepest it can climb | Tips when standing on |
|---|---|---|---|
| Kitchen, 2 kg load | 9.5 kg | about 19° | 51° |
| Library, wide load | 13.5 kg | about 13° | 61° |
| Hospital, tall load | 17.5 kg | about 10° | 13° |
| Workshop robot | 0.5 kg | about 59° on motor power, but grip stops it at 35° | 55° |

Grip alone holds a robot up to about 35° when dry, 17° when wet, and 6° when soapy or icy. So a slope of 5° to 20° already gives different results for different robots and floors.

## Two ways to build it

| | A. Tilt the whole floor | B. A ramp in the room |
|---|---|---|
| What you see | The room leans by the angle you choose, in one direction | A wedge up to a raised platform |
| Physics | Gravity acts partly along the floor. Exact for a straight slope | Also needs height, the change from flat to slope, edges to fall off, and a sensor that sees the ramp |
| Teaches climbing, stopping and tipping | Yes | Yes, plus arriving at the top and driving over edges |
| Size | Medium | Large |

**Recommendation: A first, B later.** A answers the "climb and stop" question with far less risk of teaching wrong physics.

## What A involves

1. A setting on Place: **Floor slope**, 0° to 20°, and which way is downhill.
2. Physics: gravity pulls along the slope, grip is reduced to match, and the tipping check takes the slope into account.
3. Both kinds of robot: check that climbing, rolling back and holding still are right. For workshop robots, whether the motors hold a stopped robot on a slope needs checking first.
4. Results in plain words: "could not climb", "rolled back", "could not stop going downhill".
5. Screens: Place, Predict and Run show the tilt.
6. Flat rooms keep giving exactly the same results as today.

## Decisions needed

1. Start with A (tilted floor), or go straight to B (a real ramp)?
2. Is 20° the right steepest slope? The limit keeps it to slopes a child can try safely with a book.
3. Include workshop robots in the first version, or ready-made robots only?
