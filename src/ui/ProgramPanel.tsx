import { useMemo } from 'react';
import { makeProgram } from '../engine/index';
import type { Fault, Rule } from '../engine/types';
import { TEXT, formatCause } from '../i18n/en';

interface ProgramPanelProps {
  rules: Rule[];
  activeRule: number | null;
  installResult?: { ok: boolean; faults: Fault[] } | null;
  onInstall?: () => void;
  onFix?: (tab: 'build' | 'wiring') => void;
}

export function ProgramPanel({
  rules,
  activeRule,
  installResult,
  onInstall,
  onFix,
}: ProgramPanelProps) {
  const lines = useMemo(() => makeProgram(rules), [rules]);

  return (
    <div className="program-panel">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
        <strong>{TEXT.labels.programTitle}</strong>
        {onInstall && (
          <button type="button" className="primary" onClick={onInstall}>
            {TEXT.labels.installButton}
          </button>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>{TEXT.labels.programEmpty}</p>
      ) : (
        <pre className="program-code" aria-label={TEXT.labels.programTitle}>
          <code>
            {lines.map((line, i) => {
              const isActive = line.rule !== null && line.rule === activeRule;
              return (
                <div
                  key={i}
                  className={`program-line ${isActive ? 'active' : ''}`}
                  data-rule={line.rule ?? undefined}
                >
                  {line.text || ' '}
                </div>
              );
            })}
          </code>
        </pre>
      )}

      {installResult && (
        installResult.ok ? (
          <div className="banner ok" style={{ marginTop: '0.55rem', marginBottom: 0 }}>
            {TEXT.labels.installOk}
          </div>
        ) : (
          <div className="banner fail" style={{ marginTop: '0.55rem', marginBottom: 0 }}>
            <strong>{TEXT.labels.installFailed}</strong>
            <ul style={{ margin: '0.35rem 0 0 1.1rem', padding: 0 }}>
              {installResult.faults.map((f, i) => {
                const fixTarget = f.code === 'NEEDS_SENSOR' ? 'robot' : 'wiring';
                return (
                  <li key={i} style={{ marginBottom: '0.25rem' }}>
                    {formatCause({ code: f.code, params: f.params, fix: fixTarget })}
                  </li>
                );
              })}
            </ul>
            {onFix && installResult.faults.length > 0 && (
              <div style={{ marginTop: '0.45rem' }}>
                <button
                  type="button"
                  onClick={() => onFix(installResult.faults[0].code === 'NEEDS_SENSOR' ? 'build' : 'wiring')}
                >
                  {TEXT.labels.fixButton(installResult.faults[0].code === 'NEEDS_SENSOR' ? 'robot' : 'wiring')}
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
