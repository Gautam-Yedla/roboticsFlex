# RoboticsFlex

An app for building a robot for your real world: describe a place, build a robot, predict, run and fix.

**The engine and the first screens (phase 1a) work in Chrome and WebKit. Real phones are not tested yet.**

1. [Current site](docs/01-current-site.md): what the demo site does today, and its known problems.
2. [Improved concept](docs/02-improved-concept.md): Reality Loop (predict, test, check at home).
3. [App plan](docs/03-app-plan.md): web and mobile app for creating robot simulations. Approved.
4. [Engine contract](docs/04-engine-contract.md): how the screens use the engine.
5. [Virtual workshop plan](docs/05-virtual-workshop-plan.md): choose parts, assemble, wire, program and test a complete robot, all on screen. **Waiting for approval.**

## Check it

Needs Node.js and Python; there is nothing else to install. From `app/`:

- **Open the app:** run `python -m http.server 8080 --bind 127.0.0.1`, then visit http://127.0.0.1:8080. Press Ctrl+C to stop.
- **Run the tests:** `npm test`.

## Where we are (1 January 2027)

**Decided**

- It must work for many situations, not one room or one problem. Places are built from shared blocks: surface, space, load, slope and more.
- The whole process is virtual, from parts to finished robot. A physical robot is a later decision.
- Users create both places and their own robots. Behaviour uses rule cards; code comes later.
- It is for everyone. The first tests are with people at home.
- The owner builds it with Claude and Antigravity. No deadline. English for now.
- The original site's source code is not available, so the app is built separately in this folder.

**Next**

1. The owner tries phase 1a, and decides on the [virtual workshop plan](docs/05-virtual-workshop-plan.md).
2. Test on a real iPhone and Android phone, once test pages are online (section 14 of the plan).
3. Set up Git. Postponed by the owner; until then there is no history to go back to.
