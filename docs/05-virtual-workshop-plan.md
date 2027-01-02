# The virtual workshop

Written 1 January 2027. **Status: approved by the owner, and being built inside the new 3D app.** It extends the [app plan](03-app-plan.md). The [architecture](06-architecture-and-roadmap.md) describes the 3D app itself.

**Progress:** the engine side of W1 (wiring) is built and tested. Its screens are not.

**Owner's decision:** the whole process, from first part to finished robot, happens inside the app. Nobody buys or builds anything. A physical robot is a later decision (section 9).

## 1. The idea

> Learn to build a complete robot, with real-world parts, wires and code, without owning any of them.

Today the app starts with a finished robot. The workshop adds everything that comes before: choosing parts, putting them together, wiring, soldering and installing a program.

| Step | What the user does on screen | What they learn |
|---|---|---|
| 1. **Mission** | Picks a place and a job, such as "carry a jug to the table" | What the robot must be able to do |
| 2. **Parts** | Chooses a body, wheels, motors, chip, motor driver, battery and sensors | What each part is for, in plain words |
| 3. **Assemble** | Puts each part on the body | Weight, size and balance |
| 4. **Wire** | Connects the parts, one wire at a time | Power, ground and signals |
| 5. **Solder** | Practises a joint on screen (optional) | The order of steps, and what a bad joint does |
| 6. **Switch on** | Presses the power button | Finding faults before driving |
| 7. **Program** | Adds rule cards and sees the code they become | How rules turn into code |
| 8. **Install** | Loads the program onto the virtual chip | What "installing" means |
| 9. **Test** | Predicts, runs and fixes, in any place | Everything the app does today |
| 10. **Finish** | Saves and shares the complete robot | Parts, wiring, program and results in one file |

A beginner is guided one step at a time and can start from a half-built robot. Nothing is ever really broken: every mistake can be undone.

## 2. Mistakes must matter

This is what makes it more than a drawing tool. **The robot drives through the wires the user connected.** The program switches a pin on the chip, the signal follows the wire to the motor driver, and the driver turns the motor.

| If the user… | Then in the simulation… | The one clear reason |
|---|---|---|
| Swaps the two wires of the left motor | The robot spins instead of driving forward | "The left motor is turning backwards" |
| Forgets a ground wire | Nothing responds | "The chip and the motor driver do not share a ground" |
| Connects a motor straight to the chip | The chip shuts down | "A motor needs more current than a chip pin can give" |
| Connects the battery backwards | The power check stops it and shows what would burn | "Plus and minus are swapped" |
| Chooses a battery that is too weak | The chip restarts when the motors start | "The motors pulled the voltage too low" |
| Gives a sensor too much voltage | The sensor stops working until it is replaced | "This sensor takes 5 V at most; you gave it 6 V" |
| Leaves a poor solder joint | The part cuts out from time to time | "This joint is loose" |

The app keeps its promise of **one main cause, with numbers and a link to the fix.** It now covers wiring as well as driving.

## 3. Parts

Start small, and add parts as data, as with places.

| Part | First choices | What the simulator uses |
|---|---|---|
| Chip board | One Pico-type board | Pins, voltage, current limit |
| Motor driver | One two-motor driver | Current limit, voltage lost |
| Motors | Slow and strong; fast and weak | Speed, turning force, current |
| Wheels | Small, large | Size, grip |
| Battery | 4 × AA; a larger pack | Voltage, energy, weight |
| Distance sensor | One | Range, beam width, voltage |
| Body | Small, medium | Size, weight, mounting points |

- Parts are **generic but realistic**. Each value comes from a named datasheet, or is clearly marked as our own choice.
- **Our current robots are too heavy for these parts** (7.5 kg or more, without a load). The workshop needs smaller robots and smaller places to match. The three existing starters stay as they are, apart from small changes needed for 3D.

## 4. How deep the electronics go

We simulate what a beginner needs: what is connected, which voltage, how much current, and which direction. We **do not** simulate every electrical effect, as an engineer's tool would, and the app says so.

That keeps it fast on a phone, gives the same result everywhere, and allows one clear reason for each fault.

## 5. The virtual chip

| | First version | Later |
|---|---|---|
| What the user edits | Rule cards | Rule cards, or the code itself |
| What they see | Simple Python-style code made from the cards, with the running line highlighted | The same |
| What runs | The steps behind that code, through the user's own wiring | Real Python, inside the app |

The code is made by fixed rules, not AI, so the same cards always give the same code. The first version will say that the code is for reading; it cannot be edited yet.

Installing can fail in useful ways: no power, or a program that uses a sensor that is not connected.

## 6. Different depth for each person

| Who | Wiring | Soldering | Code |
|---|---|---|---|
| Young child, with an adult | Parts snap together; no wires | None | Pictures |
| Junior 8–12 | Coloured plugs that fit only the right way | A short game | Cards, with a peek at the code |
| Maker 13–18 | Separate wires and pins | Full steps | Cards and code side by side |
| Pro 19+ | Pins, voltages and currents | Full steps | Code and measurements |

Wiring is done by tapping one connection and then another, with a list for keyboards and screen readers. Dragging is never needed.

**On soldering:** a screen can teach the order of steps, the safety rules and what a good joint looks like. It cannot teach the hand skill, and the app should not claim that it does.

## 7. What makes us different

Other tools already cover parts of this. Tinkercad and Wokwi simulate circuits. [Cirkit Designer](https://www.cirkitdesigner.com/compare/best-arduino-simulators) says it can choose parts, wire them and write code. Robot simulators let users drive a finished robot.

We join them: **the robot you wired yourself has to do a job in your own place, and when it fails, you get one honest reason**, whether the cause is a wire, a battery, a rule or a wet floor. We have only read about these tools, not tried them, so do not claim to be "first" or "only".

## 8. Order of work

| Stage | Result | Done when |
|---|---|---|
| **W1. Wires that matter** | One small robot, ready assembled. The user wires it, switches it on and drives it. Five wiring mistakes give the right reason | A beginner finds and fixes a swapped motor wire without help |
| **W2. Chip and code** | Cards become visible code, installed on the virtual chip | The same cards always give the same code and the same run |
| **W3. Parts and assembly** | The user chooses and places parts. This replaces the robot builder in phase 1b | A robot built from nothing finishes a mission |
| **W4. Place builder, saving and sharing** | The rest of phases 1b and 1c, with the whole robot in the file | A shared robot runs the same on another device |
| **W5. Soldering and more parts** | Soldering practice, more sensors, motors and batteries | Agreed later |

**How this joins the 3D roadmap** (owner's decision, 1 January 2027: wiring first):

| 3D roadmap | Workshop stages added |
|---|---|
| Phase 1, core 3D loop | W1, as soon as a run can be shown in 3D |
| Phase 2, builders and sharing | W2, then W3 in place of the robot builder, then W4 |
| After phase 2 | W5 |

The old `app/` folder stays until the new app does everything it does.

**Start with W1.** It is the newest and riskiest part, and it shows quickly whether wiring is fun and clear on a phone.

**Changes to the engine in W1:** each wheel is driven on its own, through the wiring; battery and motor limits affect speed; new causes are added for electrical faults. This was first built on the old engine without changing any existing result, then moved to the 3D engine, where results differ slightly.

**Proposed split:** Claude builds the electrical model, part data, chip and code maker. Antigravity builds the workshop screens. The [engine contract](04-engine-contract.md) is extended and agreed first.

## 9. Later: a physical robot

Not part of this plan. Keeping the parts realistic leaves the door open at no extra cost. Findings from our research, for when it is needed:

- The [XRP Kit](https://www.sparkfun.com/products/27644) needs no tools to assemble, uses a Pico-type chip, and was $119.95 on 1 January 2027.
- Its [library](https://github.com/Open-STEM/XRP_MicroPython) has commands close to our rule cards. Its licence (GPL-3.0) needs advice before use.
- Chrome and Edge can install programs over USB. We found no evidence that iPhones can.
- A real robot will not behave exactly like the simulation, and every real test needs a person.

## 10. Main risks

| Risk | Response |
|---|---|
| Too much for a beginner | Guided steps, half-built starters, and a level where parts snap together |
| Wiring is fiddly on a phone | Tap and tap, large targets, zoom; test in W1 |
| It grows without end | One stage at a time; a part is added only if it teaches something new |
| People think it replaces real electronics training | Say on screen what is simplified, and never say that a real circuit is safe |
