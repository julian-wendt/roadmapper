/**
 * The Gantt chart: one row per task, grouped by track, weeks along the top and
 * a line for today. A click on a row highlights everything that task waits on
 * (its chain) and dims the rest; the pencil at the row start opens the editor.
 * Arrows between dependent tasks show when `showArrows` is on, and always
 * inside a highlighted chain.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { chainOf, dayLabel, dayNum, isoOf, ordered, STATUS_LABEL, todayIso, type Task } from './plan.ts';

const ROW = 34;
const HEAD = 36;
const AXIS = 44;
const RIGHT = 24;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

type Props = {
  tasks: Task[];
  showArrows: boolean;
  focus: string | null;
  onFocus: (id: string | null) => void;
  onEdit: (task: Task) => void;
};

export function Gantt({ tasks, showArrows, focus, onFocus, onEdit }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(900);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const today = todayIso();
  const list = ordered(tasks);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const narrow = boxWidth < 600;
  const L = narrow ? 150 : 250;
  let lo = Math.min(...list.map((t) => dayNum(t.start)), dayNum(today));
  lo -= (lo + 3) % 7;
  const hi = Math.max(...list.map((t) => dayNum(t.end)), dayNum(today)) + 7;
  const W = Math.max(boxWidth, L + RIGHT + (hi - lo) * 7);
  const X = (n: number) => L + ((n - lo) / (hi - lo)) * (W - L - RIGHT);

  const rows: { task: Task; y: number; s: number; e: number }[] = [];
  const heads: { track: string; y: number }[] = [];
  let y = AXIS;
  for (const task of list) {
    if (task.track !== rows.at(-1)?.task.track) {
      y += 8;
      heads.push({ track: task.track, y: y + HEAD - 12 });
      y += HEAD;
    }
    rows.push({ task, y: y + ROW / 2, s: X(dayNum(task.start)), e: X(dayNum(task.end) + (task.milestone ? 0 : 1)) });
    y += ROW;
  }
  const H = y + 16;
  const pos = new Map(rows.map((r) => [r.task.id, r]));

  const chain = focus && byId.has(focus) ? chainOf(tasks, focus) : null;
  const inChain = (id: string) => !!chain && (chain.has(id) || id === focus);

  const weeks: number[] = [];
  for (let n = lo; n <= hi; n += 7) weeks.push(n);
  const pxWeek = ((W - L - RIGHT) / (hi - lo)) * 7;

  const arrows: string[] = [];
  if (showArrows || chain) {
    for (const t of list) {
      for (const d of t.deps) {
        const a = pos.get(d);
        const b = pos.get(t.id);
        if (!a || !b) continue;
        if (chain && !(chain.has(d) && inChain(t.id))) continue;
        const sx = b.s - (t.milestone ? 10 : 2);
        const ex = a.e + (a.task.milestone ? 9 : 0);
        arrows.push(
          sx - ex >= 16
            ? `M${ex} ${a.y}H${ex + 8}V${b.y}H${sx}`
            : `M${ex} ${a.y}h8V${b.y - (b.y > a.y ? 14 : -14)}H${sx - 12}V${b.y}H${sx}`,
        );
      }
    }
  }

  const tx = X(dayNum(today));

  return (
    <div className="scroll" ref={box}>
      <svg
        className="chart"
        width={W}
        height={H + 6}
        viewBox={`0 0 ${W} ${H + 6}`}
        onClick={(e) => {
          if (!(e.target as Element).closest('.hit')) onFocus(null);
        }}
      >
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="var(--ink2)" />
          </marker>
        </defs>
        {weeks.map((n, i) => (
          <g key={n}>
            <line x1={X(n)} x2={X(n)} y1={AXIS - 6} y2={H - 8} stroke="var(--soft)" />
            {(pxWeek >= 52 || i % 2 === 0) && (
              <text x={X(n) + 4} y={AXIS - 14} fontSize="11" fill="var(--muted)">{dayLabel(isoOf(n))}</text>
            )}
          </g>
        ))}
        <line x1={L} x2={W - RIGHT} y1={AXIS - 6} y2={AXIS - 6} stroke="var(--div)" />
        {heads.map((h) => (
          <text key={h.track} x="16" y={h.y} fontSize="13" fontWeight="600" fill="var(--ink)">{h.track}</text>
        ))}
        {rows.map(({ task: t, y: ry, s, e }) => {
          const on = inChain(t.id);
          const fill = `var(--${t.status})`;
          const when = t.milestone ? dayLabel(t.start) : `${dayLabel(t.start)} bis ${dayLabel(t.end)}`;
          return (
            <g
              key={t.id}
              className={on ? 'hit on' : 'hit'}
              opacity={chain && !on ? 0.25 : 1}
              onClick={() => onFocus(focus === t.id ? null : t.id)}
            >
              <title>{`${t.title}: ${when} · ${t.owner || 'ohne Verantwortliche'} · ${STATUS_LABEL[t.status]}`}</title>
              <rect className="bg" x="0" y={ry - ROW / 2} width={W} height={ROW} fill={t.id === focus ? 'var(--hl2)' : on ? 'var(--hl)' : 'transparent'} />
              <g
                className="edit"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onEdit(t);
                }}
              >
                <rect x="0" y={ry - ROW / 2} width="28" height={ROW} fill="transparent" />
                <path d={`M9 ${ry + 6}l1 -4l7 -7l3 3l-7 7z`} fill="none" stroke="var(--muted)" strokeWidth="1.4" strokeLinejoin="round" />
              </g>
              <text x="32" y={ry + 4} fontSize="13" fill="var(--ink)" opacity={t.status === 'done' ? 0.6 : 1}>
                {clip(t.title, narrow ? 15 : 26)}
              </text>
              <text x={L - 12} y={ry + 4} fontSize="11" textAnchor="end" fill="var(--muted)">
                {clip(t.owner, narrow ? 6 : 12)}
              </text>
              {t.milestone ? (
                <>
                  <path d={`M${s} ${ry - 9}l9 9l-9 9l-9 -9z`} fill={fill} />
                  <text x={s + 14} y={ry + 4} fontSize="12" fontWeight="600" fill="var(--ink)">{dayLabel(t.start)}</text>
                </>
              ) : (
                <rect x={s} y={ry - 8} width={Math.max(6, e - s)} height="16" rx="3" fill={fill} />
              )}
            </g>
          );
        })}
        <line x1={tx} x2={tx} y1={AXIS - 6} y2={H - 8} stroke="var(--today)" strokeWidth="1.5" />
        <text x={tx + 4} y={H - 2} fontSize="11" fontWeight="600" fill="var(--today)">heute</text>
        {arrows.map((d) => (
          <path key={d} d={d} fill="none" stroke="var(--ink2)" strokeWidth="1.25" markerEnd="url(#arr)" />
        ))}
      </svg>
    </div>
  );
}
