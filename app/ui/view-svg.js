// SVG coordinate helpers (engine y-up -> SVG y-down) and place / side-balance renderers.

import { getBoxStyle, getSurfaceStyle, PLAYER_COLORS } from './pack-assets.js';
import { TEXT } from './text.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function worldToSvg(x, y, placeH) {
  return { sx: x, sy: placeH - y };
}

export function svgToWorld(sx, sy, placeH) {
  return { x: sx, y: placeH - sy };
}

export function snapToGrid(value, step = 0.1) {
  return Math.round(value / step) * step;
}

function el(tag, attrs = {}, textContent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (textContent !== null) node.textContent = textContent;
  return node;
}

function addPatterns(defs) {
  const dots = el('pattern', { id: 'pat-dots', width: 0.25, height: 0.25, patternUnits: 'userSpaceOnUse' });
  dots.appendChild(el('circle', { cx: 0.12, cy: 0.12, r: 0.03, fill: '#3b82f6', opacity: 0.45 }));
  defs.appendChild(dots);

  const bubbles = el('pattern', { id: 'pat-bubbles', width: 0.3, height: 0.3, patternUnits: 'userSpaceOnUse' });
  bubbles.appendChild(el('circle', { cx: 0.1, cy: 0.1, r: 0.045, fill: 'none', stroke: '#0284c7', 'stroke-width': 0.018, opacity: 0.55 }));
  bubbles.appendChild(el('circle', { cx: 0.22, cy: 0.22, r: 0.03, fill: 'none', stroke: '#0284c7', 'stroke-width': 0.015, opacity: 0.45 }));
  defs.appendChild(bubbles);

  const stripes = el('pattern', { id: 'pat-stripes', width: 0.2, height: 0.2, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  stripes.appendChild(el('line', { x1: 0, y1: 0, x2: 0, y2: 0.2, stroke: '#0891b2', 'stroke-width': 0.03, opacity: 0.35 }));
  defs.appendChild(stripes);
}

function drawRobotGroup(pose, robotInfo, opts = {}) {
  const { placeH, isGhost = false, sliding = false, sensors = null } = opts;
  const { sx, sy } = worldToSvg(pose.x, pose.y, placeH);
  const deg = -(pose.dir * 180) / Math.PI;
  const g = el('g', {
    transform: `translate(${sx} ${sy}) rotate(${deg})`,
    opacity: isGhost ? 0.52 : 1,
  });

  if (sensors && !isGhost) {
    g.appendChild(el('line', {
      x1: 0, y1: 0, x2: sensors.front, y2: 0,
      stroke: '#10b981', 'stroke-width': 0.02, 'stroke-dasharray': '0.06 0.04', opacity: 0.75,
    }));
  }

  for (const r of robotInfo.rects) {
    const isLoad = r.part === 'load';
    g.appendChild(el('rect', {
      x: r.back,
      y: -r.half,
      width: r.front - r.back,
      height: r.half * 2,
      rx: isLoad ? 0.02 : 0.04,
      fill: isGhost ? '#8b5cf6' : isLoad ? '#f59e0b' : '#1e293b',
      stroke: sliding && !isGhost ? '#ef4444' : isGhost ? '#6d28d9' : '#0f172a',
      'stroke-width': sliding && !isGhost ? 0.04 : 0.02,
      'stroke-dasharray': isGhost ? '0.06 0.04' : null,
    }));
  }

  g.appendChild(el('polygon', {
    points: `${robotInfo.front * 0.7},0 ${robotInfo.front * 0.3},-0.06 ${robotInfo.front * 0.3},0.06`,
    fill: '#ffffff',
  }));

  if (isGhost) {
    g.appendChild(el('text', {
      x: 0, y: -robotInfo.width / 2 - 0.08,
      'font-size': 0.16, 'text-anchor': 'middle', fill: '#6d28d9', 'font-weight': 'bold',
    }, TEXT.labels.ghostMapLabel));
  }

  return g;
}

export function renderPlaceSvg(svg, {
  scene,
  robotInfo,
  frame = null,
  ghostFrame = null,
  guesses = [],
  zoom = 1,
  pan = { x: 0, y: 0 },
}) {
  const { place } = scene;
  const vw = place.w / zoom;
  const vh = place.h / zoom;
  const vx = Math.max(0, Math.min(place.w - vw, (place.w - vw) / 2 + pan.x));
  const vy = Math.max(0, Math.min(place.h - vh, (place.h - vh) / 2 + pan.y));
  svg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
  svg.replaceChildren();

  const defs = el('defs');
  addPatterns(defs);
  svg.appendChild(defs);

  const baseStyle = getSurfaceStyle(place.surface);
  svg.appendChild(el('rect', {
    x: 0, y: 0, width: place.w, height: place.h,
    fill: baseStyle.fill, stroke: '#334155', 'stroke-width': 0.04,
  }));

  for (const s of place.surfaces) {
    const st = getSurfaceStyle(s.kind);
    const { sy } = worldToSvg(s.x, s.y + s.h, place.h);
    svg.appendChild(el('rect', {
      x: s.x, y: sy, width: s.w, height: s.h,
      fill: st.fill, stroke: st.stroke, 'stroke-width': 0.025,
    }));
    if (st.pattern !== 'none') {
      svg.appendChild(el('rect', {
        x: s.x, y: sy, width: s.w, height: s.h,
        fill: `url(#pat-${st.pattern})`,
      }));
    }
  }

  const gPos = worldToSvg(place.goal.x, place.goal.y, place.h);
  svg.appendChild(el('circle', {
    cx: gPos.sx, cy: gPos.sy, r: place.goal.r,
    fill: '#dcfce7', stroke: '#16a34a', 'stroke-width': 0.03, 'stroke-dasharray': '0.08 0.05',
  }));
  svg.appendChild(el('text', {
    x: gPos.sx, y: gPos.sy + 0.05, 'font-size': 0.14, 'text-anchor': 'middle', fill: '#15803d', 'font-weight': '600',
  }, TEXT.labels.goalMapLabel));

  for (const b of place.boxes) {
    const bs = getBoxStyle(b.kind);
    const { sy } = worldToSvg(b.x, b.y + b.h, place.h);
    svg.appendChild(el('rect', {
      x: b.x, y: sy, width: b.w, height: b.h, rx: bs.rx * 0.01,
      fill: bs.fill, stroke: bs.stroke, 'stroke-width': 0.03,
    }));
  }

  for (const g of guesses) {
    const p = worldToSvg(g.x, g.y, place.h);
    const color = PLAYER_COLORS[g.playerIndex % PLAYER_COLORS.length];
    svg.appendChild(el('circle', { cx: p.sx, cy: p.sy, r: 0.09, fill: color, stroke: '#ffffff', 'stroke-width': 0.025 }));
    svg.appendChild(el('text', {
      x: p.sx, y: p.sy - 0.13, 'font-size': 0.14, 'text-anchor': 'middle', fill: color, 'font-weight': 'bold',
    }, g.label || `P${g.playerIndex + 1}`));
  }

  if (ghostFrame) {
    svg.appendChild(drawRobotGroup(ghostFrame, robotInfo, { placeH: place.h, isGhost: true }));
  }

  const pose = frame || place.start;
  svg.appendChild(drawRobotGroup(pose, robotInfo, {
    placeH: place.h,
    isGhost: false,
    sliding: Boolean(frame?.sliding),
    sensors: frame?.sensors || null,
  }));
}

export function renderSideBalanceSvg(svg, scene, robotInfo, catalogue) {
  const chassis = catalogue.chassis[scene.robot.chassis];
  const wheels = catalogue.wheels[scene.robot.wheels];
  const { load } = scene.robot;

  const totalHeight = Math.max(0.5, chassis.deckHeight + (load ? load.base + load.height : 0));
  const halfW = Math.max(0.45, chassis.length / 2 + 0.15, load ? Math.abs(load.forward) + load.length / 2 + 0.1 : 0);
  const topY = -totalHeight - 0.12;
  const viewH = totalHeight + 0.25;
  svg.setAttribute('viewBox', `${-halfW} ${topY} ${halfW * 2} ${viewH}`);
  svg.replaceChildren();

  svg.appendChild(el('line', { x1: -halfW + 0.05, y1: 0, x2: halfW - 0.05, y2: 0, stroke: '#64748b', 'stroke-width': 0.015 }));

  const wb = chassis.wheelBase / 2;
  const wr = wheels.radius;
  svg.appendChild(el('circle', { cx: -wb, cy: -wr, r: wr, fill: '#334155' }));
  svg.appendChild(el('circle', { cx: wb, cy: -wr, r: wr, fill: '#334155' }));

  const deckY = -chassis.deckHeight;
  svg.appendChild(el('rect', {
    x: -chassis.length / 2, y: deckY, width: chassis.length, height: chassis.deckHeight - wr,
    fill: '#1e293b', rx: 0.01,
  }));

  if (load) {
    if (load.base > 0) {
      const strutOffset = Math.min(load.length * 0.35, chassis.length * 0.35);
      for (const sx of [load.forward - strutOffset, load.forward + strutOffset]) {
        svg.appendChild(el('line', {
          x1: sx, y1: deckY, x2: sx, y2: deckY - load.base,
          stroke: '#475569', 'stroke-width': 0.02,
        }));
      }
    }
    const loadTopY = deckY - load.base - load.height;
    svg.appendChild(el('rect', {
      x: load.forward - load.length / 2, y: loadTopY,
      width: load.length, height: load.height,
      fill: '#f59e0b', stroke: '#b45309', 'stroke-width': 0.012,
    }));
  }

  const comX = robotInfo.balanceForward;
  const comY = -robotInfo.balanceHeight;
  svg.appendChild(el('circle', {
    cx: comX, cy: comY, r: 0.03,
    fill: robotInfo.fallsOver ? '#dc2626' : '#16a34a', stroke: '#ffffff', 'stroke-width': 0.01,
  }));
}
