import { useEffect, useState } from 'react';

interface Props { label: string; value: number; step?: number; min?: number; max?: number; onCommit: (value: number) => void }

/** A number box that applies on Enter or on leaving it, so typing "12" is not applied as "1" first. */
export function NumberField({ label, value, step = 0.25, min, max, onCommit }: Props) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const commit = () => {
    const next = Number(text);
    if (text.trim() === '' || !Number.isFinite(next) || next === value) setText(String(value));
    else onCommit(Math.max(min ?? next, Math.min(max ?? next, next)));
  };
  return (
    <label className="place-field">
      <span>{label}</span>
      <input
        type="number" value={text} step={step} min={min} max={max}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      />
    </label>
  );
}
