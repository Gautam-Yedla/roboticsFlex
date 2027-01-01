// All on-screen words for RoboticsFlex Phase 1a live here so the app can be translated from one file.

const fmt = (n, d = 2) => (typeof n === 'number' && Number.isFinite(n) ? Number(n.toFixed(d)) : '—');

export const TEXT = {
  app: {
    title: 'RoboticsFlex',
    tagline: 'Build a robot that has to survive your place',
    safetyNotice: 'Learning simulator only — not proof that a real robot is safe.',
    olderEngineNotice: (sceneVer, engineVer) =>
      `Made with an older engine (${sceneVer}, current ${engineVer}); the result may differ.`,
    simDisclaimer: 'Version 1 omits suspension, tyre wear, bumps, air drag, and animated falls.',
  },

  depths: {
    young: { label: 'Young child (with adult)', hint: 'Pictures and simple choices' },
    junior: { label: 'Junior (8–12)', hint: 'Simple numbers and rules' },
    maker: { label: 'Maker (13–18)', hint: 'Exact values and limits' },
    pro: { label: 'Pro (19+)', hint: 'All physics numbers and fingerprints' },
  },

  starters: {
    kitchen: { name: 'Kitchen', subtitle: 'Slippery soapy patch in front of the table' },
    hospital: { name: 'Hospital', subtitle: 'Tall medical load approaching a door' },
    library: { name: 'Library', subtitle: 'Wide basket between two bookshelves' },
    unknown: { name: 'Custom place', subtitle: 'Ready-made or shared place' },
  },

  nav: {
    place: '1. Place & Robot',
    rules: '2. Rules & Load',
    predict: '3. Predict',
    run: '4. Run & Result',
    checks: 'Reality Checks',
  },

  labels: {
    starterPicker: 'Starter place',
    whoIsPlaying: 'View level',
    loadSection: 'Load on top of the robot',
    noLoad: 'No load',
    loadMass: 'Load mass (kg)',
    loadWidth: 'Load width (m)',
    loadLength: 'Load length (m)',
    loadHeight: 'Load height (m)',
    loadBase: 'Height above deck (m)',
    loadForward: 'Forward shift (m)',
    balancePreview: 'Side balance preview',
    rulesSection: 'Rule cards (top match wins)',
    addRule: 'Add rule',
    moveUp: 'Up',
    moveDown: 'Down',
    removeRule: 'Delete',
    whenLabel: 'When',
    doLabel: 'Do',
    whenTypes: {
      near: 'Something is closer than',
      atGoal: 'I am at the goal',
      otherwise: 'Otherwise (always last)',
    },
    dirs: { front: 'front', left: 'left', right: 'right' },
    doTypes: {
      stop: 'Stop',
      goToGoal: 'Go to goal at',
      forward: 'Go forward at',
    },
    speedUnit: 'm/s',
    distUnit: 'm',
    predictTitle: 'Predict before you run',
    predictTapHint: 'Tap the map (snaps to 10 cm) or enter X/Y below, then confirm your pin.',
    predictOutcomeLabel: 'What do you think will happen?',
    predictChoosePlaceholder: 'Choose an outcome…',
    predictSure: 'Sure',
    predictNotSure: 'Not sure',
    pinX: 'Pin X (m)',
    pinY: 'Pin Y (m)',
    pinConfirm: 'Confirm pin',
    pinConfirmed: 'Pin confirmed',
    pinClear: 'Clear pin',
    pinCoords: (x, y) => `Pin: (${fmt(x, 1)} m, ${fmt(y, 1)} m)`,
    predictSkip: 'Skip & run',
    groupRoundToggle: 'Group round (everyone guesses on this device)',
    groupAddPlayer: 'Add person',
    groupPlayerName: (i) => `Person ${i}`,
    groupClear: 'Clear guesses',
    runButton: 'Run simulation',
    pauseButton: 'Pause',
    playButton: 'Play',
    stepButton: 'Step',
    resetButton: 'Restart',
    frameCounter: (cur, total) => `Frame ${cur} / ${total}`,
    goalMapLabel: 'GOAL',
    ghostMapLabel: 'Ghost',
    distanceAway: (m) => `${fmt(m)} m away`,
    showGhost: 'Show belief ghost',
    ghostBanner: 'Ghost = what this idea would expect (not real physics)',
    trueResultBanner: 'True simulator result',
    soloPredictionTitle: 'Your prediction vs result',
    soloGuessed: (outcome, sureText) => `You guessed: ${outcome} (${sureText})`,
    soloNoOutcome: 'No outcome chosen.',
    soloActual: (outcome) => `It did: ${outcome}`,
    soloPinError: (m) => `Your pin was ${fmt(m)} m away from where it stopped.`,
    soloNoPin: 'No stop pin placed.',
    whatHappened: 'What happened',
    fixButton: (fix) => ({
      rules: 'Fix in Rules',
      robot: 'Fix in Robot & Load',
      place: 'Fix in Place',
    }[fix] || 'Edit & try again'),
    groupResultsTitle: 'Group round guesses (closest to stop spot)',
    closestGuess: 'Closest!',
    fingerprints: 'Fingerprints',
    sceneFingerprint: 'Scene',
    runFingerprint: 'Run',
    zoomIn: 'Zoom +',
    zoomOut: 'Zoom −',
    zoomReset: 'Reset view',
    roomListToggle: 'Text list of everything in the place',
    realityChecksTitle: 'Reality checks (5-minute home tests)',
    applyMyFloor: 'Use my measured surface in this place',
    clearMyFloor: 'Remove measured surface',
    applyMeasuredGap: 'Use this gap in this place',
    applyMeasuredLoad: 'Use this load on the robot',
    openSceneBtn: 'Open shared JSON',
    copySceneBtn: 'Copy scene JSON',
  },

  surfaces: {
    dry: 'Dry tile',
    wet: 'Wet floor',
    soapy: 'Soapy patch',
    ice: 'Ice',
    measured: 'My measured floor',
  },

  boxes: {
    table: 'Table',
    door: 'Doorway',
    shelf: 'Bookshelf',
    unknown: 'Obstacle',
  },

  outcomes: {
    passed: 'Passed! Stopped safely inside the goal.',
    hit: 'Crashed into an obstacle or wall.',
    tipped: 'Tipped over!',
    stopped_outside_goal: 'Stopped outside the goal.',
    too_close: 'Reached the goal, but passed too close to an obstacle.',
    out_of_time: 'Ran out of time before stopping at the goal.',
  },

  tipDuring: {
    braking: 'braking',
    startingUp: 'starting up',
    turning: 'turning',
    standing: 'standing still',
  },

  beliefs: {
    'brakes-always-work': {
      title: 'Belief ghost: "Brakes always deliver what I ask"',
      explain: 'The ghost ignores slippery floors and stops as if grip were unlimited.',
    },
    'load-height-does-not-matter': {
      title: 'Belief ghost: "Load height does not matter"',
      explain: 'The ghost drives with the same grip, but never tips over from a tall load.',
    },
  },

  causes: {
    SLID_TOO_FAR: (p) =>
      `Slid too far: started braking at ${fmt(p.brakingSpeedMs)} m/s with ${p.gapM !== null ? `${fmt(p.gapM)} m` : 'no sensor'} gap, but on grip ${fmt(p.grip)} it needed ${fmt(p.neededM)} m to stop.`,
    BRAKED_TOO_LATE: (p) =>
      `Braked too late: started braking at ${fmt(p.brakingSpeedMs)} m/s with only ${p.gapM !== null ? `${fmt(p.gapM)} m` : 'no sensor'} gap.`,
    DID_NOT_STOP: (p) =>
      `Did not stop in time: hit at ${fmt(p.speedMs)} m/s while rule #${(p.rule ?? 0) + 1} was active.`,
    DOES_NOT_FIT: (p) =>
      `Does not fit: the ${p.part === 'load' ? 'load' : 'chassis'} is ${fmt(p.robotWidthM)} m wide, which is wider than the ${fmt(p.openingM)} m opening.`,
    CLIPPED_THE_SIDE: (p) =>
      `Clipped the side: the ${fmt(p.robotWidthM)} m robot can fit through the ${fmt(p.openingM)} m gap, but approached off-line.`,
    TIPPED_OVER: (p) =>
      p.during === 'standing'
        ? `Tipped over while standing still: balance point (${fmt(p.balanceHeightM)} m high) is outside the wheel support.`
        : `Tipped over while ${TEXT.tipDuring[p.during] || p.during}: needed ${fmt(p.neededMs2)} m/s², but with balance height ${fmt(p.balanceHeightM)} m it tips above ${fmt(p.tipsAtMs2)} m/s².`,
    STOPPED_OUTSIDE_GOAL: (p) =>
      `Stopped ${fmt(p.goalDistanceM)} m away from the goal on rule #${(p.rule ?? 0) + 1}.`,
    TOO_CLOSE: (p) =>
      `Passed too close: closest clearance was ${fmt(p.closestM)} m (minimum required: ${fmt(p.minGapM)} m).`,
    OUT_OF_TIME: (p) =>
      `Ran out of time (${fmt(p.timeLimitS, 0)} s) with ${fmt(p.goalDistanceM)} m left to the goal.`,
  },

  warnings: {
    TIPS_WHEN_BRAKING: (p) =>
      `Hard braking (${fmt(p.brakingMs2)} m/s²) will tip this robot (tips above ${fmt(p.tipsAtMs2)} m/s²).`,
    FALLS_OVER_STANDING: (p) =>
      `Load is shifted too far (${fmt(p.balanceForwardM)} m); the robot will fall over standing still.`,
    NEVER_REACHED: (p) => `Rule #${(p.rule ?? 0) + 1} can never be reached because an earlier card always matches first.`,
    NEEDS_SENSOR: (p) => `Rule #${(p.rule ?? 0) + 1} needs a distance sensor, which this robot does not have.`,
    FASTER_THAN_ROBOT: (p) => `Rule #${(p.rule ?? 0) + 1} asks for more speed than this motor and wheel can reach.`,
    NEVER_MOVES: () => 'No rule ever tells the robot to move.',
    NEVER_STOPS: () => 'No rule tells the robot to stop.',
  },

  issues: {
    NOT_READABLE: 'Could not read that scene text.',
    NOT_A_SCENE: 'That file is not a valid RoboticsFlex scene.',
    TOO_BIG: 'Scene file is too large.',
    NEEDS_NEWER_APP: 'This scene was made for a newer version of the app.',
    UNKNOWN_VERSION: 'Unknown scene format version.',
    MISSING: (p, path) => `Missing required field: ${path || 'unknown'}.`,
    UNKNOWN_FIELD: (p, path) => `Unknown field in scene: ${path || 'unknown'}.`,
    WRONG_TYPE: (p, path) => `Wrong value type at ${path || 'unknown'}.`,
    OUT_OF_RANGE: (p, path) => `Value out of allowed range at ${path || 'unknown'}.`,
    TOO_MANY: (p, path) => `Too many items at ${path || 'unknown'}.`,
    UNKNOWN_VALUE: (p, path) => `Unknown option at ${path || 'unknown'}.`,
    UNKNOWN_PART: (p, path) => `Unknown robot part at ${path || 'unknown'}.`,
    UNKNOWN_CARD: (p, path) => `Unknown rule card at ${path || 'unknown'}.`,
    OTHERWISE_MUST_BE_LAST: 'The "Otherwise" rule must always be the last card.',
    NO_RULES: 'Add at least one rule before running.',
    CHALLENGE_HAS_RULES: 'A challenge scene cannot include solution rules.',
    NOT_SUPPORTED_YET: 'That feature is planned for a later phase.',
    START_IS_BLOCKED: 'The robot starts on top of an obstacle or wall.',
  },

  realityChecks: {
    slippery: {
      title: '1. Slippery check (ramp & eraser)',
      safety: 'Use a light object (like an eraser) and a low book ramp. Adult present for young children.',
      honestNote: 'Measures your eraser on your floor — not a rubber robot wheel. Tested as "a floor as slippery as your eraser test".',
      steps: 'Prop a book up to height H, let the eraser slide down and across the floor, and measure distance D from directly below the start.',
      heightLabel: 'Ramp height H (cm)',
      trialsLabel: 'Three slide distances D (cm)',
      medianLabel: (grip) => `Middle grip value: ${fmt(grip)}`,
    },
    fit: {
      title: '2. Fit check (doorway / gap)',
      safety: 'Use a ruler or tape measure across a doorway or between two books.',
      honestNote: 'Checks whether your robot + load width is narrower than the real gap you measured, and can apply that gap to the place.',
      gapLabel: 'Measured opening width (cm)',
      robotWidthLabel: (w) => `Your robot + load width: ${fmt(w * 100, 1)} cm`,
      verdictFit: (marginCm) => `Fits with ${fmt(marginCm, 1)} cm to spare.`,
      verdictNoFit: (shortCm) => `Too wide by ${fmt(shortCm, 1)} cm! Narrow the load or chassis.`,
    },
    tip: {
      title: '3. Tip check (tall load)',
      safety: 'Test with an empty plastic cup or small box on a book.',
      honestNote: 'Enter your real object’s mass and height to see if it tips under braking, and apply it to the robot.',
      massLabel: 'Object mass (kg)',
      heightLabel: 'Object height (cm)',
      baseLabel: 'Height above deck (cm)',
      tiltNote: (balH, maxBrake, tipBrake) =>
        `Balance height: ${fmt(balH, 2)} m. Tips above ${fmt(tipBrake, 2)} m/s² braking (motor max ${fmt(maxBrake, 2)} m/s²).`,
    },
  },
};

export function formatIssue(issue) {
  const entry = TEXT.issues[issue.code];
  if (typeof entry === 'function') return entry(issue.params || {}, issue.path);
  return entry || `Scene issue: ${issue.code}`;
}

export function formatWarning(warning) {
  const entry = TEXT.warnings[warning.code];
  if (typeof entry === 'function') return entry(warning.params || {});
  return `Warning: ${warning.code}`;
}

export function formatCause(cause) {
  if (!cause) return '';
  const entry = TEXT.causes[cause.code];
  if (typeof entry === 'function') return entry(cause.params || {});
  return `Cause: ${cause.code}`;
}
