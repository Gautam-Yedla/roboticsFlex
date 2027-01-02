import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { TEXT } from '../i18n/en';
import './dialog.css';

interface Props { title: string; onClose: () => void; children: ReactNode }

export function Dialog({ title, onClose, children }: Props) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  return (
    <div className="dialog-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <header className="dialog-head">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>{TEXT.account.close}</button>
        </header>
        {children}
      </div>
    </div>
  );
}
