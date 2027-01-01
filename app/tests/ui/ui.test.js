import assert from 'node:assert/strict';
import test from 'node:test';

import { validateScene } from '../../engine/index.js';
import { catalogue } from '../../parts/catalogue.js';
import { starters } from '../../parts/places.js';
import { getBoxStyle, getPackIcon, getSurfaceStyle } from '../../ui/pack-assets.js';
import {
  applyMeasuredGap,
  applyMeasuredLoad,
  applyMeasuredSurface,
  clearMeasuredSurface,
  computeFitCheck,
  computeSlipperyGrip,
  rankGroupGuesses,
} from '../../ui/reality-checks.js';
import { runInWorker } from '../../ui/sim-runner.js';
import { TEXT, formatCause, formatIssue, formatWarning } from '../../ui/text.js';
import { snapToGrid, svgToWorld, worldToSvg } from '../../ui/view-svg.js';

const ISSUE_CODES = [
  'NOT_READABLE', 'NOT_A_SCENE', 'TOO_BIG', 'NEEDS_NEWER_APP', 'UNKNOWN_VERSION',
  'MISSING', 'UNKNOWN_FIELD', 'WRONG_TYPE', 'OUT_OF_RANGE', 'TOO_MANY',
  'UNKNOWN_VALUE', 'UNKNOWN_PART', 'UNKNOWN_CARD', 'OTHERWISE_MUST_BE_LAST',
  'NO_RULES', 'CHALLENGE_HAS_RULES', 'NOT_SUPPORTED_YET', 'START_IS_BLOCKED',
];

const WARNING_CODES = [
  'TIPS_WHEN_BRAKING', 'FALLS_OVER_STANDING', 'NEVER_REACHED',
  'NEEDS_SENSOR', 'FASTER_THAN_ROBOT', 'NEVER_MOVES', 'NEVER_STOPS',
];

const CAUSE_CODES = [
  'SLID_TOO_FAR', 'BRAKED_TOO_LATE', 'DID_NOT_STOP', 'DOES_NOT_FIT',
  'CLIPPED_THE_SIDE', 'TIPPED_OVER', 'STOPPED_OUTSIDE_GOAL', 'TOO_CLOSE', 'OUT_OF_TIME',
];

const OUTCOME_CODES = ['passed', 'hit', 'tipped', 'stopped_outside_goal', 'too_close', 'out_of_time'];

test('TEXT covers every contract code cleanly', () => {
  for (const code of ISSUE_CODES) {
    const msg = formatIssue({ code, path: 'place.w', params: {} });
    assert.ok(msg && !msg.includes('undefined') && !msg.startsWith('Scene issue:'), `Missing issue text for ${code}`);
  }
  for (const code of WARNING_CODES) {
    const msg = formatWarning({ code, params: { rule: 0, brakingMs2: 4, tipsAtMs2: 3, balanceForwardM: 0.2, balanceHeightM: 0.3 } });
    assert.ok(msg && !msg.includes('undefined') && msg !== `Warning: ${code}`, `Missing warning text for ${code}`);
  }
  for (const code of CAUSE_CODES) {
    const msg = formatCause({
      code,
      params: {
        brakingSpeedMs: 1, gapM: 0.3, neededM: 0.5, grip: 0.1, speedMs: 1, rule: 0,
        part: 'load', robotWidthM: 0.64, openingM: 0.6, during: 'braking',
        neededMs2: 4, tipsAtMs2: 3, balanceHeightM: 0.4, goalDistanceM: 1,
        closestM: 0.05, minGapM: 0.1, timeLimitS: 60,
      },
    });
    assert.ok(msg && !msg.includes('undefined') && !msg.startsWith('Cause:'), `Missing cause text for ${code}`);
  }
  for (const o of OUTCOME_CODES) {
    assert.ok(TEXT.outcomes[o], `Missing outcome text for ${o}`);
  }
  assert.ok(TEXT.beliefs['brakes-always-work']);
  assert.ok(TEXT.beliefs['load-height-does-not-matter']);
});

test('SVG y-flip and 10 cm grid snap', () => {
  const { sx, sy } = worldToSvg(1.2, 3.0, 4.0);
  assert.equal(sx, 1.2);
  assert.equal(sy, 1.0);
  const back = svgToWorld(sx, sy, 4.0);
  assert.equal(back.x, 1.2);
  assert.equal(back.y, 3.0);
  assert.ok(Math.abs(snapToGrid(1.24) - 1.2) < 1e-9);
  assert.ok(Math.abs(snapToGrid(1.26) - 1.3) < 1e-9);
});

test('unknown place-pack kinds fall back to neutral styles', () => {
  assert.deepEqual(getBoxStyle('spaceship'), getBoxStyle('unknown'));
  assert.deepEqual(getSurfaceStyle('lava'), getSurfaceStyle('unknown'));
  assert.equal(getPackIcon('mars'), getPackIcon('unknown'));
});

test('reality checks: slippery median, measured surface, fit check, and group ranking', async () => {
  const slip = computeSlipperyGrip(20, [65, 67, 70]);
  assert.ok(slip);
  assert.equal(slip.medianGrip, 0.299);

  const measured = applyMeasuredSurface(starters.kitchen, slip.medianGrip);
  assert.equal(validateScene(measured, catalogue).ok, true);
  assert.equal(measured.place.surfaces.at(-1).kind, 'measured');
  const cleared = clearMeasuredSurface(measured);
  assert.equal(cleared.place.surfaces.some((s) => s.kind === 'measured'), false);

  const fitFail = computeFitCheck(0.64, 60);
  assert.equal(fitFail.fits, false);
  assert.ok(Math.abs(fitFail.marginCm - (-4)) < 1e-9);
  const fitPass = computeFitCheck(0.5, 60);
  assert.equal(fitPass.fits, true);

  const ranked = rankGroupGuesses(
    [{ playerIndex: 0, x: 1, y: 2 }, { playerIndex: 1, x: 3.6, y: 2 }],
    { x: 3.7, y: 2 },
  );
  assert.equal(ranked.find((r) => r.playerIndex === 1).isClosest, true);
  assert.equal(ranked.find((r) => r.playerIndex === 0).isClosest, false);

  const gapped = applyMeasuredGap(starters.library, 80);
  assert.equal(validateScene(gapped, catalogue).ok, true);
  assert.ok(Math.abs((gapped.place.boxes[1].y - (gapped.place.boxes[0].y + gapped.place.boxes[0].h)) - 0.8) < 0.02);

  const loaded = applyMeasuredLoad(starters.hospital, { massKg: 6, heightCm: 30, baseCm: 10 });
  assert.equal(validateScene(loaded, catalogue).ok, true);
  assert.equal(loaded.robot.load.mass, 6);
  assert.equal(loaded.robot.load.height, 0.3);
  assert.equal(loaded.robot.load.base, 0.1);

  const tipMsg = formatCause({
    code: 'TIPPED_OVER',
    params: { during: 'startingUp', neededMs2: 5, tipsAtMs2: 3, balanceHeightM: 0.4 },
  });
  assert.ok(!tipMsg.includes('startingUp') && tipMsg.includes('starting up'));
});

test('all three starters fail as expected and pass after their fix', async () => {
  const kOut = await runInWorker(starters.kitchen, catalogue);
  assert.equal(kOut.result.cause.code, 'SLID_TOO_FAR');
  assert.equal(kOut.ghost.belief, 'brakes-always-work');
  const kFixed = structuredClone(starters.kitchen);
  kFixed.rules[2].do.speed = 0.6;
  assert.equal((await runInWorker(kFixed, catalogue)).result.passed, true);

  const hOut = await runInWorker(starters.hospital, catalogue);
  assert.equal(hOut.result.cause.code, 'TIPPED_OVER');
  assert.equal(hOut.ghost.belief, 'load-height-does-not-matter');
  const hFixed = structuredClone(starters.hospital);
  hFixed.robot.load.base = 0.1;
  assert.equal((await runInWorker(hFixed, catalogue)).result.passed, true);

  const lOut = await runInWorker(starters.library, catalogue);
  assert.equal(lOut.result.cause.code, 'DOES_NOT_FIT');
  assert.equal(lOut.ghost, null);
  const lFixed = structuredClone(starters.library);
  lFixed.robot.load.width = 0.5;
  assert.equal((await runInWorker(lFixed, catalogue)).result.passed, true);
});
