# Engine contract

How the screens (`src/ui/`, `src/scene3d/`) and the engine (`src/engine/`) talk to each other. See the [architecture](06-architecture-and-roadmap.md).

**Status: version 0.2 (3D and wiring), proposed by Claude on 1 January 2027, waiting for Antigravity's agreement.** The engine already works this way. Neither side changes it alone. Version 0.1, for the old `app/` folder, was agreed the same day; section 10 lists what changed.

Every shape below is a type in `src/engine/types.ts`. If this page and the types differ, the types are right.

## 1. Ground rules

- Units are metres, kilograms, seconds and radians. `x` points right, `y` points **up**, and angles grow anticlockwise. Flat drawings with `y` pointing down must flip it.
- **Height is `z`, and it points up.** The floor is `z = 0`. Three.js has `y` up, so the screens convert: engine position `(x, y, z)` becomes Three.js `(x, z, -y)`, and engine rotation `(qx, qy, qz, qw)` becomes Three.js `(qx, qz, -qy, qw)`.
- A box or surface patch is `{ x, y, w, h }`, where `x, y` is its **lower-left** corner. A robot's `x, y` is the centre of its chassis.
- The engine never returns sentences. It returns a `code` and `params`. The screens hold all the words.
- The engine knows no place names and never touches the page.
- It is TypeScript and uses one package, Rapier, which must load before the first run (`initEngine`).

## 2. What to import

From `src/engine/index.ts`, which also exports all the types:

| Function | Use it for | Returns |
|---|---|---|
| `initEngine()` | Loading the physics. Wait for it once before `runScene`. The worker does this itself | Promise |
| `openSceneText(text, catalogue)` | **Anything from a link or file** | `{ ok, scene, issues }` |
| `validateScene(scene, catalogue)` | A scene that is already an object | `{ ok, issues }` |
| `checkScene(scene, catalogue)` | Live checks in the builders, before a run | `{ ok, issues, warnings, robot }` |
| `checkWiring(scene, catalogue)` | The "Switch on" step | `{ ready, faults }`, section 6 |
| `runScene(scene, catalogue)` | A run | Section 5 |
| `sceneFingerprint(scene)` | Identifying a creation | Text |
| `isWired(robot)`, `listPins(robot, workshop)` | Telling the two kinds of robot apart; every pin a robot has | True or false; `{ 'part.pin': details }` |
| `LIMITS`, `ENGINE_VERSION`, `SCENE_VERSION` | Slider ranges and the save format | Constants |

`LIMITS` ranges are `{ min, max }`: `placeSize`, `timeLimit`, `minGap`, `gravity`, `grip`, `speed`, `sensorDist`, and `load.mass`, `.length`, `.width`, `.height`, `.base` and `.forward`. `boxes`, `surfaces`, `rules`, `wires` and `textBytes` are plain maximums.

Data comes from `src/parts/`: `catalogue` (catalogue.ts), `starters` (places.ts), and `workshop`, `wiringGuide` and `workshopStarters` (workshop.ts). Copy a starter with `structuredClone` before changing it.

**Worker:** `new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' })`. Send `{ id, scene, catalogue }`; receive `{ id, output }` or `{ id, error }`. A run stops at the scene's time limit, 120 simulated seconds at most. As a second guard, the screens should end a worker that has not answered within **30 seconds**, and show that it is working after about 1 second. The slowest scene we tried took 1 to 2 seconds in Chrome, Edge and WebKit, and 7.5 in Firefox, on a PC.

## 3. Scene format

Version 1 is a ready-made robot, below. Version 2 is a robot with wires, in section 6. Everything else is the same. `SCENE_VERSION` is the newest version the engine can open, **not the number to save**: keep the scene's own `v`. A ready-made robot saved with `v: 2` is refused.

```json
{
  "format": "rf-scene", "v": 1, "engine": "0.2.0", "seed": 1, "mode": "run",
  "label": { "words": [0, 0], "number": 0, "picture": 1 },
  "robot": {
    "body": "wheels", "chassis": "small", "wheels": "standard", "motor": "standard",
    "battery": "standard", "sensors": ["distance"],
    "load": { "mass": 2, "length": 0.2, "width": 0.2, "height": 0.25, "base": 0, "forward": 0 }
  },
  "place": {
    "pack": "kitchen", "gravity": 9.81, "surface": "dry", "w": 5, "h": 4,
    "boxes": [{ "x": 4, "y": 1.2, "w": 0.8, "h": 1.6, "kind": "table" }],
    "surfaces": [{ "x": 2.8, "y": 1, "w": 1.2, "h": 2, "kind": "soapy" }],
    "people": [],
    "start": { "x": 0.8, "y": 2, "dir": 0 },
    "goal": { "x": 3.7, "y": 2, "r": 0.2 }
  },
  "rules": [
    { "when": { "type": "near", "dir": "front", "dist": 0.3 }, "do": { "type": "stop" } },
    { "when": { "type": "atGoal" }, "do": { "type": "stop" } },
    { "when": { "type": "otherwise" }, "do": { "type": "goToGoal", "speed": 1 } }
  ],
  "pass": { "timeLimit": 60, "minGap": 0 }
}
```

- Every field is required and unknown fields are refused. `load` may be `null`; `sensors` may be empty.
- `load.base` is the height of its underside above the deck. `load.forward` moves it towards the front. Its weight is treated as evenly spread.
- **A measured surface** uses `"kind": "measured"` and its own `"grip"`. Other kinds take their grip from the catalogue. Where patches overlap, the later one is on top.
- `pack` and `kind` on a box are only for pictures. An unknown name must show a plain default picture.
- `mode` is `run`, or `challenge` with an empty `rules` list.
- **Obstacles are as tall as a room for now.** Boxes have no height yet, so nothing can pass over them.
- `people` must be empty until phase 3.
- **Older scenes:** the engine still runs them. When `scene.engine` differs from `ENGINE_VERSION`, the screens must say the result may differ. Raise `ENGINE_VERSION` whenever the physics **or the catalogue values** change, because the fingerprints do not record either.

| Cards now | Options |
|---|---|
| When | `near` (`dir`: `front`, `left`, `right`; `dist`), `atGoal`, `otherwise` (always last) |
| Do | `stop`, `goToGoal` (`speed`), `forward` (`speed`) |

## 4. Before a run

`issues` stop a run. `warnings` do not. An issue is `{ code, path, params }`, where `path` names the field, such as `place.boxes[2].w`. Unusual characters in unknown names are replaced with `?`, but the screens must still treat every value from a scene as plain text, never as HTML.

| Issue | Meaning |
|---|---|
| `NOT_READABLE`, `NOT_A_SCENE`, `TOO_BIG` | Not a usable scene file |
| `NEEDS_NEWER_APP`, `UNKNOWN_VERSION` | Made with another version |
| `MISSING`, `UNKNOWN_FIELD`, `WRONG_TYPE`, `OUT_OF_RANGE`, `TOO_MANY`, `UNKNOWN_VALUE`, `UNKNOWN_PART`, `UNKNOWN_CARD` | A field is wrong |
| `OTHERWISE_MUST_BE_LAST`, `NO_RULES`, `CHALLENGE_HAS_RULES` | The rule list is wrong |
| `NOT_SUPPORTED_YET` | A later phase |
| `UNKNOWN_PIN`, `WIRE_TO_ITSELF`, `WIRE_TWICE` | A wire is wrong |
| `START_IS_BLOCKED` | The robot starts on top of something |

| Warning | Meaning |
|---|---|
| `LIFTS_WHEN_BRAKING` | Hard braking lifts the back wheels. It **may** tip, or settle back. Say "may" |
| `FALLS_OVER_STANDING` | The load is too far forward or back |
| `NEVER_REACHED`, `NEEDS_SENSOR`, `FASTER_THAN_ROBOT` | Card number in `rule` |
| `NEVER_MOVES`, `NEVER_STOPS` | The whole rule list. "Go to the goal" counts as able to stop |

`checkScene` also returns `robot`: `mass`, `balanceHeight`, `balanceForward`, `topSpeed`, `maxDrive`, `maxBrake`, `width`, `front`, `back`, `blocks` (3D boxes to draw: `part`, `length`, `width`, `height`, `forward`, and `z` of the middle), `support` and `tipLimits`.

## 5. What a run returns

`{ ok: false, issues }`, or:

```text
ok, engine, warnings
frames[]      t, x, y, z, qx, qy, qz, qw, dir, speed, rule, surface,
              sensors { front, left, right } or null, sliding,
              battery (volts), chipOn, motors { left, right }
result        passed, outcome, stop { x, y, dir }, durationS, closestM, goalDistanceM, cause
ghost         null, or { belief, frames[], result }
fingerprints  scene, run
```

- `x, y, z` is the middle of the chassis **at floor level**, not its centre. `qx, qy, qz, qw` is the full 3D rotation; `dir` is only the heading. When wheels lift, `z` changes too. A standing robot sits about 1 mm below zero, which is normal for the physics.
- Without wires, `battery`, `chipOn` and `motors` are `null`. When a wired robot `did_not_start`, `battery` is `null`, `chipOn` is false and `motors` are 0.
- `motors` is the power each motor receives, from -1 (full speed back) to 1.
- There are **20 frames a second**, plus one at the end. Draw smoothly between them. `rule` is the card number, from 0.
- A ghost run can be longer or shorter than the real one. Hold its last frame.
- `outcome` is `passed`, `hit`, `tipped`, `stopped_outside_goal`, `too_close`, `out_of_time`, `did_not_start` or `kept_restarting`. The last two need wires.
- `belief` is `brakes-always-work` or `load-height-does-not-matter`. A ghost never tips over. It can also appear on a run that **passed**. There is none when the robot falls over `standing`, because the load's position causes that, not its height.
- A run ends after the robot has been still for one second. A robot that tips is shown falling, for up to 1.5 seconds. While falling it passes through obstacles.

### Main cause

`cause` is `null` after a pass. Otherwise it is `{ code, params, fix }`, where `fix` is the screen to open: `rules`, `robot`, `place` or `wiring`.

| Code | Main numbers in `params` |
|---|---|
| `SLID_TOO_FAR` | `brakingSpeedMs`, `gapM` (space when braking began), `neededM` (full stopping distance from that point), `grip` (where it hit) |
| `BRAKED_TOO_LATE` | `brakingSpeedMs`, `gapM` |
| `DID_NOT_STOP` | `speedMs`, `rule`. Also used when a stop card exists but there was no time for it to act |
| `DOES_NOT_FIT` | `openingM`, `robotWidthM`, `chassisWidthM`, `part` (`load` or `chassis`) |
| `CLIPPED_THE_SIDE` | `openingM`, `robotWidthM`. It would fit, but was off line |
| `TIPPED_OVER` | `during` (`braking`, `startingUp`, `turning`, `standing`), `neededMs2`, `tipsAtMs2`, `balanceHeightM` |
| `LEANED_INTO_IT` | The same numbers as `TIPPED_OVER`, plus `hit` and `boxIndex`. It had room, but its tall load leaned into something |
| `STOPPED_OUTSIDE_GOAL` | `goalDistanceM`, `rule` |
| `TOO_CLOSE` | `closestM`, `minGapM` |
| `OUT_OF_TIME` | `timeLimitS`, `goalDistanceM` |

`gapM` is `null` if the robot has no sensor. When `during` is `standing`, there are no `neededMs2` or `tipsAtMs2`.

## 6. Robots with wires (scene version 2)

The robot drives **through the user's wires**. Parts come from `catalogue.workshop`, never from the version 1 lists.

```json
"robot": {
  "body": "wheels", "chassis": "mini", "wheels": "mini", "motor": "gear", "battery": "aaFresh",
  "board": "basic", "driver": "dual", "sensors": ["echo"], "load": null,
  "wires": [["battery.plus", "chip.power"], ["battery.minus", "chip.gnd"]]
}
```

- **A wire joins two pins**, in either order. A pin can have several wires. At most 40 wires.
- **Pins** are listed in each part's `pins`, and are named with these prefixes: `battery`, `chip`, `driver`, `motorLeft`, `motorRight`, `sensor`.
- **The program's pins are fixed for now:** `p1` left forward, `p2` left back, `p3` right forward, `p4` right back, `p5` trigger, `p6` echo. They are in the board's `program`.
- **`wiringGuide`** is a full, correct set of 16 wires in a good order for a guide.
- **`workshopStarters`:** `empty`, `halfWired` (8 wires left to do) and `findTheFault` (left motor wires swapped).

### Checking and running

- `checkWiring` returns `faults`, most important first: `{ code, params, stopsRun }`. `ready` is false when a fault stops the robot from starting.
- **Do not show `checkWiring` results while the user is wiring.** They give the answer away. Use them after "Switch on", or in a guided level. `checkScene` warnings are safe to show; they never mention wiring.
- A robot that is not ready can still be run. The outcome is `did_not_start`, with one frame.
- **A wiring fault is blamed only if it changed the result.** The engine repeats the run with correct wiring to find out. A passed run can therefore still have faults.
- When the cause is a wire or the battery, there is no ghost.

| Cause | `params` | Meaning |
|---|---|---|
| `SHORT_CIRCUIT` | | Battery plus and minus are joined |
| `POWER_BACKWARDS` | `part` (`battery`, `chip`, `driver`, `sensor`), `voltageV` | Plus and minus are swapped |
| `TOO_MUCH_VOLTAGE` | `part`, `pin`, `givenV`, `maxV` | The pin would be damaged. For the sensor, the robot still runs, without it |
| `MOTOR_ON_CHIP` | `motor`, `pin`, `neededA`, `maxA` | A motor needs more current than a chip pin can give |
| `OUTPUTS_JOINED` | `pins` (two) | Two pins push against each other |
| `MISSING_POWER`, `MISSING_GROUND` | `part` (`chip`, `driver`) | No plus, or no shared ground |
| `MOTOR_BACKWARDS` | `motor` | It turns the wrong way |
| `MOTOR_NOT_CONNECTED` | `motor`, `pin` | An end of the motor goes nowhere |
| `SIGNAL_NOT_CONNECTED` | `motor`, `pin` | The chip pin does not reach this motor |
| `MOTOR_ON_WRONG_SIDE`, `MOTOR_SIGNALS_MIXED` | `motor` | It obeys the other side's signals, or a mixture |
| `MOTOR_BYPASSES_DRIVER`, `MOTOR_ENDS_JOINED` | `motor` | It is wired to the battery, or to itself |
| `SENSOR_NOT_CONNECTED` | `pin` | The sensor pin that is missing its wire |
| `BATTERY_TOO_WEAK` | `lowestV`, `neededV`, `currentA`, `restarts` | The chip restarted three times. `fix` is `robot` |

`motor` is `left`, `right` or `both`. With `both`, `pin` is the left one. The first six rows always stop the run, except `TOO_MUCH_VOLTAGE` on the sensor.

**What is simplified, and must be said on screen:** connections, voltage, current and direction only. Never tell a user that a real circuit is safe.

## 7. What the three starters do

| Starter | Cause | Ghost | One fix that passes |
|---|---|---|---|
| `kitchen` | `SLID_TOO_FAR`, needs 0.51 m | `brakes-always-work`, passes | Speed 1 → 0.6 |
| `hospital` | `TIPPED_OVER` while braking | `load-height-does-not-matter`, passes | `load.base` 0.7 → 0.1 |
| `library` | `DOES_NOT_FIT`, 0.64 m robot, 0.60 m opening | None | `load.width` 0.64 → 0.5 |

## 8. Choices to know about

- **Rapier does weight, rocking, falling and touching.** The push and grip of the wheels come from our own model, so that wires, motors and surfaces decide how the robot drives. The robot stands on four smooth feet where its wheels meet the floor.
- **Tipping forwards and backwards was checked against a separate calculation** (`tipping.test.ts`). Tipping sideways was not. Lifting a wheel no longer means tipping: the robot often settles back.
- **Collisions use the real boxes** of the chassis and load, not a circle. A circle made a 50 cm wide robot too big for a 60 cm gap.
- **The distance sensor is one narrow beam** in each direction. It can miss things to the side of the beam, which is why the library robot does not see the shelves.
- **Part, load and most surface values are design choices**, not measurements. Each one in the catalogue says so in `source`.
- **`seed` has no effect yet.** It is saved now so that sensor noise can use it later.

## 9. Still to agree

1. The compact form for links (phase 1c).
2. What a place pack needs for its pictures and names, so a new pack needs no screen changes.
3. Heights for boxes, and slopes.

## 10. Changes from version 0.1

- Frames have 3D positions and rotations, and new fields for battery, chip and motors.
- `initEngine` must finish before `runScene`.
- `TIPS_WHEN_BRAKING` is now `LIFTS_WHEN_BRAKING`.
- New: scene version 2, `checkWiring`, two outcomes, the cause `LEANED_INTO_IT`, and the wiring causes.
- The tall-load starter's load is 15 cm higher, so that it clearly tips in 3D.
- `ENGINE_VERSION` is `0.2.0`. Scenes saved by the old app still open, and the result may differ.

## 11. Checking it

Run `npm test`. To check a browser, run `npm run dev` and open `/src/tests/engine/device.html`; it says SAME or DIFFERENT. On 1 January 2027, Chrome, Edge, Firefox and WebKit on one Windows computer all said SAME for 80 scenes. Chrome took about 3 seconds and Firefox about 15. Real phones are not tested.

## W2: chip and code (added 1 January 2027)

| Call | When | Returns |
|---|---|---|
| `makeProgram(scene.rules)` | The "Program" view | `ProgramLine[]`: `{ text, rule }`. Highlight the lines whose `rule` equals `frame.rule` |
| `installProgram(scene, catalogue)` | The "Install" button | `{ ok, faults }` |

- The code is for reading only. It cannot be edited yet.
- `installProgram` fails when the chip has no working power (same codes as `checkWiring`), or a card uses a sensor that cannot answer: a sensor wiring code, or `NEEDS_SENSOR` with `dir`.
- Like `checkWiring`, show its faults only after the user asks (here: Install).
- Neither call changes a run.

## W3: parts and assembly (added 1 January 2027)

| Call | Returns |
|---|---|
| `listParts(catalogue)` | `{ slot, choices: { id, massKg }[] }[]` |
| `missingParts(assembly)` | Slots still to choose. The sensor is optional |
| `assemblyOf(robot)` | The choices of an existing workshop robot |
| `assembleScene(scene, assembly, catalogue)` | A version 2 scene with that robot, or `null` while parts are missing. Keeps wires whose pins remain |

- New choices: chassis `medium`, wheels `large`, motor `gearFast` (all design values).
- Not included yet: where a part sits on the body (needs a new scene version), and a larger battery pack (the motors are rated for 6 V and over-voltage on a motor is not modelled).

## Place editor changes (added 1 January 2027)

- `LIMITS.timeLimit.max` is 180 (was 120).
- `place.start.speed` is optional (0 to 3 m/s): how fast the robot is already rolling when the run starts. It is left out when 0, so older scenes keep their fingerprints. A robot whose circuit is not ready does not move.
- Obstacle kinds in use: `table`, `shelf`, `door`, `box`, `chair`, `cone`, `wall`, `gate`. All collide as solid rectangles.
- A box may have `angle` (radians, anticlockwise about its middle), left out when 0. Its `x, y` is the corner before turning, so only the middle must be inside the room. Floor patches do not turn.
- `place.slope` is optional: `{ deg: 1..20, dir }`, `dir` pointing downhill. Positions and frames stay floor positions; screens tilt the picture. New causes: `COULD_NOT_CLIMB`, `COULD_NOT_HOLD`. Other causes on a slope carry `slopeDeg`.
- `place.terrain` is optional: up to 6 of `{ x, y, w, h, kind: 'ramp'|'platform', rise, dir? }` (ramp `dir` is the way it climbs, a quarter turn; at most 20 degrees). Not together with `slope`. Frames stay on the floor plan: screens add height with `heightAt`. New outcome `fell`, hit type `edge`, causes `FELL_OFF_EDGE`, `HIT_RAMP_SIDE`.

## Moved parts

A robot may carry `mounts`: where a part's middle is (`forward`, `left`, metres from the middle of the chassis) and an optional `turn` in quarter turns, anticlockwise. Movable parts: `battery`, `board`, `driver`, `sensor`; a ready-made robot has only `battery` and `sensor`. Chassis, wheels and motors are fixed. Only moved parts are stored, so older scenes and their fingerprints are unchanged.

- **Balance:** each moved weight shifts the balance point from where it was assembled, forward or back and sideways (`balanceForward`, `balanceLeft`). That changes the tipping limits.
- **Sensor:** it looks from its mounted place. A workshop sensor turned left or right covers only that direction. It cannot face backwards.
- **Limits:** parts stay on the chassis. Two parts on top of each other are refused by the screen, not by the engine. Turning a battery or board does not change behaviour.
- Removing a part or changing the chassis drops the affected places.

## New parts: chassis, sensors, caster, servo, line sensor (added 1 January 2027)

All values are design values, not measured. New fields are optional and left out when unused, so older scenes keep their fingerprints.

- **Chassis `fourWheel`:** two motors each side, wired as one pair, so the wiring has the same pins. Each side pushes and draws current for two motors. It drags when turning.
- **Chassis `tracked`:** more grip (1.3 times) and drag when turning. No caster.
- **Caster:** `robot.caster` is `swivel` or absent (ball). A swivel caster drags a little in turns.
- **IR sensor:** front only, sees 0.3 m. Beyond that it reports 4 m ("nothing near").
- **LiDAR:** simplified to three beams (front, left, right) on the same pins as the ultrasonic sensor.
- **Servo:** `robot.servo`, signal on `chip.p9`. Wired, the sensor covers front, left and right. Not wired, front only. Blame code `SERVO_NOT_CONNECTED`.
- **Line sensor:** `robot.line`, outputs on `chip.p7` and `chip.p8`. Blame code `LINE_NOT_CONNECTED`.
- **Tape:** `place.tape` is up to 30 boxes (may have `angle`). Drawn on the floor; nothing collides with it.
- **Rules:** condition `onLine`, action `{ type: 'followLine', speed }` (drives at 0.4 of the speed and steers to the eye that sees tape). Warning when there is no working line sensor: `NEEDS_LINE_SENSOR`.
- The wires for the servo and line sensor are in `extraGuide`, apart from the 16 in `wiringGuide`.

## Sequences, joined checks and timers (added 1 January 2027)

Scenes that use none of these keep their fingerprints.

- **Checks:** `near` (closer than), `far` (farther than), `atGoal`, `onLine`, `after` (`seconds` since the start). A condition may be one check, or `{ type: 'all' | 'any', of: Check[] }` with 2 or 3 of them. No nesting.
- **Action `steps`:** 1 to 6 of `stop`, `turn` (`deg`, 5 to 360 either way, positive is left), `move` (`metres`, `speed`), `wait` (`seconds`). All steps finish before the rules are checked again. Losing chip power drops the sequence.
- **Frames:** `step` is the step running, left out otherwise.
- **Run end:** a wait step, or a timer not yet due, is not "standing still".
- **Accuracy:** the tests assert that turns of 90, -90 and 180 degrees end within 8 degrees and a 0.5 m move within 6 cm, for the mini, four-wheel and tracked chassis with mini and large wheels. Other combinations are not tested.
- **Missions:** `src/parts/missions.ts`. Each starting set fails; `src/tests/engine/steps.test.ts` holds one answer for each.
