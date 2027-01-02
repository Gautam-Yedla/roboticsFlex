# Later list

The owner wants all of these built, but not now (2027-01-02). Each shows a **Later** tag in the app or is missing.
Update this file when an item is answered, started or finished.

| Item | What is needed from the owner first |
|---|---|
| Scene templates (and "Save as template") | Are Obstacle course, Delivery task and Rescue mission the right three? What does each ask the robot to do? |
| Event triggers and "Add condition" | What should be able to happen during a run? Example: the robot reaches a zone, then a gate opens |
| Lighting | What should it change for the child? |
| Physics mode | What is the second mode? |
| Learn, Library | Who writes the content? (Challenges is built from the ready-made places and missions) |
| Projects | What is a project, compared with a saved place? |
| Notifications | What should they tell the user? (Sign in is built) |
| Hosting the server | Where, and after a privacy review (see [09-backend.md](09-backend.md)) |
| Challenge links | Should the app offer "challenge a friend" after a pass? |
| Two side buttons in the Wiring mock-up (cube and gear icons) | What should each do? |
| Rules mock-up: naming a node, and the small overview map | Names are free text, which shared scenes do not carry today: should they? |

## Smaller limits of what is built

- Rules: checks cannot be nested, and a sequence cannot be interrupted.
- Rules canvas: blocks are placed by the screen; they cannot be dragged.
- Wiring: editing a ready-made robot turns it into a small workshop robot with a forward-only sensor. A closer match (size and side sensing) is not built.
- Rules Learn card: suggests single small changes only, not new step sequences.
- Rules validation: does not look at wiring, so it can say "Ready to run" while a sensor wire is missing. The run then names the missing wire.
- A room has either a sloped floor or ramps, not both.
- Wire shapes moved with Route wire are not kept after leaving the Wiring screen.
- One distance sensor at a time.
- LiDAR is three beams, not a full sweep.
- On the wiring bench, a four-wheel robot shows one motor per side.
- The servo does not visibly turn the sensor in the 3D views.
- Ramps face four directions only.
- The small bump where a ramp meets the floor is not simulated.

## Not yet checked

- All 78 tests passed on 2027-01-01 after the Rules screen was built.
- The new parts have not been tried on a real phone by touch.
- Touch dragging on a real phone.
- Build screen: full screen and Save picture have not been tried.
