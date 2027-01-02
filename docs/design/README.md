# Approved redesign (owner approved on 1 January 2027)

Source of truth: the screenshots in `screens/`. Clickable version (owner only): https://claude.ai/artifact/RH5Zwgy9chuKTfXN3R8zmo

## Screens

| Step | Desktop (1440 wide) | Phone (360 to 390) |
|---|---|---|
| 1 Place | Place | PhonePlace |
| 2 Build | Main | PhoneBuild |
| 3 Wiring | Wiring, WiringCheck (after Switch on) | PhoneWiring |
| 4 Rules | Rules | PhoneRules |
| 5 Predict | Predict | PhonePredict |
| 6 Run | Run | PhoneRun |
| 7 Checks | Checks | PhoneChecks |

`-dark` files are the dark theme. Both themes are in scope.

## Layout

- Desktop: top bar, then a 7-step bar with one Undo/Redo, then columns: choices on the left, 3D view in the middle, details on the right. Wiring and Run have a wide main area and one side column. No left sidebar.
- Phone: top bar, "n of 7" with back and next, then one column. It is a separate layout, not a shrunken desktop.
- Every button and target is at least 44 px.

## Colours, type and icons

All values are in `gen.py` (`T` for both themes, `ICON` for step icons). Font: Inter. The app works offline, so bundle the font; do not load it from Google.

## Behaviour the pictures cannot show

- Wiring: tap one pin, then another. No verdict before Switch on (contract section 6). The wire list is the keyboard and screen-reader path. Guided help is opt-in.
- Wires: 16 wires and pin names from `wiringGuide`. Ground is dashed. Crossing wires have a gap; joined wires have a dot.
- Every Fix button names the step it opens and opens the step where that setting lives.
- Predict: the pin stays "not placed" until the user places it.
- Errors are plain words, never field paths.
- Items marked "Later" are visible, marked and not usable: Learn, Challenges, Projects, Sign in, four-wheel rover, tracked chassis, line sensor, Li-ion battery.

## The 3D view

`images/` holds renders made to show the intended look (`render-source.html` is how they were made). They are not app assets. The live 3D view in `src/scene3d` should move toward this look: rounded chassis, treaded wheels, sensor with two eyes, soft shadows, light tiled floor.

## Mock data

Numbers come from the kitchen starter and `src/parts`, except the prediction example. Use live values in the app; do not copy numbers from the pictures.

## Open

Which theme is the default. The owner has not said.
