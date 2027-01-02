import { useRef } from 'react';
import type { Wire } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import type { ColorMode, Tool } from './constants';
import { shortName, wireColor, wireKey } from './helpers';
import { layoutSchematic } from './layout';

interface Props {
  pinNames: string[];
  wires: Wire[];
  showWires: boolean;
  tool: Tool;
  colorMode: ColorMode;
  selectedPin: string | null;
  /** Pins to mark as faulty. */
  faultPins: string[];
  /** How far each wire's lane was dragged. */
  shifts: Record<string, number>;
  onShift: (key: string, by: number) => void;
  onPin: (name: string) => void;
  onWire: (index: number) => void;
}

export function Schematic(props: Props) {
  const { pinNames, wires, tool, shifts } = props;
  const layout = layoutSchematic(pinNames, wires, (w) => shifts[wireKey(w)] ?? 0);
  const drag = useRef<{ key: string; from: number; start: number } | null>(null);
  const toSvg = (e: React.PointerEvent<SVGElement>) => {
    const svg = e.currentTarget.ownerSVGElement ?? (e.currentTarget as SVGSVGElement);
    const box = svg.getBoundingClientRect();
    // The drawing keeps its shape, so the tighter of width and height sets the scale.
    return e.clientX * (Math.max(layout.width / box.width, layout.height / box.height) || 1);
  };

  return (
    <div className="wiring-schematic">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label={TEXT.wiring.schematicLabel}
        onPointerMove={(e) => { if (drag.current) props.onShift(drag.current.key, drag.current.start + toSvg(e) - drag.current.from); }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}
      >
        {layout.boxes.map((box) => (
          <g key={box.key} className={`schem-box ${box.key}`}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="8" />
            <text x={box.x + box.w / 2} y={box.y + 16} textAnchor="middle" className="schem-title">
              {TEXT.wiring.parts[box.key as keyof typeof TEXT.wiring.parts]}
            </text>
          </g>
        ))}
        {props.showWires && layout.paths.map((path, i) => path && (
          <polyline
            key={`${wireKey(wires[i])}-${i}`}
            className={`schem-wire ${tool}`}
            points={path.map((p) => `${p.x},${p.y}`).join(' ')}
            stroke={wireColor(wires[i], i, props.colorMode)}
            onClick={() => props.onWire(i)}
            onPointerDown={(e) => {
              if (tool !== 'route') return;
              drag.current = { key: wireKey(wires[i]), from: toSvg(e), start: shifts[wireKey(wires[i])] ?? 0 };
            }}
          />
        ))}
        {Object.values(layout.pins).map((pin) => {
          const connected = wires.some((w) => w.includes(pin.name));
          const state = props.selectedPin === pin.name ? 'on' : props.faultPins.includes(pin.name) ? 'bad' : connected ? 'used' : '';
          const inward = pin.side === 'right' ? -1 : 1;
          return (
            <g key={pin.name} className={`schem-pin ${state}`} onClick={() => props.onPin(pin.name)}>
              <circle cx={pin.x} cy={pin.y} r="5.5" />
              <text x={pin.x + inward * 10} y={pin.y + 4} textAnchor={inward > 0 ? 'start' : 'end'}>{shortName(pin.name)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
