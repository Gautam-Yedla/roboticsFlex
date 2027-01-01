// Phase 1a UI controller: starter picker, rules & load editor, predict/group round, playback + ghost, reality checks.

import { ENGINE_VERSION, LIMITS, checkScene, openSceneText } from '../engine/index.js';
import { catalogue } from '../parts/catalogue.js';
import { starters } from '../parts/places.js';
import { PLAYER_COLORS, getPackIcon } from './pack-assets.js';
import {
  applyMeasuredGap,
  applyMeasuredLoad,
  applyMeasuredSurface,
  clearMeasuredSurface,
  computeFitCheck,
  computeSlipperyGrip,
  rankGroupGuesses,
} from './reality-checks.js';
import { runInWorker } from './sim-runner.js';
import { TEXT, formatCause, formatIssue, formatWarning } from './text.js';
import { renderPlaceSvg, renderSideBalanceSvg, snapToGrid, svgToWorld } from './view-svg.js';

const state = {
  depth: 'junior',
  tab: 'place',
  starterKey: 'kitchen',
  scene: structuredClone(starters.kitchen),
  zoom: 1,
  pan: { x: 0, y: 0 },
  panDrag: null,
  showRoomList: false,
  predictOutcome: '',
  predictSure: true,
  predictionSkipped: false,
  pinConfirmed: false,
  groupMode: false,
  activePlayer: 0,
  playerCount: 2,
  guesses: [],
  runOutput: null,
  runToken: 0,
  runError: null,
  frameIdx: 0,
  playing: false,
  showGhost: true,
  rafId: null,
  lastTick: 0,
  slipperyHeightCm: 20,
  slipperyTrialsCm: [65, 67, 70],
  fitGapCm: 60,
  tipMassKg: 10,
  tipHeightCm: 40,
  tipBaseCm: 55,
  sceneInputError: null,
};

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

function currentCheck() {
  return checkScene(state.scene, catalogue);
}

function stopPlayback() {
  state.playing = false;
  if (state.rafId) cancelAnimationFrame(state.rafId);
  state.rafId = null;
}

function startPlaybackLoop() {
  stopPlayback();
  if (!state.runOutput?.ok) return;
  const maxIdx = Math.max(
    state.runOutput.frames.length,
    state.showGhost && state.runOutput.ghost ? state.runOutput.ghost.frames.length : 0,
  ) - 1;
  if (state.frameIdx >= maxIdx) state.frameIdx = 0;

  state.playing = true;
  state.lastTick = performance.now();
  const tick = (now) => {
    if (!state.playing) return;
    if (now - state.lastTick >= 50) {
      state.lastTick = now;
      const limit = Math.max(
        state.runOutput.frames.length,
        state.showGhost && state.runOutput.ghost ? state.runOutput.ghost.frames.length : 0,
      ) - 1;
      if (state.frameIdx < limit) {
        state.frameIdx++;
        drawMap();
        updateRunPanel();
      } else {
        state.playing = false;
        updateRunPanel();
        return;
      }
    }
    state.rafId = requestAnimationFrame(tick);
  };
  state.rafId = requestAnimationFrame(tick);
}

function preserveFocus(renderFn) {
  const active = document.activeElement;
  const focusKey = active?.dataset?.focusKey || (active?.id ? `#${active.id}` : null);
  renderFn();
  if (!focusKey) return;
  const target = focusKey.startsWith('#')
    ? $(focusKey.slice(1))
    : document.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
  if (target && typeof target.focus === 'function') target.focus();
}

function switchStarter(key) {
  stopPlayback();
  state.runToken++;
  state.starterKey = key;
  state.scene = structuredClone(starters[key]);
  state.runOutput = null;
  state.runError = null;
  state.frameIdx = 0;
  state.guesses = [];
  state.predictOutcome = '';
  state.predictionSkipped = false;
  state.pinConfirmed = false;
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  state.sceneInputError = null;
  renderAll();
}

function drawMap() {
  const check = currentCheck();
  if (!check.robot) return;
  const svg = $('place-svg');
  svg.classList.toggle('map-interactive', state.tab === 'predict' || state.zoom > 1);

  const frames = state.runOutput?.ok ? state.runOutput.frames : null;
  const frame = frames ? frames[Math.min(state.frameIdx, frames.length - 1)] : null;
  const ghostFrames = state.showGhost && state.runOutput?.ghost ? state.runOutput.ghost.frames : null;
  const ghostFrame = ghostFrames ? ghostFrames[Math.min(state.frameIdx, ghostFrames.length - 1)] : null;

  renderPlaceSvg(svg, {
    scene: state.scene,
    robotInfo: check.robot,
    frame,
    ghostFrame,
    guesses: state.guesses,
    zoom: state.zoom,
    pan: state.pan,
  });

  if (state.showRoomList) {
    const p = state.scene.place;
    const listWrap = $('room-text-list');
    listWrap.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = `${TEXT.labels.roomListToggle}:`;
    const ul = document.createElement('ul');
    for (let i = 0; i < p.boxes.length; i++) {
      const b = p.boxes[i];
      const li = document.createElement('li');
      li.textContent = `${TEXT.boxes[b.kind] || TEXT.boxes.unknown} #${i + 1} (${b.w}×${b.h} m)`;
      ul.appendChild(li);
    }
    for (const s of p.surfaces) {
      const li = document.createElement('li');
      li.textContent = `${TEXT.surfaces[s.kind] || TEXT.surfaces.dry} (${s.w}×${s.h} m)`;
      ul.appendChild(li);
    }
    listWrap.append(title, ul);
  }
}

function addBanner(container, cls, text) {
  const div = document.createElement('div');
  div.className = `banner ${cls}`;
  div.textContent = text;
  container.appendChild(div);
}

function renderWarnings() {
  const check = currentCheck();
  const wrap = $('global-warnings');
  wrap.replaceChildren();
  if (state.scene.engine !== ENGINE_VERSION) {
    addBanner(wrap, 'warn', TEXT.app.olderEngineNotice(state.scene.engine, ENGINE_VERSION));
  }
  if (state.sceneInputError) addBanner(wrap, 'fail', state.sceneInputError);
  if (state.runError) addBanner(wrap, 'fail', state.runError);
  for (const iss of check.issues) addBanner(wrap, 'fail', formatIssue(iss));
  if (state.depth !== 'young') {
    for (const w of check.warnings) addBanner(wrap, 'warn', formatWarning(w));
  }
}

function renderPlacePanel() {
  const panel = $('panel-place');
  const starterButtons = Object.keys(starters).map((k) => {
    const info = TEXT.starters[k] || TEXT.starters.unknown;
    const active = state.starterKey === k ? 'primary' : '';
    return `<button type="button" class="${active}" data-starter="${esc(k)}">${esc(getPackIcon(k))} ${esc(info.name)}</button>`;
  }).join('');

  const curInfo = TEXT.starters[state.scene.place.pack] || TEXT.starters.unknown;
  panel.innerHTML = `
    <div class="field">
      <label>${esc(TEXT.labels.starterPicker)}</label>
      <div class="row">${starterButtons}</div>
      <p class="muted" id="starter-subtitle"></p>
    </div>
    <div class="field">
      <label for="scene-json-box">${esc(TEXT.labels.openSceneBtn)}</label>
      <textarea id="scene-json-box" rows="3" class="mono" style="width:100%;padding:0.5rem;border-radius:8px;border:1px solid var(--border)"></textarea>
      <div class="row" style="margin-top:0.4rem">
        <button type="button" id="load-json-btn">${esc(TEXT.labels.openSceneBtn)}</button>
        <button type="button" id="copy-json-btn">${esc(TEXT.labels.copySceneBtn)}</button>
      </div>
    </div>
  `;
  $('starter-subtitle').textContent = curInfo.subtitle;

  panel.querySelectorAll('[data-starter]').forEach((btn) => {
    btn.onclick = () => switchStarter(btn.dataset.starter);
  });
  $('load-json-btn').onclick = () => {
    const res = openSceneText($('scene-json-box').value, catalogue);
    if (!res.ok) {
      state.sceneInputError = res.issues.map(formatIssue).join(' ');
    } else {
      stopPlayback();
      state.runToken++;
      state.sceneInputError = null;
      state.runError = null;
      state.scene = res.scene;
      state.starterKey = res.scene.place.pack;
      state.runOutput = null;
      state.frameIdx = 0;
      state.predictOutcome = '';
      state.predictionSkipped = false;
    }
    renderAll();
  };
  $('copy-json-btn').onclick = () => {
    $('scene-json-box').value = JSON.stringify(state.scene);
  };
}

function renderRulesPanel() {
  const panel = $('panel-rules');
  const check = currentCheck();
  const { load } = state.scene.robot;
  const activeRuleIdx = state.runOutput?.ok && state.runOutput.frames[state.frameIdx]
    ? state.runOutput.frames[state.frameIdx].rule
    : -1;

  const rulesHtml = state.scene.rules.map((r, idx) => {
    const isLast = r.when.type === 'otherwise';
    const isActive = idx === activeRuleIdx ? 'active-rule' : '';
    const whenOpts = ['near', 'atGoal'].map((t) =>
      `<option value="${t}" ${r.when.type === t ? 'selected' : ''}>${esc(TEXT.labels.whenTypes[t])}</option>`
    ).join('');
    const dirOpts = ['front', 'left', 'right'].map((d) =>
      `<option value="${d}" ${r.when.dir === d ? 'selected' : ''}>${esc(TEXT.labels.dirs[d])}</option>`
    ).join('');
    const doOpts = ['stop', 'goToGoal', 'forward'].map((d) =>
      `<option value="${d}" ${r.do.type === d ? 'selected' : ''}>${esc(TEXT.labels.doTypes[d])}</option>`
    ).join('');

    return `
      <div class="rule-card ${isActive}" data-rule-idx="${idx}">
        <div class="row">
          <strong>#${idx + 1} ${esc(TEXT.labels.whenLabel)}:</strong>
          ${isLast ? `<span>${esc(TEXT.labels.whenTypes.otherwise)}</span>` : `
            <select data-field="whenType" data-focus-key="r-${idx}-wt">${whenOpts}</select>
            ${r.when.type === 'near' ? `
              <select data-field="whenDir" data-focus-key="r-${idx}-wd">${dirOpts}</select>
              <input type="number" step="0.05" min="${LIMITS.sensorDist.min}" max="${LIMITS.sensorDist.max}" value="${r.when.dist}" data-field="whenDist" data-focus-key="r-${idx}-dist" style="width:82px" />
              <span>${esc(TEXT.labels.distUnit)}</span>
            ` : ''}
          `}
        </div>
        <div class="row">
          <strong>${esc(TEXT.labels.doLabel)}:</strong>
          <select data-field="doType" data-focus-key="r-${idx}-dt">${doOpts}</select>
          ${r.do.type !== 'stop' ? `
            <input type="number" step="0.1" min="${LIMITS.speed.min}" max="${LIMITS.speed.max}" value="${r.do.speed}" data-field="doSpeed" data-focus-key="r-${idx}-spd" style="width:82px" />
            <span>${esc(TEXT.labels.speedUnit)}</span>
          ` : ''}
          ${!isLast ? `
            <button type="button" data-move="-1" data-focus-key="r-${idx}-up" ${idx === 0 ? 'disabled' : ''}>${esc(TEXT.labels.moveUp)}</button>
            <button type="button" data-move="1" data-focus-key="r-${idx}-dn" ${idx >= state.scene.rules.length - 2 ? 'disabled' : ''}>${esc(TEXT.labels.moveDown)}</button>
            <button type="button" class="danger" data-del="1" data-focus-key="r-${idx}-del">${esc(TEXT.labels.removeRule)}</button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  panel.innerHTML = `
    <div class="field">
      <label>${esc(TEXT.labels.loadSection)}</label>
      <div class="row">
        <svg id="balance-svg" role="img" aria-label="${esc(TEXT.labels.balancePreview)}"></svg>
        <div style="flex:1;min-width:180px">
          ${load ? `
            <div class="field"><label for="load-mass">${esc(TEXT.labels.loadMass)}</label><input id="load-mass" type="number" step="0.5" min="${LIMITS.load.mass.min}" max="${LIMITS.load.mass.max}" value="${load.mass}"></div>
            <div class="field"><label for="load-width">${esc(TEXT.labels.loadWidth)}</label><input id="load-width" type="number" step="0.02" min="${LIMITS.load.width.min}" max="${LIMITS.load.width.max}" value="${load.width}"></div>
            <div class="field"><label for="load-base">${esc(TEXT.labels.loadBase)}</label><input id="load-base" type="number" step="0.05" min="${LIMITS.load.base.min}" max="${LIMITS.load.base.max}" value="${load.base}"></div>
            ${state.depth !== 'young' && state.depth !== 'junior' ? `
              <div class="field"><label for="load-forward">${esc(TEXT.labels.loadForward)}</label><input id="load-forward" type="number" step="0.02" min="${LIMITS.load.forward.min}" max="${LIMITS.load.forward.max}" value="${load.forward}"></div>
            ` : ''}
          ` : `<p class="muted">${esc(TEXT.labels.noLoad)}</p>`}
        </div>
      </div>
    </div>
    <div class="field">
      <label>${esc(TEXT.labels.rulesSection)}</label>
      ${rulesHtml}
      <button type="button" id="add-rule-btn">${esc(TEXT.labels.addRule)}</button>
    </div>
  `;

  if (check.robot) renderSideBalanceSvg($('balance-svg'), state.scene, check.robot, catalogue);

  const updateWithoutRebuild = () => {
    const nextCheck = currentCheck();
    renderWarnings();
    drawMap();
    if (nextCheck.robot && $('balance-svg')) {
      renderSideBalanceSvg($('balance-svg'), state.scene, nextCheck.robot, catalogue);
    }
  };

  const bindLoad = (id, prop) => {
    const el = $(id);
    if (!el) return;
    el.onchange = () => {
      state.scene.robot.load[prop] = Number(el.value);
      state.runOutput = null;
      updateWithoutRebuild();
    };
  };
  bindLoad('load-mass', 'mass');
  bindLoad('load-width', 'width');
  bindLoad('load-base', 'base');
  bindLoad('load-forward', 'forward');

  panel.querySelectorAll('.rule-card').forEach((card) => {
    const idx = Number(card.dataset.ruleIdx);
    const rule = state.scene.rules[idx];
    const on = (sel, fn) => { const n = card.querySelector(sel); if (n) n.onchange = fn; };
    on('[data-field="whenType"]', (e) => {
      rule.when = e.target.value === 'near' ? { type: 'near', dir: 'front', dist: 0.3 } : { type: 'atGoal' };
      state.runOutput = null;
      preserveFocus(renderAll);
    });
    on('[data-field="whenDir"]', (e) => { rule.when.dir = e.target.value; state.runOutput = null; updateWithoutRebuild(); });
    on('[data-field="whenDist"]', (e) => { rule.when.dist = Number(e.target.value); state.runOutput = null; updateWithoutRebuild(); });
    on('[data-field="doType"]', (e) => {
      rule.do = e.target.value === 'stop' ? { type: 'stop' } : { type: e.target.value, speed: 0.6 };
      state.runOutput = null;
      preserveFocus(renderAll);
    });
    on('[data-field="doSpeed"]', (e) => { rule.do.speed = Number(e.target.value); state.runOutput = null; updateWithoutRebuild(); });
    card.querySelectorAll('[data-move]').forEach((b) => {
      b.onclick = () => {
        const delta = Number(b.dataset.move);
        const target = idx + delta;
        const arr = state.scene.rules;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        state.runOutput = null;
        preserveFocus(renderAll);
      };
    });
    const del = card.querySelector('[data-del]');
    if (del) {
      del.onclick = () => {
        state.scene.rules.splice(idx, 1);
        state.runOutput = null;
        preserveFocus(renderAll);
      };
    }
  });

  $('add-rule-btn').onclick = () => {
    if (state.scene.rules.length >= LIMITS.rules) return;
    state.scene.rules.splice(state.scene.rules.length - 1, 0, {
      when: { type: 'near', dir: 'front', dist: 0.4 },
      do: { type: 'stop' },
    });
    state.runOutput = null;
    preserveFocus(renderAll);
  };
}

function setPinForActivePlayer(x, y) {
  const pIdx = state.groupMode ? state.activePlayer : 0;
  const cx = Math.max(0, Math.min(state.scene.place.w, snapToGrid(x)));
  const cy = Math.max(0, Math.min(state.scene.place.h, snapToGrid(y)));
  state.guesses = state.guesses.filter((g) => g.playerIndex !== pIdx);
  state.guesses.push({ playerIndex: pIdx, x: cx, y: cy, label: `P${pIdx + 1}` });
  state.pinConfirmed = false;
}

function renderPredictPanel() {
  const panel = $('panel-predict');
  const pIdx = state.groupMode ? state.activePlayer : 0;
  const activeGuess = state.guesses.find((g) => g.playerIndex === pIdx);
  const pinXVal = activeGuess ? activeGuess.x : state.scene.place.goal.x;
  const pinYVal = activeGuess ? activeGuess.y : state.scene.place.goal.y;

  const playerBtns = state.groupMode
    ? Array.from({ length: state.playerCount }, (_, i) => {
        const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
        const active = state.activePlayer === i ? 'primary' : '';
        return `<button type="button" class="${active}" data-player="${i}" style="border-left:6px solid ${color}">${esc(TEXT.labels.groupPlayerName(i + 1))}</button>`;
      }).join('')
    : '';

  const outcomeOpts = [
    `<option value="" ${state.predictOutcome === '' ? 'selected' : ''}>${esc(TEXT.labels.predictChoosePlaceholder)}</option>`,
    ...['passed', 'hit', 'tipped', 'stopped_outside_goal'].map((o) =>
      `<option value="${o}" ${state.predictOutcome === o ? 'selected' : ''}>${esc(TEXT.outcomes[o])}</option>`
    ),
  ].join('');

  panel.innerHTML = `
    <h3>${esc(TEXT.labels.predictTitle)}</h3>
    <p class="muted">${esc(TEXT.labels.predictTapHint)}</p>
    <div class="row">
      <label><input type="checkbox" id="group-toggle" ${state.groupMode ? 'checked' : ''} style="min-height:auto"> ${esc(TEXT.labels.groupRoundToggle)}</label>
    </div>
    ${state.groupMode ? `
      <div class="row">${playerBtns}
        ${state.playerCount < 4 ? `<button type="button" id="add-player-btn">${esc(TEXT.labels.groupAddPlayer)}</button>` : ''}
        <button type="button" id="clear-guesses-btn">${esc(TEXT.labels.groupClear)}</button>
      </div>
    ` : ''}
    <div class="row">
      <div class="field" style="flex:1;min-width:110px;margin-bottom:0">
        <label for="pin-x-input">${esc(TEXT.labels.pinX)}</label>
        <input id="pin-x-input" type="number" step="0.1" min="0" max="${state.scene.place.w}" value="${pinXVal}">
      </div>
      <div class="field" style="flex:1;min-width:110px;margin-bottom:0">
        <label for="pin-y-input">${esc(TEXT.labels.pinY)}</label>
        <input id="pin-y-input" type="number" step="0.1" min="0" max="${state.scene.place.h}" value="${pinYVal}">
      </div>
    </div>
    <div class="row">
      <button type="button" id="confirm-pin-btn" class="${state.pinConfirmed ? 'primary' : ''}">
        ${esc(state.pinConfirmed ? TEXT.labels.pinConfirmed : TEXT.labels.pinConfirm)}
      </button>
      <button type="button" id="clear-pin-btn">${esc(TEXT.labels.pinClear)}</button>
      <span class="muted" id="pin-coords-label">${activeGuess ? esc(TEXT.labels.pinCoords(activeGuess.x, activeGuess.y)) : ''}</span>
    </div>
    <div class="field">
      <label for="predict-outcome">${esc(TEXT.labels.predictOutcomeLabel)}</label>
      <select id="predict-outcome">${outcomeOpts}</select>
    </div>
    <div class="row">
      <button type="button" id="sure-btn" class="${state.predictSure ? 'primary' : ''}">${esc(TEXT.labels.predictSure)}</button>
      <button type="button" id="notsure-btn" class="${!state.predictSure ? 'primary' : ''}">${esc(TEXT.labels.predictNotSure)}</button>
    </div>
    <div class="row">
      <button type="button" class="primary" id="confirm-run-btn">${esc(TEXT.labels.runButton)}</button>
      <button type="button" id="skip-run-btn">${esc(TEXT.labels.predictSkip)}</button>
    </div>
  `;

  $('group-toggle').onchange = (e) => { state.groupMode = e.target.checked; renderAll(); };
  panel.querySelectorAll('[data-player]').forEach((b) => {
    b.onclick = () => { state.activePlayer = Number(b.dataset.player); renderAll(); };
  });
  if ($('add-player-btn')) $('add-player-btn').onclick = () => { state.playerCount = Math.min(4, state.playerCount + 1); renderAll(); };
  if ($('clear-guesses-btn')) $('clear-guesses-btn').onclick = () => { state.guesses = []; state.pinConfirmed = false; renderAll(); };

  const syncPinInputs = () => {
    setPinForActivePlayer(Number($('pin-x-input').value), Number($('pin-y-input').value));
    drawMap();
    const g = state.guesses.find((x) => x.playerIndex === pIdx);
    $('pin-coords-label').textContent = g ? TEXT.labels.pinCoords(g.x, g.y) : '';
  };
  $('pin-x-input').onchange = syncPinInputs;
  $('pin-y-input').onchange = syncPinInputs;
  $('confirm-pin-btn').onclick = () => {
    if (!activeGuess) setPinForActivePlayer(Number($('pin-x-input').value), Number($('pin-y-input').value));
    state.pinConfirmed = true;
    renderAll();
  };
  $('clear-pin-btn').onclick = () => {
    state.guesses = state.guesses.filter((g) => g.playerIndex !== pIdx);
    state.pinConfirmed = false;
    renderAll();
  };
  $('predict-outcome').onchange = (e) => { state.predictOutcome = e.target.value; };
  $('sure-btn').onclick = () => { state.predictSure = true; renderAll(); };
  $('notsure-btn').onclick = () => { state.predictSure = false; renderAll(); };
  $('confirm-run-btn').onclick = () => triggerRun({ skipped: false });
  $('skip-run-btn').onclick = () => triggerRun({ skipped: true });
}

async function triggerRun({ skipped = false } = {}) {
  stopPlayback();
  const token = ++state.runToken;
  state.predictionSkipped = skipped;
  state.runError = null;
  state.tab = 'run';
  renderAll();
  try {
    const out = await runInWorker(state.scene, catalogue);
    if (token !== state.runToken) return;
    state.runOutput = out;
    state.frameIdx = 0;
    renderAll();
    if (out.ok && out.frames.length > 1) startPlaybackLoop();
    updateRunPanel();
  } catch (err) {
    if (token !== state.runToken) return;
    state.runError = err?.message || 'Simulation failed.';
    state.runOutput = null;
    renderAll();
  }
}

function buildRunShell(panel) {
  panel.innerHTML = `
    <div id="run-empty-wrap" class="hidden">
      <button type="button" class="primary" id="run-now-btn">${esc(TEXT.labels.runButton)}</button>
    </div>
    <div id="run-issues-wrap"></div>
    <div id="run-active-wrap" class="hidden" data-run-shell="1">
      <div class="row">
        <button type="button" class="primary" id="play-pause-btn"></button>
        <button type="button" id="step-btn"></button>
        <button type="button" id="restart-btn"></button>
        <label id="ghost-toggle-wrap" class="hidden">
          <input type="checkbox" id="ghost-toggle" style="min-height:auto">
          <span id="ghost-toggle-label"></span>
        </label>
      </div>
      <div id="ghost-banner-box" class="banner ghost hidden">
        <strong id="ghost-title"></strong><br />
        <span id="ghost-explain"></span><br />
        <span class="muted" id="ghost-sub"></span>
      </div>
      <p id="frame-status-text" class="muted"></p>
      <div id="run-end-wrap" class="hidden">
        <div id="true-result-banner" class="banner"></div>
        <div id="solo-predict-box" class="card hidden" style="margin-bottom:0.6rem"></div>
        <div id="cause-banner" class="banner warn hidden">
          <div id="cause-text"></div>
          <div style="margin-top:0.5rem">
            <button type="button" class="primary" id="fix-target-btn"></button>
          </div>
        </div>
        <div id="group-results-box" class="card hidden" style="margin-bottom:0.6rem"></div>
        <div id="fingerprints-box" class="mono muted hidden"></div>
      </div>
    </div>
  `;

  $('run-now-btn').onclick = () => triggerRun();
  $('play-pause-btn').onclick = () => {
    if (state.playing) {
      stopPlayback();
      updateRunPanel();
    } else if (state.runOutput?.ok) {
      startPlaybackLoop();
      updateRunPanel();
    } else {
      triggerRun();
    }
  };
  $('step-btn').onclick = () => {
    if (!state.runOutput?.ok) return;
    stopPlayback();
    const maxIdx = Math.max(
      state.runOutput.frames.length,
      state.showGhost && state.runOutput.ghost ? state.runOutput.ghost.frames.length : 0,
    ) - 1;
    state.frameIdx = Math.min(maxIdx, state.frameIdx + 1);
    drawMap();
    updateRunPanel();
  };
  $('restart-btn').onclick = () => {
    if (!state.runOutput?.ok) return;
    stopPlayback();
    state.frameIdx = 0;
    drawMap();
    updateRunPanel();
  };
  $('ghost-toggle').onchange = (e) => {
    state.showGhost = e.target.checked;
    drawMap();
    updateRunPanel();
  };
  $('fix-target-btn').onclick = () => {
    const fix = state.runOutput?.result?.cause?.fix;
    if (!fix) return;
    state.tab = fix === 'robot' ? 'rules' : fix;
    renderAll();
  };
}

function updateRunPanel() {
  const panel = $('panel-run');
  if (!panel.querySelector('[data-run-shell="1"]')) buildRunShell(panel);

  const emptyWrap = $('run-empty-wrap');
  const issuesWrap = $('run-issues-wrap');
  const activeWrap = $('run-active-wrap');

  issuesWrap.replaceChildren();
  if (!state.runOutput) {
    emptyWrap.classList.remove('hidden');
    activeWrap.classList.add('hidden');
    return;
  }
  emptyWrap.classList.add('hidden');
  if (!state.runOutput.ok) {
    activeWrap.classList.add('hidden');
    for (const i of state.runOutput.issues) addBanner(issuesWrap, 'fail', formatIssue(i));
    return;
  }

  activeWrap.classList.remove('hidden');
  const { frames, result, ghost, fingerprints } = state.runOutput;
  const maxIdx = Math.max(frames.length, state.showGhost && ghost ? ghost.frames.length : 0) - 1;
  const atEnd = state.frameIdx >= maxIdx;

  setText($('play-pause-btn'), state.playing ? TEXT.labels.pauseButton : TEXT.labels.playButton);
  setText($('step-btn'), TEXT.labels.stepButton);
  setText($('restart-btn'), TEXT.labels.resetButton);

  const ghostMeta = ghost ? TEXT.beliefs[ghost.belief] : null;
  $('ghost-toggle-wrap').classList.toggle('hidden', !ghost);
  $('ghost-toggle').checked = state.showGhost;
  setText($('ghost-toggle-label'), TEXT.labels.showGhost);

  const showGhostBanner = Boolean(ghost && state.showGhost && ghostMeta);
  $('ghost-banner-box').classList.toggle('hidden', !showGhostBanner);
  if (showGhostBanner) {
    setText($('ghost-title'), ghostMeta.title);
    setText($('ghost-explain'), ghostMeta.explain);
    setText($('ghost-sub'), TEXT.labels.ghostBanner);
  }

  $('frame-status-text').classList.toggle('hidden', atEnd);
  setText($('frame-status-text'), TEXT.labels.frameCounter(state.frameIdx + 1, maxIdx + 1));

  $('run-end-wrap').classList.toggle('hidden', !atEnd);
  if (!atEnd) return;

  const trueBanner = $('true-result-banner');
  trueBanner.className = `banner ${result.passed ? 'ok' : 'fail'}`;
  trueBanner.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = `${TEXT.labels.trueResultBanner}: `;
  trueBanner.append(strong, document.createTextNode(TEXT.outcomes[result.outcome] || result.outcome));

  // Solo prediction comparison (hidden when user skipped)
  const soloBox = $('solo-predict-box');
  if (!state.groupMode && !state.predictionSkipped) {
    soloBox.classList.remove('hidden');
    soloBox.replaceChildren();
    const h = document.createElement('strong');
    h.textContent = TEXT.labels.soloPredictionTitle;
    const p1 = document.createElement('div');
    p1.textContent = state.predictOutcome
      ? TEXT.labels.soloGuessed(
          TEXT.outcomes[state.predictOutcome] || state.predictOutcome,
          state.predictSure ? TEXT.labels.predictSure : TEXT.labels.predictNotSure,
        )
      : TEXT.labels.soloNoOutcome;
    const p2 = document.createElement('div');
    p2.textContent = TEXT.labels.soloActual(TEXT.outcomes[result.outcome] || result.outcome);
    const p3 = document.createElement('div');
    const pin = state.guesses.find((g) => g.playerIndex === 0);
    p3.textContent = pin
      ? TEXT.labels.soloPinError(Math.hypot(pin.x - result.stop.x, pin.y - result.stop.y))
      : TEXT.labels.soloNoPin;
    soloBox.append(h, p1, p2, p3);
  } else {
    soloBox.classList.add('hidden');
  }

  // Cause
  const causeBanner = $('cause-banner');
  if (result.cause) {
    causeBanner.classList.remove('hidden');
    $('cause-text').textContent = `${TEXT.labels.whatHappened}: ${formatCause(result.cause)}`;
    $('fix-target-btn').textContent = TEXT.labels.fixButton(result.cause.fix);
  } else {
    causeBanner.classList.add('hidden');
  }

  // Group results
  const groupBox = $('group-results-box');
  const ranked = state.groupMode ? rankGroupGuesses(state.guesses, result.stop) : [];
  if (ranked.length > 0) {
    groupBox.classList.remove('hidden');
    groupBox.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = TEXT.labels.groupResultsTitle;
    const ul = document.createElement('ul');
    for (const r of ranked) {
      const li = document.createElement('li');
      li.textContent = `${TEXT.labels.groupPlayerName(r.playerIndex + 1)}: ${TEXT.labels.distanceAway(r.errorM)}${r.isClosest ? ` (${TEXT.labels.closestGuess})` : ''}`;
      ul.appendChild(li);
    }
    groupBox.append(title, ul);
  } else {
    groupBox.classList.add('hidden');
  }

  const fpBox = $('fingerprints-box');
  if (state.depth === 'pro') {
    fpBox.classList.remove('hidden');
    fpBox.textContent = `${TEXT.labels.fingerprints}: ${TEXT.labels.sceneFingerprint}=${fingerprints.scene.slice(0, 12)}… · ${TEXT.labels.runFingerprint}=${fingerprints.run.slice(0, 12)}…`;
  } else {
    fpBox.classList.add('hidden');
  }
}

function renderChecksPanel() {
  const panel = $('panel-checks');
  const check = currentCheck();
  const slip = computeSlipperyGrip(state.slipperyHeightCm, state.slipperyTrialsCm);
  const fit = check.robot ? computeFitCheck(check.robot.width, state.fitGapCm) : null;
  const rc = TEXT.realityChecks;

  panel.innerHTML = `
    <h3>${esc(TEXT.labels.realityChecksTitle)}</h3>
    <div class="card" style="margin-bottom:0.65rem">
      <strong>${esc(rc.slippery.title)}</strong>
      <p class="muted">${esc(rc.slippery.safety)}</p>
      <p>${esc(rc.slippery.steps)}</p>
      <div class="row">
        <label for="rc-h">${esc(rc.slippery.heightLabel)}</label>
        <input id="rc-h" type="number" min="1" value="${state.slipperyHeightCm}" style="width:85px" />
      </div>
      <div class="row">
        <label>${esc(rc.slippery.trialsLabel)}</label>
        ${state.slipperyTrialsCm.map((d, i) => `<input class="rc-d" data-i="${i}" type="number" min="1" value="${d}" style="width:76px" />`).join('')}
      </div>
      ${slip ? `<p><strong>${esc(rc.slippery.medianLabel(slip.medianGrip))}</strong></p>` : ''}
      <p class="muted">${esc(rc.slippery.honestNote)}</p>
      <div class="row">
        <button type="button" class="primary" id="apply-floor-btn" ${!slip ? 'disabled' : ''}>${esc(TEXT.labels.applyMyFloor)}</button>
        <button type="button" id="clear-floor-btn">${esc(TEXT.labels.clearMyFloor)}</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:0.65rem">
      <strong>${esc(rc.fit.title)}</strong>
      <p class="muted">${esc(rc.fit.safety)}</p>
      <div class="row">
        <label for="rc-gap">${esc(rc.fit.gapLabel)}</label>
        <input id="rc-gap" type="number" min="1" value="${state.fitGapCm}" style="width:90px" />
      </div>
      ${check.robot ? `<p>${esc(rc.fit.robotWidthLabel(check.robot.width))}</p>` : ''}
      ${fit ? `<p><strong>${esc(fit.fits ? rc.fit.verdictFit(fit.marginCm) : rc.fit.verdictNoFit(-fit.marginCm))}</strong></p>` : ''}
      <p class="muted">${esc(rc.fit.honestNote)}</p>
      <button type="button" class="primary" id="apply-gap-btn" ${!fit ? 'disabled' : ''}>${esc(TEXT.labels.applyMeasuredGap)}</button>
    </div>

    <div class="card">
      <strong>${esc(rc.tip.title)}</strong>
      <p class="muted">${esc(rc.tip.safety)}</p>
      <div class="row">
        <label for="rc-tip-mass">${esc(rc.tip.massLabel)}</label>
        <input id="rc-tip-mass" type="number" step="0.5" min="${LIMITS.load.mass.min}" max="${LIMITS.load.mass.max}" value="${state.tipMassKg}" style="width:80px" />
        <label for="rc-tip-height">${esc(rc.tip.heightLabel)}</label>
        <input id="rc-tip-height" type="number" step="5" min="${LIMITS.load.height.min * 100}" max="${LIMITS.load.height.max * 100}" value="${state.tipHeightCm}" style="width:80px" />
        <label for="rc-tip-base">${esc(rc.tip.baseLabel)}</label>
        <input id="rc-tip-base" type="number" step="5" min="${LIMITS.load.base.min * 100}" max="${LIMITS.load.base.max * 100}" value="${state.tipBaseCm}" style="width:80px" />
      </div>
      ${check.robot ? `<p>${esc(rc.tip.tiltNote(check.robot.balanceHeight, check.robot.maxBrake, check.robot.tipLimits.braking))}</p>` : ''}
      <p class="muted">${esc(rc.tip.honestNote)}</p>
      <button type="button" class="primary" id="apply-load-btn">${esc(TEXT.labels.applyMeasuredLoad)}</button>
    </div>
  `;

  $('rc-h').onchange = (e) => { state.slipperyHeightCm = Number(e.target.value); preserveFocus(renderChecksPanel); };
  panel.querySelectorAll('.rc-d').forEach((inp) => {
    inp.onchange = () => { state.slipperyTrialsCm[Number(inp.dataset.i)] = Number(inp.value); preserveFocus(renderChecksPanel); };
  });
  $('apply-floor-btn').onclick = () => {
    if (!slip) return;
    state.scene = applyMeasuredSurface(state.scene, slip.medianGrip);
    state.runOutput = null;
    renderAll();
  };
  $('clear-floor-btn').onclick = () => {
    state.scene = clearMeasuredSurface(state.scene);
    state.runOutput = null;
    renderAll();
  };
  $('rc-gap').onchange = (e) => { state.fitGapCm = Number(e.target.value); preserveFocus(renderChecksPanel); };
  $('apply-gap-btn').onclick = () => {
    state.scene = applyMeasuredGap(state.scene, state.fitGapCm);
    state.runOutput = null;
    renderAll();
  };
  $('rc-tip-mass').onchange = (e) => { state.tipMassKg = Number(e.target.value); };
  $('rc-tip-height').onchange = (e) => { state.tipHeightCm = Number(e.target.value); };
  $('rc-tip-base').onchange = (e) => { state.tipBaseCm = Number(e.target.value); };
  $('apply-load-btn').onclick = () => {
    state.scene = applyMeasuredLoad(state.scene, {
      massKg: state.tipMassKg,
      heightCm: state.tipHeightCm,
      baseCm: state.tipBaseCm,
    });
    state.runOutput = null;
    renderAll();
  };
}

function renderAll() {
  $('app-title').textContent = TEXT.app.title;
  $('app-tagline').textContent = TEXT.app.tagline;
  $('safety-notice').textContent = TEXT.app.safetyNotice;
  $('sim-disclaimer').textContent = TEXT.app.simDisclaimer;
  $('depth-label').textContent = TEXT.labels.whoIsPlaying;
  $('zoom-in-btn').textContent = TEXT.labels.zoomIn;
  $('zoom-out-btn').textContent = TEXT.labels.zoomOut;
  $('zoom-reset-btn').textContent = TEXT.labels.zoomReset;
  $('room-list-toggle').textContent = TEXT.labels.roomListToggle;

  $('depth-select').innerHTML = Object.entries(TEXT.depths)
    .map(([k, v]) => `<option value="${k}" ${state.depth === k ? 'selected' : ''}>${esc(v.label)}</option>`)
    .join('');

  $('main-tabs').innerHTML = Object.entries(TEXT.nav)
    .map(([k, label]) => `<button type="button" class="${state.tab === k ? 'tab-active' : ''}" data-tab="${k}">${esc(label)}</button>`)
    .join('');
  $('main-tabs').querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => { state.tab = b.dataset.tab; renderAll(); };
  });

  ['place', 'rules', 'predict', 'run', 'checks'].forEach((t) => {
    $(`panel-${t}`).classList.toggle('hidden', state.tab !== t);
  });
  $('room-text-list').classList.toggle('hidden', !state.showRoomList);

  renderWarnings();
  drawMap();
  if (state.tab === 'place') renderPlacePanel();
  if (state.tab === 'rules') renderRulesPanel();
  if (state.tab === 'predict') renderPredictPanel();
  if (state.tab === 'run') updateRunPanel();
  if (state.tab === 'checks') renderChecksPanel();
}

function wireStaticControls() {
  $('depth-select').onchange = (e) => { state.depth = e.target.value; renderAll(); };
  $('zoom-in-btn').onclick = () => { state.zoom = Math.min(3, Number((state.zoom + 0.5).toFixed(1))); drawMap(); };
  $('zoom-out-btn').onclick = () => {
    state.zoom = Math.max(1, Number((state.zoom - 0.5).toFixed(1)));
    if (state.zoom === 1) state.pan = { x: 0, y: 0 };
    drawMap();
  };
  $('zoom-reset-btn').onclick = () => { state.zoom = 1; state.pan = { x: 0, y: 0 }; drawMap(); };
  $('room-list-toggle').onclick = () => { state.showRoomList = !state.showRoomList; renderAll(); };

  const svg = $('place-svg');
  svg.addEventListener('pointerdown', (e) => {
    if (state.tab === 'predict') {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const local = pt.matrixTransform(ctm.inverse());
      const world = svgToWorld(local.x, local.y, state.scene.place.h);
      setPinForActivePlayer(world.x, world.y);
      renderPredictPanel();
      drawMap();
    } else if (state.zoom > 1) {
      state.panDrag = { x: e.clientX, y: e.clientY, startPan: { ...state.pan } };
    }
  });
  svg.addEventListener('pointermove', (e) => {
    if (!state.panDrag) return;
    const rect = svg.getBoundingClientRect();
    const dx = ((state.panDrag.x - e.clientX) / Math.max(1, rect.width)) * (state.scene.place.w / state.zoom);
    const dy = ((state.panDrag.y - e.clientY) / Math.max(1, rect.height)) * (state.scene.place.h / state.zoom);
    state.pan = { x: state.panDrag.startPan.x + dx, y: state.panDrag.startPan.y + dy };
    drawMap();
  });
  const endPan = () => { state.panDrag = null; };
  svg.addEventListener('pointerup', endPan);
  svg.addEventListener('pointercancel', endPan);
}

wireStaticControls();
renderAll();
