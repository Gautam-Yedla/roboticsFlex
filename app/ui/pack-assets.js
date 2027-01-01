// Place-pack visual descriptors. New packs can be added here as data without changing screen logic.
// Unknown pack or box kinds always fall back to neutral defaults.

export const SURFACE_STYLES = {
  dry: { fill: '#f8fafc', stroke: '#cbd5e1', pattern: 'none' },
  wet: { fill: '#dbeafe', stroke: '#60a5fa', pattern: 'dots' },
  soapy: { fill: '#e0f2fe', stroke: '#38bdf8', pattern: 'bubbles' },
  ice: { fill: '#cffafe', stroke: '#06b6d4', pattern: 'stripes' },
  measured: { fill: '#fef3c7', stroke: '#d97706', pattern: 'stripes' },
  unknown: { fill: '#f1f5f9', stroke: '#94a3b8', pattern: 'none' },
};

export const BOX_STYLES = {
  table: { fill: '#d97706', stroke: '#92400e', rx: 4 },
  door: { fill: '#64748b', stroke: '#334155', rx: 2 },
  shelf: { fill: '#78350f', stroke: '#451a03', rx: 2 },
  unknown: { fill: '#94a3b8', stroke: '#475569', rx: 3 },
};

export const PACK_ICONS = {
  kitchen: '🍳',
  hospital: '🏥',
  library: '📚',
  unknown: '🤖',
};

export const PLAYER_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea'];

export function getSurfaceStyle(kind) {
  return SURFACE_STYLES[kind] || SURFACE_STYLES.unknown;
}

export function getBoxStyle(kind) {
  return BOX_STYLES[kind] || BOX_STYLES.unknown;
}

export function getPackIcon(pack) {
  return PACK_ICONS[pack] || PACK_ICONS.unknown;
}
