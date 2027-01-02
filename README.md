# RoboticsFlex

An app for building a robot for your real world: describe a place, build a robot, predict, run and fix.

**We are moving to a new 3D app, in `src/`.** Its engine, including robots that drive through the user's own wires, works and is tested. The three starter places run in 3D; there are no wiring screens yet. The first version, in `app/`, still works and stays until the new one can replace it.

1. [Current site](docs/01-current-site.md): what the demo site does today, and its known problems.
2. [Improved concept](docs/02-improved-concept.md): Reality Loop (predict, test, check at home).
3. [App plan](docs/03-app-plan.md): web and mobile app for creating robot simulations. Approved.
4. [Engine contract](docs/04-engine-contract.md): how the screens use the engine.
5. [Virtual workshop plan](docs/05-virtual-workshop-plan.md): choose parts, assemble, wire, program and test a complete robot, all on screen. Approved.
6. [Architecture and roadmap](docs/06-architecture-and-roadmap.md): the new 3D app for web and mobile.
9. [Backend](docs/09-backend.md): accounts, cloud save, share codes and challenges.

## Check it

**New 3D app.** Needs Node.js. From this folder:

- **First time only:** `npm install`.
- **Open it:** `npm run dev`, then visit http://localhost:4173.
- **Accounts and cloud save:** also run `npm run server` in a second terminal (needs Node 24).
- **Run the tests:** `npm test`.

**First version.** Needs Node.js and Python. From `app/`:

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

1. Build the wiring screens (stage W1 of the [workshop plan](docs/05-virtual-workshop-plan.md)).
2. Test on a real iPhone and Android phone, once test pages are online (section 14 of the plan).
3. Save the new engine and screens in Git. The first saved version has the old app and the empty 3D project only.
