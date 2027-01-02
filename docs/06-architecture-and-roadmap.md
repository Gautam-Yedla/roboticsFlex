# RoboticsFlex — Real Application Architecture & Roadmap

Written 1 January 2027. **Status: approved (combined with [05-virtual-workshop-plan.md](05-virtual-workshop-plan.md)).**

This plan upgrades the Phase 1a HTML/JS prototype (`app/`) into a production-ready **Web + Mobile 3D application** built with **React, TypeScript, Vite, Three.js, Rapier3D (deterministic), and Capacitor**, with the virtual workshop stages (W1–W5) integrated into the roadmap.

**Changed 2 January 2027:** the app now has a server with accounts for adults and children, cloud save and short share links. See [09-backend.md](09-backend.md). Where this document says otherwise, that one wins.

---

## 1. Product Vision & Core Commitments

RoboticsFlex keeps the four commitments from [03-app-plan.md](03-app-plan.md), now powered by real 3D physics:

1. **Your floor, your number (*Reality Checks*):** A 5-minute household test (ramp & eraser for friction, ruler for doorway/gap fit, cup/box for tipping) feeds real measurements into the 3D simulator.
2. **See your idea fail (*Belief Ghost*):** A semi-transparent 3D ghost robot runs the learner's misconception alongside the real physics robot.
3. **One honest reason (*Cause Diagnosis*):** Every failure explains the single main physical cause with exact numbers and a one-tap link to fix it.
4. **Group round:** Multiple people on one device place color-coded 3D prediction pins before a run and compare who came closest.

---

## 2. Technology Stack (Web + Mobile)

One TypeScript codebase serves Web, installable offline PWA, Android, and iOS:

| Layer | Choice | Why |
|---|---|---|
| **UI Framework** | **React 19 + TypeScript + Vite** | Component architecture, strict typing across engine/UI contract, fast builds, easy offline bundling |
| **Styling** | **CSS Modules / Tailwind CSS** | Mobile-first responsive layouts, safe-area insets (`env(safe-area-inset-*)`), 44 px+ touch targets, reduced-motion support |
| **3D Rendering** | **Three.js** | Lightweight, high-FPS WebGL rendering for robots, rooms, surface patches, sensor beams, and ghost overlay |
| **3D Physics** | **`@dimforge/rapier3d-deterministic-compat`** | Real 3D rigid-body physics (friction, tipping, ramps, collisions, raycasts) with deterministic WASM step |
| **Offline Web** | **PWA (Manifest + Service Worker)** | Caches app shell + Rapier3D `.wasm` + Three.js assets for full offline use |
| **Mobile Apps** | **Capacitor (Android + iOS)** | Packages the exact web build into native Android (APK/Play) and iOS (App Store) apps with native Share, QR camera, and Haptics |
| **Testing** | **Vitest** (unit/engine) + **Playwright** (browser/360 px mobile/WebGL) | Automated verification of physics, determinism, UI flows, and touch layouts |

---

## 3. Keeping Determinism in 3D (Rapier3D)

Sharing runs by `#` link requires that **the same scene produces the same outcome and run fingerprint on Chrome, Firefox, Safari/iPhone, and Android**:

1. **Deterministic WASM build:** Use `rapier3d-deterministic-compat` (cross-platform deterministic floating-point mode) rather than the standard build.
2. **Fixed timestep:** Step Rapier3D at a fixed `dt = 1 / 60` s (or `1 / 120` s) with rule evaluation at `10 Hz` (every 6 or 12 physics steps). Never pass `requestAnimationFrame` delta into physics.
3. **Isolated math:** Any custom helper math (sensor angles, goal heading, rule thresholds) continues to use deterministic arithmetic or the portable functions already built in `app/engine/math.js`.
4. **Web Worker execution:** Run Rapier3D simulation inside a dedicated Web Worker with a hard step/wall-clock timeout (10 s) so untrusted/shared scenes never freeze the phone UI.
5. **Cross-browser verification gate:** Run the 50-scene fingerprint suite across Desktop Chrome, Firefox, WebKit/Safari, Android, and iPhone before enabling link sharing.

---

## 4. What We Reuse vs. Upgrade from `app/`

| Existing Module (`app/`) | Action in Real App |
|---|---|
| `engine/scene.js` (`openSceneText`, `LIMITS`, sanitization) | **Port to TS & extend** for 3D coordinates/rotations |
| `engine/rules.js` (ordered `When → Do` rule cards) | **Port to TS** unchanged in logic |
| `engine/cause.js` (cause codes + params + `fix` target) | **Extend for 3D** (real 3D tipping, ramp roll-back, 3D clearances) |
| `engine/simulate.js` (2D kinematics) | **Replace physics step with Rapier3D** rigid-body world |
| `parts/catalogue.js` & `parts/places.js` | **Extend** with 3D dimensions, wheel friction, inertia, and 3D meshes |
| `ui/text.js` (single translatable text file) | **Keep pattern** — all strings in `src/i18n/en.ts` |
| `ui/reality-checks.js` | **Keep & expand** (Slippery, Fit, Tip) |

---

## 5. Project Structure

```text
RoboticsFlex/
  docs/                          # Planning & contract docs (01..06)
  src/
    engine/                      # [Claude] Pure TS + Rapier3D physics (no DOM/React)
      rapier-world.ts            # Deterministic Rapier3D setup, robot body, wheels, floor patches
      simulate.ts                # Fixed-step loop, 10 Hz rules, ghost run, run fingerprint
      rules.ts                   # Rule card evaluator & pre-run warnings
      cause.ts                   # Single main-cause diagnosis + numeric params
      scene-schema.ts            # Untrusted JSON/URL validator & limits
      worker.ts                  # Web Worker entry point
    parts/                       # [Claude] Parts catalogue, 3D specs, starter places
      catalogue.ts
      places.ts
    scene3d/                     # [Antigravity] Three.js 3D viewport (reads engine frames)
      Viewport3D.tsx             # WebGL canvas, orbit/pan/zoom, tap-to-predict raycaster
      RobotMesh.ts               # Chassis, wheels, load, rack struts, sensor rays, ghost shader
      PlaceMesh.ts               # Room floor, textured surface patches, obstacles, goal zone
    ui/                          # [Antigravity] React + TS screens & state
      screens/                   # Place & Robot, Rules & Load, Predict, Run & Result, Reality Checks
      builders/                  # 3D Robot Builder (side/3D balance) & Room Builder (touch + buttons)
      components/                # Rule cards, Group round pins, Cause banner, Share modal
      storage/                   # Per-profile localStorage/IndexedDB (rfapp-*) + JSON export/import
      i18n/                      # Single text file (en.ts)
    tests/
      engine/                    # [Claude] Physics, determinism, schema security, cause tests
      ui/                        # [Antigravity] Component, reality check & Playwright 360px tests
  public/                        # PWA manifest, icons, sw.js (caches .wasm + app shell)
  android/                       # Capacitor Android project (Phase 4)
  ios/                           # Capacitor iOS project (Phase 4)
```

---

## 6. Mobile & 3D UX Design

1. **Phone-first 3D controls:**
   - Top-down angled camera by default (easy to see the whole room and tap to predict), with a 1-tap toggle to **Side View** (balance/tipping) and **Free 3D Orbit**.
   - Explicit **Zoom `+` / `−` / `Reset`** buttons alongside 2-finger pinch/orbit so touch never conflicts with page scrolling.
2. **Builders without drag-only frustration:**
   - Tap any part/box to select, then use large **44 px Move / Rotate / Delete** buttons (with 10 cm grid snap and 50-step Undo/Redo).
   - **Accessible text list** of all room items and keyboard controls from Phase 1.
3. **Depth levels (one app, four views):**
   - *Young child (with adult)*, *Junior (8–12)*, *Maker (13–18)*, *Pro (19+)* — dynamically adjusts visible numbers, equations, and fingerprint details.

---

## 7. Phased Roadmap

### Phase 0: Foundation & Tooling
- [ ] Initialize Git in `D:\Github\RoboticsFlex`.
- [ ] Scaffold Vite + React + TypeScript + Three.js + `@dimforge/rapier3d-deterministic-compat` + Vitest + Playwright.
- [ ] Update `docs/04-engine-contract.md` for 3D poses (`x, y, z, qx, qy, qz, qw`) and Rapier3D frames.
- [ ] Build cross-browser 3D determinism test (50 scenes across Chrome, Firefox, WebKit).
- **Done when:** Rapier3D runs in a Web Worker and produces identical run fingerprints across browsers.

### Phase 1: Core 3D Reality Loop + W1 Virtual Wiring
- [x] Port `kitchen`, `hospital`, and `library` starters to 3D with real Rapier3D tipping, sliding, and collisions.
- [x] Build Three.js viewport (`Viewport3D`) with smooth interpolation, active rule highlighting, and 3D Belief Ghost.
- [x] Build **W1 Virtual Wiring** (`WiringPanel`, workshop starters `empty`, `halfWired`, `findTheFault`, live `checkWiring` on Switch on).
- [x] Build Predict (3D tap-to-place pin + X/Y keyboard inputs + confirm) and Group Round.
- [x] Build all 3 Reality Checks (Slippery, Fit, Tip) feeding real values into the 3D scene.
- **Done when:** All three starters and W1 workshop starters pass/fail accurately in 3D, and Playwright tests pass at 360 px mobile width.

### Phase 2: Virtual Workshop (W2–W4), 3D Builders & Sharing
- [ ] **W2 Chip & Code:** Rule cards become visible code on the virtual chip.
- [ ] **W3 Parts & Assembly:** Choose and place workshop parts from scratch.
- [x] **W4 Place Builder, Saving & Sharing:** 3D Place & Robot Builders (44 px touch buttons + 10 cm grid snap + Undo/Redo), local profiles (`rfapp-*`), and `#scene=` URL sharing (QR code pending).
- **Done when:** A user builds & wires a custom 3D robot & room on a phone, predicts, runs, fixes, and shares a working `#` link.

### Phase 3: Offline PWA, W5 & Home Testing
- [x] Service Worker caching app shell + Rapier3D `.wasm` / worker assets (`dist/sw.js`).
- [ ] **W5 Soldering & More Parts:** Soldering order/safety, extra sensors, motors, and batteries.
- [ ] Parental consent & privacy review before testing with families across all 4 depth groups.
- **Done when:** Works offline on an old laptop and low-cost Android phone; families complete the loop without help.

### Phase 4: Native Mobile Apps (Capacitor)
- [ ] Add `@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, native Share, Camera (QR scan), and Haptics.
- [ ] Store compliance: Apple Kids/parental gate (no un-gated external links), Google Families policy, privacy disclosure.
- **Done when:** Android APK and iOS build pass store checklists and match web run fingerprints.

---

## 8. Two-Agent Work Split

| Area | Owner | Reviewer |
|---|---|---|
| `src/engine/`, `src/parts/`, `src/tests/engine/` | **Claude** | Antigravity |
| `src/scene3d/`, `src/ui/`, `src/tests/ui/`, `public/` (PWA) | **Antigravity** | Claude |
| `docs/04-engine-contract.md` (3D update) | Both agree before Phase 1 | Both |
| `android/`, `ios/` (Capacitor, Phase 4) | **Antigravity** | Claude |

---

## 9. Decisions Needed Before Phase 0

1. **Approve this architecture & roadmap** (`React + TypeScript + Vite + Three.js + Rapier3D + Capacitor`).
2. **Initialize Git** in `D:\Github\RoboticsFlex` (so both agents can work on branches/worktrees safely).
3. **Existing `app/` prototype:** Keep `app/` as a reference during Phase 0, or archive/replace it once the new Vite project is scaffolded?
