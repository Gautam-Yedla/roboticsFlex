# Improved concept: Reality Loop

Written 25 December 2026. **Status: proposal.** Not built, and not tried with learners.

See also: [01-current-site.md](01-current-site.md), what the site does today.

## The gap

1. **Passing is not understanding.** A learner can move sliders until the bench says PASS.
2. **A failure explains one crash, not the wrong idea behind it.** That idea can return in the next lesson.
3. **The real world comes last.** It waits for a robot kit or partner centre, which many learners may never reach.

## The idea in one line

> The Simulator shows you the world *you believe in*, finds the test that breaks it, and then lets you check the truth on your own floor.

## Real-world example

Asha, 14, has no robot. She sets the C01 robot to 1.2 m/s, braking at 3.0 m/s² from 0.60 m.

**1. Predict.** Before running, she marks where it will stop on each floor and how sure she is. She marks the same spot, 0.24 m from the shelf, for all three: "I told it to brake at 3, so it brakes at 3."

**2. See both worlds.** Two robots drive together: a ghost that follows her belief, and the true one.

| Floor | Her belief | The current bench |
|---|---|---|
| Dry tile | 0.24 m | 0.26 m |
| Wet tile | 0.24 m | 0.13 m |
| Ice | 0.24 m | Hits the shelf |

On dry tile her wrong idea looks right. She could easily stop there.

**3. Break the belief.** The site picks the floor where the two robots differ most, here ice. She sees that the floor, not her command, sets the limit.

**4. Check it at home.** She props up a book as a ramp and lets an eraser slide down it and across the floor.

- Start height 20 cm. It stops 67 cm away, measured along the floor from the point directly below the start.
- Friction = height ÷ distance = 20 ÷ 67 ≈ **0.30**.
- She predicts a 30 cm start: 30 ÷ 0.30 = **100 cm**. She marks the spot with tape, then lets go.

This uses the same friction law as the robot's braking. It ignores the bump at the foot of the ramp and any tumbling. The ramp and floor should have a similar surface, and the ramp must be steep enough for the object to slide. The numbers are an illustration, not a real measurement.

**5. Bring it back.** Her 0.30 becomes "Asha's floor" in the Simulator, and the robot must now dock there. If the eraser missed the tape, that gap is the next lesson: what did the model leave out?

## The five parts

| Part | What it does | Builds on |
|---|---|---|
| Prediction first | Mark the outcome and confidence before each run | "Predict first" questions |
| Belief ghost | Runs a small model of the wrong idea beside the true one | Diagnosis causes |
| Belief breaker | Searches for the floor, load or speed where the two differ most | Repeatable test benches |
| Home check | A 5-minute experiment with household items | No-computer class activities |
| My world | The measured number becomes a shareable mission | Mission codes |

No AI is needed to decide anything. Each wrong idea is a formula written and checked by a person, so results stay repeatable and work offline.

## Starter set of wrong ideas

| Wrong idea | Lesson | What breaks it | Home check |
|---|---|---|---|
| Brakes always deliver what I ask | C01 | A slippery floor | Ramp and eraser on two surfaces |
| Twice the speed needs twice the braking distance | C01 | Double the speed | Same slope, four times the height gives about twice the speed: the floor slide should be about four times as long |
| Heavier robots always need longer to stop | C01 | Change only the load | The same box, empty and filled |
| One good run proves it works | R02 | Many varied worlds | Ten slides; record the spread |
| The robot's own sensor must be right | W09 | A worn wheel | Measure with a stretched string, then a ruler |

The site's teacher notes already list the "heavier robots" mix-up.

## A better passport

Today the passport proves that certain settings passed one known exam. Settings can be copied.

Proposal: add a short **unseen world** check. The learner predicts the result in new conditions before seeing it, and the passport records how close the predictions were. That says something about the person's understanding, not only the settings. Someone could still get help, so it is stronger evidence, not proof.

## Has anyone done this already?

Partly, yes.

| Part | Already exists |
|---|---|
| Simulating a learner's wrong idea | [Error-based simulation](https://ir.lib.hiroshima-u.ac.jp/46327/files/36993) (Hirashima and colleagues), used in school mechanics |
| Tracking misconceptions and choosing questions | A [logic tutor from Brown University](https://cs.brown.edu/~sk/Publications/Papers/Published/pgnk-ltl-tutor/paper.pdf) |
| Measuring friction with a phone | [University of Jyväskylä exercise](https://www.jyu.fi/sites/default/files/2023-06/Sliding%20smartphone_English_Instructor.pdf) |
| Browser robot simulators | [VEXcode VR](https://www.vexrobotics.com/vexcode-vr), [RoboScape Online](https://par.nsf.gov/biblio/10501477-browser-based-simulation-novice-friendly-classroom-robotics) |
| Learners attacking each other's work | [Maestro](https://arxiv.org/html/2306.08238), for AI robustness |

**What we did not find:** one product that joins a belief ghost, an automatic belief breaker and a no-robot home check whose measurement feeds back into a robot simulator.

**How far to trust that:** it rests on nine web searches, read mostly as summaries rather than full papers. Do not advertise "first" or "only" without a proper review of research, products and patents.

## Risks

| Risk | Response |
|---|---|
| Wrong guess about what the learner believes | Say "your prediction fits this idea", ask them to confirm, and allow "none of these" |
| Showing the wrong idea makes it stick | Label the ghost clearly and always end on the true result |
| Home results are messy | Repeat three times and show the spread; never fail a learner for it |
| Child safety | Light objects, low ramps, an adult note for Juniors, no photos or location |
| Faked home measurements | Never use them for a badge or passport |
| More steps tire learners | Start with one lesson and measure drop-out |

## Build plan

> **Update, 1 January 2027:** the project now also plans an app where users create their own robots and rooms. If [03-app-plan.md](03-app-plan.md) is approved, its phases replace the order below. Reality Loop then becomes the core of that app, widened from one floor test to many places and several "reality checks". Predictions, two belief ghosts and three checks are in its phase 1, and are tested with people in phase 2. The steps below still describe how to prove the idea in C01.

### Step 0: fix what is broken

Start with problems 1–3 in [01-current-site.md](01-current-site.md). Replay codes matter most, because sharing work depends on codes that open correctly.

### Step 1: prove it in one lesson

Build Reality Loop for **C01 only**, with one wrong idea: "brakes always deliver what I ask".

Done when:

- the same input always gives the same result;
- it works offline on an old laptop;
- the learner can skip the home check and still earn the badge;
- the belief breaker reliably picks a floor that separates the wrong idea from the truth;
- the ramp check has been tried on at least three real surfaces, with its error written down.

### Step 2: test it with learners

Compare the current C01 with C01 plus Reality Loop.

| Question | Measure |
|---|---|
| Do they understand better? | Prediction error on a floor they have not seen |
| Does it last? | The same test a week later |
| Is it worth the time? | Minutes taken, and share who finish |
| Does the home check work? | Share who try it, and how close their second prediction is |

Agree the pass mark before the test. If unseen-floor predictions do not improve, change or drop the idea. Work with children needs parental consent and a privacy review first.

### Step 3: extend only if step 2 works

1. The other C01 ideas: speed, then load.
2. "One good run proves it" in R02.
3. Shareable "my world" missions.
4. The unseen-world check for the passport.

## Decisions made

1. **Ownership:** this improves RoboticsFlex itself; the requester is part of the project.
2. **First users:** everyone at home, not one age group.

### What "everyone at home" changes

One home experiment, with a different depth for each person. The ramp, the object and the tape stay the same.

| Who | What they do |
|---|---|
| Young child, with an adult | Guess where it stops, mark it with tape, try a slippery and a rough surface. No numbers |
| Junior 8–12 | Measure the distance, then guess again from a higher start |
| Maker 13–18 | Work out friction = height ÷ distance, and predict the next slide |
| Pro 19+ | Repeat ten times, give the spread, and explain what the model leaves out |

- **Family round:** everyone marks a guess before the same slide, then sees whose idea came closest. It works with one device, or none.
- **Plain start:** ask "Who is playing?", not for an account or an exact age.
- **Household objects only:** nothing to buy, and a swap for each item.
- **Safety:** light objects and low ramps, with an adult present for young children.

The site has no track for ages 5–7 yet; it is planned, pending adult-supervision and privacy design. Until then, young children join only alongside an adult and nothing about them is saved.

The first build still covers one lesson and one wrong idea. Test it with at least one person from each group, because "everyone" is the hardest audience to get right.

## Decisions still open

1. **Team agreement:** has the RoboticsFlex team agreed to try this in C01?
2. **Languages:** English only, or local languages from the start?
