# The current site

Source: https://demo.roboticsflex.com, studied 25 December 2026. It is a demo: a banner says "Demo site for testing".

See also: [02-improved-concept.md](02-improved-concept.md), the proposed improvement and build plan.

## The problem it solves

Learning robotics normally needs a robot. Robots cost money, mistakes break them, and many teachers have no robotics background.

RoboticsFlex works like a flight simulator for pilots. The learner practises on a virtual robot, crashes safely, finds out why, and only later moves to a real one.

| Problem | The site's answer |
|---|---|
| Robots are expensive | A free virtual robot |
| Mistakes break things | Crashes cost nothing |
| Copying without understanding | Find the physical cause, then pass a test |
| Teachers lack robotics knowledge | A 45-minute class plan for each live lesson |
| Poor internet, old computers | Designed to work offline and on older laptops |

### Example: the first lesson

A warehouse robot must stop just before a shelf on dry tile, wet tile and ice.

| Settings | Dry tile | Wet tile | Ice |
|---|---|---|---|
| Default: 1.2 m/s, brake at 0.60 m, braking 3.0 m/s² | Pass, 0.26 m gap | Pass, 0.13 m gap | **Hits the shelf** |
| Gentler: 0.8 m/s, brake at 0.75 m, braking 0.8 m/s² | Pass, 0.28 m gap | Pass, 0.28 m gap | Pass, 0.28 m gap |

Asking for more braking than the floor's grip allows only makes the wheels skid. The gentler plan works because even ice can deliver it.

## How a lesson works

| Step | What the learner does | XP |
|---|---|---|
| Hook | Watches a 30-second failure | 20 |
| Sandbox | Meets four observed goals | 100 |
| Challenge | Sets a few values and runs the test bench | 150, plus 50 if fast |
| Diagnose | Picks the physical cause of a failure | 40 |
| Agent spec | Writes a structured spec; it becomes code only if physics checks pass; the code is re-tested | 60 + 80 |

A badge needs the sandbox, challenge, spec and re-test. The hook and diagnosis add XP only.

The rule behind everything: a repeatable simulator check decides a pass, never AI and never a ticked box.

## The 22 modules, in taught order

| Module | Mission | Main pass rule |
|---|---|---|
| C01 Forces and friction | Dock on three floors | Stop 0.10–0.60 m from the shelf within 10 s |
| C02 Turning | Corner with a tall vase | No slide or tip, within 8 s |
| C03 PID control | Hold 0.8 m/s up a ramp | Limits on overshoot, sag and motor chatter |
| C04 Odometry | Drive a 2 m square | Return within 0.20 m |
| C05 LiDAR | Stop for boxes, ignore dust | 200 seeded drives per case |
| C06 State machines | Recover from faults | 5 missions plus a check of every path |
| C07 Energy and heat | Move 600 kg in a shift | 90 min, 10% battery reserve, motor under 80 °C |
| W01 Robot model | Find mass and balance point | Within 0.01 kg and 0.5 cm, no tipping |
| W07 Arm motion | Draw three straight lines | Within 2 mm, 5 s each |
| W08 Arm load | Lift three cups | No motor stall |
| W02 Sensor models | Copy real sensor flaws | Match the test logs |
| W03 Sensor fusion | Stop at a shelf after 50 m | Within 10 cm, 40 drives per aisle |
| W06 Microcontroller | Keep the control loop on time | Motors off within 5 ms of a bump |
| W05 ROS 2 graph | Wire five programs | Always stop for a person |
| W04 Path planning | Find the shortest safe path | 20 trips, at least 5 cm clearance |
| W09 Sim-to-real | Calibrate four odd robots | Within 1 cm, 0.05 s and 0.3° |
| R01 Navigation | Ten deliveries | Four floors, 4 min each |
| R02 Robustness | 100 varied warehouses | At least 95 pass |
| R03 Mission exam | Three floors with people | All 4 hard cases and 19 of 20 shifts |
| R04 Communication | Unreliable Wi-Fi | No move lost, repeated or unauthorised |
| P01 Flash and calibrate | Real robot | Planned, not built |
| P02 Sim-to-real delivery | Real robot | Planned, not built |

C = Crawl, W = Walk, R = Run, P = Plus. The live modules teach 30 of the 32 concepts on the skill map.

## Other pages

| Page | Purpose |
|---|---|
| Home | Search, newest lessons, start button |
| Skill map, Syllabus | All 32 concepts as a graph, and by school subject |
| Portfolio | Progress, saved failures, replay codes, data controls |
| Missions | Design a docking mission; shareable only if the bench finds a solution |
| Classroom, Teacher's guide | Class view and lesson plans, each with a no-computer activity |
| Who is learning? | Separate progress for people sharing a computer |
| Somewhere new | Seven Crawl ideas applied to different robots |
| Law library | Ungraded pages on force, torque, Joule heat and Bayes' rule |
| Frontier Watch | Five approved robotics news cards tied to concepts |
| About | Mission, and an editable robot parts list (about $96, two parts unpriced) |
| 3D preview, seat check, glossary, credits | Supporting pages |

Wording and code output change by track: Junior (8–12), Maker (13–18), Pro (19+).

## How it is built

- Static HTML and JavaScript, served through Cloudflare, with an offline copy and a 2 MB download.
- Progress stays in the browser. No page we loaded contacted an outside company.
- Each ride has a fingerprint (hash) and a short replay code, so anyone can re-run it.
- Passing the R03 exam alone creates the Digital Passport.

## Not real yet

- The "AI agent" is an offline template. No model is called.
- Accounts are switched off on the demo.
- All 8 video explanations are placeholder drafts.
- The sample class is invented, and the passport is unsigned.
- Every graded lesson uses simplified physics; the 3D engine runs only in an ungraded preview.
- The 5–7 age track is planned only.

## Problems found

| # | Problem | Evidence |
|---|---|---|
| 1 | Replay codes land on the home page with no message | Seen for W02, W04, R01, R02; same cause in code for W05, W06, W09, R03, R04 |
| 2 | "Industrial protocols" shows "undefined" on the skill map for Junior and Maker | Seen |
| 3 | Classroom table: 20 cells under 3 lesson headings in the learner's row | Seen |
| 4 | Only 10 of 20 live lessons have a badge tile | Seen |
| 5 | Some skill map labels spill out of their boxes | Seen |
| 6 | Unknown addresses return the home page instead of "not found" | Seen |
| 7 | Levels stop at 1,300 XP; the course offers 10,000 | Read in code |
| 8 | Out-of-date text, e.g. C05 credits sensor noise to Crawl 02, not Crawl 03 | Read in text |

## Not checked

- Whether lessons other than C01's challenge and spec steps can be completed through the interface.
- Offline use in practice, and the contents of the offline download.
- The account server.
