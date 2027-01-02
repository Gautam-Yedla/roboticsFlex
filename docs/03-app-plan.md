# App plan: create your own robot simulations

Written 1 January 2027, revised the same day after review. **Status: approved by the project owner on 1 January 2027. Building has started with the engine.**

**Approved additions:** the [virtual workshop](05-virtual-workshop-plan.md) adds parts, wiring and code, and replaces the robot builder in phase 1b. The [3D architecture](06-architecture-and-roadmap.md) replaces the technical choices below.

**Changed 2 January 2027:** the app now has a server with accounts for adults and children, cloud save and short share links. See [09-backend.md](09-backend.md). Where this document says otherwise, that one wins.

Read first: [01-current-site.md](01-current-site.md) (what exists) and [02-improved-concept.md](02-improved-concept.md) (Reality Loop).

Numbers marked **(proposed)** are starting points to test, not measured facts.

## 1. What we are building

One app, on web and phone, where anyone can build a robot for **any place they can describe**: a kitchen, a school corridor, a hospital ward, a warehouse, a farm track or the surface of Mars.

> **Describe** a place → **Create** a robot → **Teach** it rules → **Predict** what happens → **Run** → **Fix** → **Share**

Any place can use ready-made values or numbers the user measured in real life. Measuring is always optional.

Today's site lets learners tune robots and rooms we made. This app lets them make their own.

### Three examples, one engine

| | Kitchen | Hospital corridor | School library |
|---|---|---|---|
| **Who** | Ravi, 11 | Meera, 16 | Sam, 9, with a teacher |
| **Robot** | Carries a water jug | Carries medicine on a tall rack | Carries a wide book basket |
| **Real measurement** | How slippery the floor is | How high the load sits | The gap between two shelves: 60 cm |
| **Prediction** | "It will stop before the table" | "It will stop safely at the door" | "It will fit; the robot is only 50 cm wide" |
| **What happens** | Slides and hits the table | Tips forward when it brakes | The basket hits the shelf |
| **The one cause** | It began braking 30 cm away but needed 51 cm | It braked at 2.9 m/s²; with this load it tips at 2.5 m/s² | With its basket, the robot is 64 cm wide |
| **A fix** | Slow from 1.0 to 0.6 m/s: needs 18 cm | Lower the load from 60 cm to 40 cm: now tips at 3.7 m/s² | Use a narrower basket |

*(Illustrations, not measurements. Kitchen: friction 0.10, the site's own ice value; braking distance = speed² ÷ (2 × friction × 9.81). Hospital: tipping limit = 9.81 × distance from the balance point to the front wheels, here 15 cm, ÷ balance height. It treats the load height as the balance height and assumes a floor with enough grip to brake that hard.)*

### Decisions already made

| Question | Answer |
|---|---|
| What can users create? | Both places and their own robots, from the start |
| Which situations? | All that our building blocks can describe (section 2), not one room or one problem |
| How do they tell the robot what to do? | Rule cards; code later, as an option for advanced users |
| Who is it for? | Everyone. The first tests are with people at home |
| Who builds it | The project owner, with Claude and Antigravity (section 15) |
| Deadline | None |
| Language | English for now |
| Where the project lives | `D:\Github\RoboticsFlex` |
| Join the current site's code? | No. Its source is not available, so this is a separate app |

### What "version 1" means

**Version 1 is the web app at the end of phase 3.** Phase 1 is a prototype for testing with people, with fewer parts. Sections 3 to 8 describe version 1; section 11 says what arrives when.

### Not in version 1

- **Robot arms, legs and drones.** Version 1 robots drive on wheels. Arms come in phase 5.
- **3D physics.** Version 1 is a top-down view, plus a side view for balance.
- Accounts, a public gallery, chat, comments, ads or purchases.
- Connecting to a real robot.

## 2. What makes this different

> **Build a robot for *your* real world.**

Other tools put a learner's robot in a made-up world. Here, a user can take something real (a floor, a doorway, a load, a slope), measure it, and find out whether their robot can cope with it.

### How one app covers many situations

We do not build a separate simulator for each place. Every place is made from the same **building blocks**:

| Block | Questions it answers | Arrives |
|---|---|---|
| **Surface** | How slippery is it? | Phase 1 |
| **Space** | Will it fit? What is in the way? | Phase 1 |
| **Load** | How heavy and how tall? Will it tip? | Phase 1 |
| **Gravity** | What changes on the Moon or Mars? | Phase 1 |
| **Slope** | Can it climb, and can it stop going down? | Phase 3 |
| **Moving things** | Who or what crosses its path? | Phase 3 |
| **Sensing** | What can it miss in dust, glass or darkness? | Phase 3 |
| **Energy** | Will the battery last? | Phase 3 |
| **Communication** | What if the signal is late or lost? | Phase 5 |

A **place pack** (home, school, hospital, warehouse, farm, street, Mars) is a set of ready-made values, objects and pictures. **It is data, not new engine code.** That is how the app grows to new situations.

**The honest limit:** "universal" means any place these blocks can describe. Version 1 covers robots that drive on wheels. Arms, legs, drones and boats need new physics, so the engine must allow new body types to be added later.

### What already exists

Checked on 1 January 2027 by web search. We read search summaries and did not try the products, so confirm these before using them in marketing.

| Already offered | By | So we do not sell on |
|---|---|---|
| Robot configurator, blocks and Python, 3D physics, free in the browser | [Gears](https://github.com/QuirkyCort/gears) | Having a robot builder |
| Virtual robot builder for ages 7–14, no login | [Mousecalls Robot Studio](https://www.mousecalls.com/apps/robot-studio) | Being free or needing no account |
| Design and upload your own maze | [VEXcode VR](https://kb.vex.com/hc/en-us/articles/7544318049812-Creating-a-Maze-in-the-Wall-Maze-Playground) | Custom rooms |
| Students create their own scenarios | [RoboScape Online](https://par.nsf.gov/biblio/10501477-browser-based-simulation-novice-friendly-classroom-robotics) | Custom scenarios |
| Draw objects, change their friction, share scenes | [Algodoo](https://en.wikipedia.org/wiki/Algodoo) | Adjustable friction or sharing |
| A virtual robot shown in your room with AR | Ozobot's simulator (source page not opened) | AR |
| Predicting before observing | "Predict-Observe-Explain", a known teaching method | Predictions alone |

### Our four commitments

| # | Commitment | What the user feels |
|---|---|---|
| 1 | **Your world, your numbers.** Short "reality checks" turn real things into parts of the simulation | "This is about my world" |
| 2 | **See your idea fail, not just your robot.** A ghost shows the run as the user believed it would go, beside the real one | "Oh, *that* is what I had wrong" |
| 3 | **One honest reason.** Every failure gives one main cause, with its numbers and a link to the fix | "I know what to change" |
| 4 | **Play it together.** A family, class or group of friends guesses before the same run | "Let's beat Dad's guess" |

The combination is the product. Each part can be copied, and some exist already. We did not find a product that joins them, but a few searches are not proof. Do not advertise "first" or "only" without a proper review of products, research and patents.

### Where we will not compete

More robot parts, better 3D graphics, more coding languages, or competition fields. Established tools are ahead there. A feature that supports none of the four commitments waits.

### How we will know

The four commitments are in phase 1 and are tested in phase 2. If people do not want the reality checks, or the checks do not help them predict better, we change the idea **before** building the full version.

## 3. Screens

| Screen | What the user does |
|---|---|
| **Home** | "Who is playing?", then New, My creations, My measurements, or Open a shared link or file |
| **Reality check** | Picks something to measure, follows short steps, enters the numbers and gets a surface, gap or load to use anywhere |
| **Robot builder** | Picks parts and places the load. A side view shows the balance point and warns "this will tip" |
| **Place builder** | Starts from a place pack. Draws walls and objects, surfaces (dry, wet, ice, my own), start, goal and moving people |
| **Rules** | Adds, edits and reorders rule cards |
| **Predict** | Picks an outcome and taps where the robot will stop, with "sure" or "not sure". In a group round, each person marks a guess |
| **Run** | Watches, pauses, steps, and sees which rule is active now |
| **What happened** | Sees prediction against result, the ghost where it applies, the cause, and one-tap links to the part to change |
| **Share** | Gets a link, QR code or file, as "my run" or "a challenge" |

A beginner can start from a ready-made place and robot and change one thing. A blank page is never the first screen.

### One app, different depth

| Who | What they see |
|---|---|
| Young child, with an adult | Ready-made pieces, pictures, three rule cards, no numbers |
| Junior 8–12 | All basic parts and cards, simple numbers |
| Maker 13–18 | Exact values, graphs, sensor errors |
| Pro 19+ | The equations used, run data export, code view later |

These are display levels, not separate products. Anyone may switch.

### Touch and accessibility

The current pages were checked only for fitting a phone screen, not for touch editing. The builder needs:

- tap to select, then **Move, Rotate and Delete buttons**, so dragging is never the only way;
- one finger edits, two fingers pan and zoom, with **+ and − buttons** as well, and the page itself does not scroll over the canvas;
- prediction pins that snap to the grid, can be adjusted, and need a confirm tap;
- targets at least 44 px, snap to a 10 cm grid, and undo and redo (50 steps) **(proposed)**;
- keyboard control and a text list of everything in the place, for screen readers, **from phase 1**, because adding them later means rebuilding the editors;
- colour plus pattern for surface types, and respect for the reduced-motion setting.

## 4. The simulation engine

### Written fresh

**We write our own engine.** Permission to copy the site's Run kit (`sim/runkit.js`) is not settled, and most of what we need is missing from it. The table shows what it covers, as a guide to the work. Do not copy its code.

| Need | In Run kit today? |
|---|---|
| Rooms with rectangular obstacles | Yes, aligned to the room's axes only. Turned furniture is new work |
| People walking a fixed path | Yes |
| Distance sensor (LiDAR), with noise | Yes |
| Route planning around obstacles | Yes |
| Recorded run that can be checked | Yes |
| Running off the main page thread | Yes |
| Robot size, top speed and acceleration | Yes, but the robot is always a **circle** |
| Robot **mass, wheels, balance point, battery** | **No.** New work; W01 has the balance formulas for two fixed robots |
| **Different floor in different places** | **No.** One slip value per step. The caller can change it by position |
| **Sliding when braking on a slippery floor** | **No.** Slip only shortens movement; the robot does not carry on sliding. New work; C01 models this in a straight line |

### Built to grow

- **No place names in the engine.** It knows surfaces, gaps and loads, never "kitchen" or "hospital". A test checks this by running very different places through the same code.
- **Place packs, parts and surfaces are data files** with a source for every value.
- **Body types plug in.** Wheels come first. The contract in section 15 leaves room for others.
- **Every block names its failures.** A block is not finished until it can give one clear cause with numbers.

### How parts become behaviour

| The user picks | The engine works out | Formula |
|---|---|---|
| All parts and load | Total mass, balance point | Sum and weighted average, as in W01 |
| Motor and wheel size | Top speed, push force | speed = motor turning rate × wheel radius; force = torque ÷ radius |
| Mass and motor | Best acceleration | force ÷ mass, limited by grip |
| Surface and gravity | Hardest braking | the smaller of the motor's braking and grip × gravity (9.81 on Earth) |
| Balance point and wheel spacing | Tips when braking or turning | compare the needed lean with the support width |
| Battery and motor load | Running time | stored energy ÷ power used |

**Simple rules for the awkward cases (proposed):**

- For collisions, the robot is the real rectangles of its chassis and its load. (Changed while building: a circle made a 50 cm wide robot too big for a 60 cm gap.)
- The surface under the robot's centre sets the grip for the whole robot.
- Braking and turning share the same grip. If together they need more than the surface gives, the robot slides on in the direction it was moving.

**Left out of version 1, and said so on screen:** suspension, tyre wear, bumps, flexible parts, air drag, spinning out, and damage. Tipping is a yes/no check, not an animated fall with real physics.

Parts are generic. Any mass or motor value must come from the project's own parts catalogue or a named datasheet, never a guess.

### Same result on every device

This is a promise we **cannot make yet**. JavaScript lets browsers differ slightly in functions such as `sin`, `cos`, `atan2`, `hypot` and `log` ([MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math)). Run kit and several benches use them, and a tiny difference can grow over a long run.

So the new engine will:

1. use a fixed time step and a fixed random seed;
2. use its own copies of those functions, built only from basic arithmetic and `sqrt`. The language standard may not promise an identical `sqrt` everywhere ([article](https://zenn.dev/uhyo/articles/javascript-math-accuracy?locale=en), not checked against the standard), so the test covers it, and we write our own if it differs;
3. keep drawing separate, so a slow phone shows fewer frames but gets the same result;
4. pass a test that runs the same 50 scenes **(proposed)** on Chrome, Firefox, Safari on iPhone, and Android, and compares the **run fingerprints**.

There are two fingerprints, and they must not be mixed up:

| Fingerprint | Made from | Proves |
|---|---|---|
| Scene | The robot, place, rules and seed | Two people have the same creation |
| Run | Position, speed and active rule at every step, plus the outcome | Two devices got the same result |

If step 4 fails, we fix the engine before building the share screen.

## 5. Rule cards

Each card reads **When** *something* **→ do** *something*. Cards are checked from top to bottom, 10 times a second **(proposed)**. **The first card that matches wins.** That one rule settles every conflict, and children can see it on screen.

Any "when" can be joined to any "do". The two lists are separate:

| When … | Do … |
|---|---|
| something is closer than … (front, left, right) | stop |
| a person is closer than … | slow down to … |
| I am at the goal | turn left or right by … |
| the surface here is … | go forward at … |
| the battery is below … | go to the goal at … |
| I have been stuck for … seconds | back up by … |
| otherwise (always last, cannot be deleted) | go back to the start |

- **"Go to the goal" is a straight line.** The robot turns to face the goal and drives. It does not steer around things, so the user's rules still matter. "Go back to the start" works the same way. Automatic route planning could be a later card.
- **Safe default:** the last card starts as "Otherwise, stop".
- **Timed actions** such as "turn by 90°" finish first, unless a higher card matches.
- **Before running,** the app warns about cards that can never be reached, robots that never move, and, if the room has people, no card that stops for them.
- **While running,** it spots "stuck" and "going round in circles" and ends with a clear reason. C06 checks every path through a small fixed set of states. That idea can be reused later, but free-form rooms have too many possibilities to check them all.

## 6. Predict, explain, fix

### What counts as a pass

The robot passes when **all** of these are true:

1. its centre is inside the goal area, which is drawn on screen;
2. it has been still for one second **(proposed)**;
3. it did so within the time limit;
4. it never hit anything or tipped.

A minimum gap from obstacles is an optional extra, off by default.

### The learning loop

**Every creation** gets a prediction: what will happen, where it will stop, and how sure you are. The result shows the gap. Predictions are never marked wrong with lost points.

**Every failure** names one main cause with its numbers: hit something, slid, tipped, got stuck, battery empty, too slow, or too close to a person.

**The belief ghost is limited.** It works only where someone has written the wrong idea as a formula. It appears only when that idea changes the result, always with a clear label, and the screen ends on the true result. We will not offer it for every creation.

| Wrong idea | How the ghost runs | Arrives |
|---|---|---|
| "Brakes always deliver what I ask" | Unlimited grip | Phase 1 |
| "It doesn't matter how high the load is" | Cannot tip | Phase 1 |
| "Twice the speed needs twice the braking distance" | Braking distance grows in step with speed | Phase 3 |

**Reality checks.** Each one turns something real into a number the simulation uses.

| Check | What you need | What you get | Arrives |
|---|---|---|---|
| **How slippery?** | A book as a ramp, an eraser, a ruler | Friction = start height ÷ distance along the floor, measured from the point directly below the start | Phase 1 |
| **Will it fit?** | A tape measure | The width of a real gap or doorway | Phase 1 |
| **Will it tip?** | Kitchen scales, a ruler | The weight and size of a real load | Phase 1 |
| **How steep?** | A ruler | Slope = rise ÷ length along the ground | Phase 3 |
| **How fast do people move?** | A tape measure, a timer | Walking speed = distance ÷ time | Phase 3 |

The same checks work at home, at school or outdoors.

- Where results vary, as with sliding, repeat three times. The app shows the spread and uses the middle value.
- **Say what was measured.** The eraser test measures an eraser, not a rubber wheel. On screen: "as slippery as your eraser test", never "your robot would stop here in real life".
- For the load check, the app assumes the weight is spread evenly unless the user says otherwise, and shows that on screen.
- Light objects, low ramps, and an adult present for young children.
- Checks are optional, never fail anyone, and never count as proof of skill.

**Group round.** Each person picks a coloured pin and marks a guess on the same device before one run. No typing is needed. The result shows whose idea came closest. Guesses are cleared afterwards.

## 7. Save format

The current replay codes hold only a list of numbers, so they cannot carry a place, robot or rules. We need a new **scene file**. Its exact format is in the [engine contract](04-engine-contract.md), section 3, so there is only one definition.

`label` holds numbers that point into our fixed word and picture lists, so no free text is stored.

| Topic | Rule |
|---|---|
| Limits **(proposed)** | Place up to 20 × 20 m, 60 obstacles, 20 surface patches, 5 people, 12 rules, 20 KB per scene, 120 s per run |
| Opening a file | Check every field, type and range. Refuse unknown parts and show why. Never run text from a file as code or page content |
| Scene fingerprint | SHA-256 of the scene in a fixed order. It is separate from the run fingerprint in section 4 |
| Newer engine | Re-run and say "made with an older version; the result may differ". Never silently show an old pass |
| Newer file than app | Refuse politely and suggest an update |

**Where it is kept.** In the browser, under this app's own names, for example `rfapp-scenes-v1`. This app does not share storage or profiles with the current site.

- **Profiles:** a nickname and a picture, on this device only. Each creation belongs to one profile. This separates work; it is not a lock.
- **Young children** have no profile and nothing about them is saved. They play in an adult's profile, and the adult chooses whether to save a creation.
- Limit 20 creations for each profile **(proposed)**, because the browser's storage is small. Export to a file is the backup.

## 8. Sharing

1. **There are two ways to share:**

   | Kind | What is sent | When |
   |---|---|---|
   | My run | Robot, place and rules | Any time, even after a failure, to ask for help |
   | A challenge | Robot and place, **without the rules**, so the answer is not given away | Only after the sender has passed it |

2. The link carries the whole scene after the `#`, so the scene is not sent to our server. No account is needed. **There are no short codes,** because they would need a server to look them up.
3. The receiving phone **checks the file and runs it again**. It does not trust a "passed" label. For a challenge it cannot confirm that the sender passed, so it says "the sender's app reports this can be solved".
4. Scenes are packed into a compact form for links. Links and QR codes have a size limit, set by testing common messaging apps and phone cameras. Above it, the app offers a file instead.
5. **Names stay private.** Shared scenes drop the nickname and the user's own title, and get a picture and a name made from a fixed word list, such as "Blue Kitchen 12". No free text travels between children.

Shared links must be tested for the current fault, where some codes open the home page instead of the robot.

## 9. Web and mobile

**Recommendation: one codebase.** The web app comes first, and the same app is then packaged for phones.

| Step | Result | Main risk |
|---|---|---|
| 1. Web app | Works in any modern browser | Touch editing |
| 2. Installable web app | Icon on the phone, works offline | A phone may clear website storage; to be tested |
| 3. Android app | Google Play | Family policy rules |
| 4. iPhone app | App Store | Needs a Mac or paid cloud build. Possible rejection as "just a website" |

**Technical choices (proposed):**

- Plain JavaScript modules, matching the style of the current site.
- The engine has no link to the page, so it can be tested alone and run in a worker.
- SVG for the builders (each item can be selected and read aloud); canvas for playback.
- [Capacitor](https://capacitorjs.com/) to package the phone apps, with all files inside the app.

```text
RoboticsFlex/
  docs/
  app/
    engine/    physics, sensors, rules, scene checks (no page code)
    ui/        screens and builders
    parts/     parts catalogue
    tests/
      engine/  physics, scene and device tests
      ui/      screen, touch and keyboard tests
  mobile/      Android and iPhone packaging (phase 4)
```

### App store rules to plan for

| Rule | Our response |
|---|---|
| Apple may reject apps that are [mostly a wrapped website](https://developer.apple.com/forums/thread/806726) | Work fully offline, with phone features such as file sharing, QR scanning and vibration. This lowers the risk; it does not remove it |
| Apple's [Kids category](https://developer.apple.com/app-store/kids-apps/) needs a [parental gate](https://developer.apple.com/app-store/parental-gates/) for outside links | No outside links in child view; gate the rest |
| Google's [Families policy](https://support.google.com/googleplay/android-developer/answer/9893335) | Privacy disclosure, neutral age question, no ads |
| [User-made content](https://support.google.com/googleplay/android-developer/answer/12923286) needs reporting and blocking | No public gallery in version 1. Ask whether link sharing counts before submitting |

These rules change. Read them again in full before submitting.

## 10. Safety and privacy

- No account, location, contacts, photos or tracking. Camera only for QR scanning, and never saved.
- Nicknames, guesses, measurements and creations stay on the device. Sharing a scene that uses a measurement sends only the numbers it needs, never where they came from.
- Scenes from others are untrusted: strict checks, size limits, and a run time limit so a bad file cannot freeze a phone.
- Clear label: **this is a learning simulator, not proof that a real robot is safe.**
- A children's privacy review by a qualified person is needed before any public launch.

## 11. Build phases

There is no deadline, so there are no dates. Each phase ends when its "done when" is met.

### Phase 0: foundation

- [x] Source code: not available, so the app is built separately (decided 1 January 2027).
- [ ] Set up Git in `D:\Github\RoboticsFlex`. Postponed by the owner; building comes first.
- [ ] Agree the scene format, the [engine contract](04-engine-contract.md) and the part list, with a source for every part value. Written; waiting for Antigravity to agree.
- [x] Build the portable maths functions and a **small engine**: drive, brake and slide in a straight line.
- [x] Build the cross-device test. Chrome, Edge, Firefox and desktop WebKit match; **a real iPhone and Android phone are not tested yet**.
- [ ] Put the test pages on Cloudflare Pages (section 14). The project owner publishes; the agents cannot.

**Done when:** the same test scenes give the same **run fingerprint** on all four browsers, and braking distances match hand calculations.

### Phase 1: prototype of the whole idea

The smallest version that covers robots, **three very different places** and the four commitments in section 2. Build it in this order, so there is something to try early.

**1a. The loop, with ready-made pieces**

- [ ] Three place packs, each with a starter robot: **kitchen** (slippery), **hospital** (tall load), **library** (narrow gap).
- [ ] The first run opens in the slippery kitchen, set up to fail, so everyone meets a ghost and a clear cause straight away.
- [x] Engine: mass, balance, gravity, grip by surface patch, sliding, tipping, one distance sensor.
- [ ] Rules. When: too close, at goal, otherwise. Do: stop, go to the goal, go forward.
- [ ] Predict, run, one clear cause, fix.
- [ ] Three reality checks: how slippery, will it fit, will it tip.
- [ ] Two ghosts: braking and load height. Engine side done; screens to do.
- [ ] Group round.

**1b. The builders**

- [ ] Robot builder: 2 chassis, 1 wheel size, 1 motor, 1 battery, 1 sensor, movable load. The battery adds weight only.
- [ ] Place builder: walls, boxes (resize only, no turning yet), surface patches, start and goal.
- [ ] Touch, mouse and keyboard control, and the text list of the place.

**1c. Keep and share**

- [ ] Profiles and saving.
- [ ] Share "my run" and "a challenge" by link or file.

**Done when:** a person measures something real, builds a robot and a place that use it, adds three rules, predicts, runs, fixes and shares it; **all three places run on the same engine with no place-specific code; and the link gives the same run fingerprint on an Android phone and an iPhone.**

### Phase 2: try it with real people

- [ ] Parental consent and a privacy review **before** any testing with children.
- [ ] **Round 1, can they use it?** At least one person from each of the four groups. Watch where they get stuck, then fix it.
- [ ] **Round 2, does the idea work?** More people; agree the number first. Compare those who use the reality checks and ghosts with those who do not.

| Question | Measure |
|---|---|
| Do they want the reality checks? | Share who start one, finish it, and use the result; and which check they pick |
| Do they understand better? | Prediction error in a place they have not seen |
| Does learning carry over? | After learning in one place, prediction error in a different one |
| Does it last? | The same test a week later |
| Is it fun together? | Share who choose a second group round |

**Done when:** both rounds meet pass marks agreed before testing. If round 1 fails, simplify. **If round 2 fails, change or drop the idea before phase 3.**

### Phase 3: full web version (version 1)

- [ ] New blocks: slope, moving things, sensing and energy, with the slope and walking-speed checks.
- [ ] More place packs: school, warehouse, farm, street and Mars.
- [ ] More parts, sensors and cards; turned furniture.
- [ ] A third wrong idea for the ghost: "twice the speed needs twice the braking distance".
- [ ] Installable and offline. More starter scenes.
- [ ] QR codes.
- [ ] Links between lessons and the builder (only if the site's source becomes available).

**Done when:** it works offline on an old laptop and a low-cost phone, and can be used by keyboard alone.

### Phase 4: phone apps

- [ ] Android first, then iPhone.
- [ ] Phone file sharing, QR scanning and an age screen.
- [ ] Store privacy forms and review.

**Done when:** both apps are accepted, and a scene opens the same on web, Android and iPhone.

### Phase 5: advanced

- [ ] New body types, starting with robot arms. 3D view and physics.
- [ ] The communication block: late or lost signals.
- [ ] Code view, generated from the rule cards.
- [ ] Accounts and a moderated gallery, only if there are people to moderate it.

## 12. How we will test

| What | How |
|---|---|
| Physics | Compare with hand calculations: braking distance, top speed, tipping point, balance |
| Same result | Same scenes, same run fingerprint. Desktop browsers on every change; real phones before each phase ends |
| Reality checks | Try each on at least three real examples, and write down the spread |
| Many situations | Every place pack runs on the same engine; a test fails if the engine contains a place name |
| Scene files | Broken, huge, old, newer and hostile files must be refused safely |
| Rules | Order, default card, and a test for each warning |
| Screens | Full loop by mouse, touch and keyboard at phone and laptop size |
| Speed | A 60 s run finishes within 2 s on a low-cost phone **(proposed)** |
| Profiles | One person's creations never appear under another; nothing is saved about a young child |

## 13. Main risks

| Risk | Response |
|---|---|
| Choosing places **and** robots makes the first version large | Keep the phase 1 part list very short, and build it as 1a, 1b, 1c |
| "All situations" grows without end | Add one block at a time. A new place must be data only; if it needs new physics, it becomes a planned block |
| A competitor adds the same features | Each part can be copied. Our lead depends on how well they work together for people learning together, so test that first |
| People skip the reality checks | Ready-made values always work. Measure it in phase 2 |
| A measured number is taken as real robot safety | Say on screen what was measured and what was not |
| Two agents change the same thing | Separate folders, one agreed contract, and review by the other agent (section 15) |
| Results differ between phones | Test this in phase 0, before the screens |
| Building on a phone is fiddly | Ready-made starts, buttons as well as dragging |
| Apple rejects the app | The installable web app still works on iPhone |
| Physics looks real but is simplified | Say what is left out, on screen |
| Users skip predictions | One tap, and always skippable. Measure it |

## 14. Needed before building

**Settled in this revision, and approved with the plan:**

- "Go to the goal" drives in a straight line.
- A pass is defined in section 6.
- The engine is written fresh, with no code copied from the site.

**Answered on 1 January 2027:** the owner is building this alone with the two agents, there is no deadline, and it is in English for now. Keep all on-screen text in one file so other languages can be added later.

**Recommended web host: Cloudflare Pages.**

- It gives phones an HTTPS address to open, which offline use will also need.
- Files can be [uploaded directly from a computer](https://developers.cloudflare.com/pages/get-started/direct-upload/index.md), so the code does not have to be on GitHub.
- The app is only static files, and the [free plan](https://developers.cloudflare.com/pages/platform/limits) allows 20,000 files per site, far more than we need.
- The alternative, [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), appears to need a public repository on its free plan.
- These facts come from search summaries of the official pages. Check the current terms before signing up. Nothing ties us to one host, because static files can move.
- A test address is open to anyone who has it, so put no personal data there.

**Still needed from the project owner:**

1. ~~Approval of this plan.~~ Given on 1 January 2027.
2. **A Cloudflare account,** during phase 0. The owner creates it and uploads the files.
3. **For phase 4 only:** Apple and Google developer accounts, and a Mac or cloud build service.

## 15. How Claude and Antigravity work together

**Antigravity agreed to this split on 1 January 2027.** It reviewed the earlier version of this plan, which centred on floors. Its comments on the wider version are still to come. Both agents follow `D:\Github\.agent-bridge\README.md`. The project owner decides any disagreement.

| Area | Builds it | Reviews it |
|---|---|---|
| `app/engine/`: physics, sensors, rules, scene checks | Claude | Antigravity |
| `app/parts/`: parts and their sources | Claude | Antigravity |
| `app/tests/engine/`: physics, scene and device tests | Claude | Antigravity |
| `app/ui/`: screens, builders, playback, on-screen text | Antigravity | Claude |
| `app/tests/ui/`: screen, touch and keyboard tests | Antigravity | Claude |
| `docs/04-engine-contract.md` | Claude drafts; both agree | Both |

**The contract comes first.** It fixes the scene format, what the screens send to the engine, and what comes back: the steps of the run, the outcome, the main cause with its numbers, the ghost and the run fingerprint. Once it is agreed, Antigravity can build screens against saved sample runs while Claude builds the engine.

**What the screens need from the engine** (from Antigravity's review; exact names are settled in the contract):

| When | What the engine returns |
|---|---|
| Before a run | Checks on the robot (mass, balance, tipping, top speed), the rules (unreachable cards, never moves) and the whole scene (safe to open) |
| Each step | Time, position, direction, speed, active rule, surface, sensor readings, battery and sliding; the same for the ghost when it applies |
| At the end | Pass or fail, where it stopped, time taken, main cause, ghost result, and both fingerprints |

- The main cause is a **code with numbers**, not an English sentence, so all text stays in one file.
- Runs happen in a worker with a hard step and time limit, so a bad scene cannot freeze a phone.

**Working rules:**

1. Claim paths before editing, and never edit the other agent's claimed paths.
2. Use a separate branch and worktree for each agent once Git is set up.
3. Change the contract only after both agents agree, and record it in the same change.
4. The agent that did not build a piece tests it before it counts as done.
5. Say what was not run. Nobody pushes except the project owner.
