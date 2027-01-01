# Engine contract

How the screens (`app/ui/`) and the engine (`app/engine/`) talk to each other. See the [app plan](03-app-plan.md), section 15.

**Status: version 0.1, agreed by Antigravity on 1 January 2027.** Neither side changes it alone. The shape of `LIMITS` (section 2) was added and confirmed the same day.

## 1. Ground rules

- Units are metres, kilograms, seconds and radians. `x` points right, `y` points **up**, and angles grow anticlockwise. SVG's `y` points down, so the screens must flip it.
- A box or surface patch is `{ x, y, w, h }`, where `x, y` is its **lower-left** corner. A robot's `x, y` is the centre of its chassis.
- The engine never returns sentences. It returns a `code` and `params` (numbers). The screens hold all the words.
- The engine knows no place names and never touches the page.
- It needs no build step or packages. Load it as JavaScript modules from a web server; opening the HTML file directly will not work.

## 2. What to import

From `app/engine/index.js`:

| Function | Use it for | Returns |
|---|---|---|
| `openSceneText(text, catalogue)` | **Anything from a link or file** | `{ ok, scene, issues }` |
| `validateScene(scene, catalogue)` | A scene that is already an object | `{ ok, issues }` |
| `checkScene(scene, catalogue)` | Live checks in the builders, before a run | `{ ok, issues, warnings, robot }` |
| `runScene(scene, catalogue)` | A run | Section 5 |
| `sceneFingerprint(scene)` | Identifying a creation | Text |
| `LIMITS`, `ENGINE_VERSION`, `SCENE_VERSION` | Slider ranges and the save format | Constants |

`LIMITS` ranges are `{ min, max }`: `placeSize`, `timeLimit`, `minGap`, `gravity`, `grip`, `speed`, `sensorDist`, and `load.mass`, `.length`, `.width`, `.height`, `.base` and `.forward`. `boxes`, `surfaces`, `rules` and `textBytes` are plain maximums.

Data comes from `app/parts/catalogue.js` (`catalogue`) and `app/parts/places.js` (`starters`). Copy a starter with `structuredClone` before changing it.

**Worker:** `new Worker('.../engine/worker.js', { type: 'module' })`. Send `{ id, scene, catalogue }`; receive `{ id, output }` or `{ id, error }`. A run stops at the scene's time limit, 120 simulated seconds at most. As a second guard, the screens should end a worker that has not answered within 10 seconds.

## 3. Scene format

```json
{
  "format": "rf-scene", "v": 1, "engine": "0.1.0", "seed": 1, "mode": "run",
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
| `START_IS_BLOCKED` | The robot starts on top of something |

| Warning | Meaning |
|---|---|
| `TIPS_WHEN_BRAKING`, `FALLS_OVER_STANDING` | Balance, from `params` |
| `NEVER_REACHED`, `NEEDS_SENSOR`, `FASTER_THAN_ROBOT` | Card number in `rule` |
| `NEVER_MOVES`, `NEVER_STOPS` | The whole rule list. "Go to the goal" counts as able to stop |

`checkScene` also returns `robot`: `mass`, `balanceHeight`, `balanceForward`, `topSpeed`, `maxDrive`, `maxBrake`, `width`, `front`, `back`, `rects` (shapes to draw), `support` and `tipLimits`.

## 5. What a run returns

`{ ok: false, issues }`, or:

```text
ok, engine, warnings
frames[]      t, x, y, dir, speed, rule, surface, sensors { front, left, right } or null,
              battery (null until phase 3), sliding
result        passed, outcome, stop { x, y, dir }, durationS, closestM, goalDistanceM, cause
ghost         null, or { belief, frames[], result }
fingerprints  scene, run
```

- There are **20 frames a second**, plus one at the end. Draw smoothly between them. `rule` is the card number, from 0.
- A ghost run can be longer or shorter than the real one. Hold its last frame.
- `outcome` is `passed`, `hit`, `tipped`, `stopped_outside_goal`, `too_close` or `out_of_time`.
- `belief` is `brakes-always-work` or `load-height-does-not-matter`. A ghost never tips over. It can also appear on a run that **passed**. There is none when the robot falls over `standing`, because the load's position causes that, not its height.
- A run ends after the robot has been still for one second.

### Main cause

`cause` is `null` after a pass. Otherwise it is `{ code, params, fix }`, where `fix` is the screen to open: `rules`, `robot` or `place`.

| Code | Main numbers in `params` |
|---|---|
| `SLID_TOO_FAR` | `brakingSpeedMs`, `gapM` (space when braking began), `neededM` (full stopping distance from that point), `grip` (where it hit) |
| `BRAKED_TOO_LATE` | `brakingSpeedMs`, `gapM` |
| `DID_NOT_STOP` | `speedMs`, `rule`. Also used when a stop card exists but there was no time for it to act |
| `DOES_NOT_FIT` | `openingM`, `robotWidthM`, `chassisWidthM`, `part` (`load` or `chassis`) |
| `CLIPPED_THE_SIDE` | `openingM`, `robotWidthM`. It would fit, but was off line |
| `TIPPED_OVER` | `during` (`braking`, `startingUp`, `turning`, `standing`), `neededMs2`, `tipsAtMs2`, `balanceHeightM` |
| `STOPPED_OUTSIDE_GOAL` | `goalDistanceM`, `rule` |
| `TOO_CLOSE` | `closestM`, `minGapM` |
| `OUT_OF_TIME` | `timeLimitS`, `goalDistanceM` |

`gapM` is `null` if the robot has no sensor. When `during` is `standing`, there are no `neededMs2` or `tipsAtMs2`.

## 6. What the three starters do

| Starter | Cause | Ghost | One fix that passes |
|---|---|---|---|
| `kitchen` | `SLID_TOO_FAR`, needed 0.51 m | `brakes-always-work`, passes | Speed 1 → 0.6 |
| `hospital` | `TIPPED_OVER` while braking | `load-height-does-not-matter`, passes | `load.base` 0.55 → 0.1 |
| `library` | `DOES_NOT_FIT`, 0.64 m robot, 0.60 m opening | None | `load.width` 0.64 → 0.5 |

## 7. Choices to know about

- **Collisions use the real rectangles** of the chassis and load, not a circle. A circle made a 50 cm wide robot too big for a 60 cm gap.
- **The distance sensor is one narrow beam** in each direction. It can miss things to the side of the beam, which is why the library robot does not see the shelves.
- **Part, load and most surface values are design choices**, not measurements. Each one in the catalogue says so in `source`.
- **`seed` has no effect yet.** It is saved now so that sensor noise can use it later.

## 8. Still to agree

1. The compact form for links (phase 1c).
2. What a place pack needs for its pictures and names, so a new pack needs no screen changes.

## 9. Checking it

From `app/`, run `npm run test:engine`, or `npm test` for everything, including any `*.test.js` files added for the screens. To check a browser, serve `app/` and open `tests/engine/device.html`; it says SAME or DIFFERENT.
