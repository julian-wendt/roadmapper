/**
 * A small menu that sets a task's status in one click, opened from the status
 * button in a row or by a right click on a row or bar. It closes on a pick, a
 * click outside or Escape. With `edit`, it also offers "Edit…".
 *
 * Example: a right click on "Design banner" at (420, 310) opens the menu there;
 * "In progress" calls onPick('running'), and the menu closes.
 */
import { useEffect } from 'react';
import { STATUS_LABEL, type Status } from './plan.ts';

const STATUSES = Object.keys(STATUS_LABEL) as Status[];

type Props = {
  x: number;
  y: number;
  width?: number;
  current: Status;
  edit: boolean;
  onPick: (status: Status) => void;
  onEdit: () => void;
  onClose: () => void;
};

export function StatusDot({ status }: { status: Status }) {
  return <span className={`dot ${status}`} aria-hidden="true" />;
}

export function StatusMenu({ x, y, width, current, edit, onPick, onEdit, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <>
      <div className="menu-catch" onMouseDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div className="menu" role="menu" style={{ left: Math.min(x, innerWidth - (width ?? 190)), top: Math.min(y, innerHeight - 170), minWidth: width }}>
        {STATUSES.map((s) => (
          <button key={s} type="button" role="menuitemradio" aria-checked={s === current} autoFocus={s === current} onClick={() => (s === current ? onClose() : onPick(s))}>
            <StatusDot status={s} />
            <span className="lb">{STATUS_LABEL[s]}</span>
            {s === current && <svg className="ico ck" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5l2.5 2.5 4.5-5.5" /></svg>}
          </button>
        ))}
        {edit && (
          <>
            <div className="sep" />
            <button type="button" role="menuitem" onClick={onEdit}><span className="lb">Edit…</span></button>
          </>
        )}
      </div>
    </>
  );
}
