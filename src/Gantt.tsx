/**
 * The Gantt chart: a list on the left (tracks you can fold, tasks, owners) and
 * a day grid on the right that scrolls sideways and opens at today. A click on
 * a row highlights everything that task waits on (its chain) and dims the rest;
 * the pencil at the row end, or a double click, opens the editor. Arrows show
 * when `showArrows` is on, and always inside a highlighted chain.
 *
 * Example: with "Go live" focused, "Write copy" and "Banner
 * bauen" stay bright, every other row fades, and two lines run from the ends
 * of their bars to the release diamond.
 */
import { useEffect, useRef, useState } from 'react';
import { chainOf, dayLabel, dayNum, isoOf, ordered, STATUS_LABEL, todayIso, type Task } from './plan.ts';

const DAY = 28;
const HEAD = 52;
const GROUP = 40;
const ROW = 34;
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const FOLD_KEY = 'roadmapper.folded';

type Props = {
  tasks: Task[];
  showArrows: boolean;
  focus: string | null;
  onFocus: (id: string | null) => void;
  onEdit: (task: Task) => void;
};

type Group = { track: string; y: number; tasks: Task[] };
type Spot = { y: number; s: number; e: number };

function readFolded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function link(a: Spot, b: Spot) {
  const ex = a.e + 2;
  const sx = b.s - 3;
  if (a.y === b.y) return `M${ex} ${a.y}H${sx}`;
  const dir = b.y > a.y ? 1 : -1;
  if (sx - ex >= 14) {
    const mx = sx - 8;
    return `M${ex} ${a.y}H${mx - 5}Q${mx} ${a.y} ${mx} ${a.y + dir * 5}V${b.y - dir * 5}Q${mx} ${b.y} ${mx + 5} ${b.y}H${sx}`;
  }
  const my = b.y - dir * (ROW / 2);
  return `M${ex} ${a.y}h6V${my}H${sx - 8}V${b.y}H${sx}`;
}

export function Gantt({ tasks, showArrows, focus, onFocus, onEdit }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState(readFolded);

  const today = dayNum(todayIso());
  const list = ordered(tasks);
  const lo = Math.min(...list.map((t) => dayNum(t.start)), today) - 3;
  const hi = Math.max(...list.map((t) => dayNum(t.end)), today) + 10;
  const X = (n: number) => (n - lo) * DAY;
  const W = X(hi);

  useEffect(() => {
    box.current?.scrollTo({ left: X(today) - 3 * DAY });
  }, [lo]);

  const scrollBy = (days: number) => box.current?.scrollBy({ left: days * DAY, behavior: 'smooth' });
  const toToday = () => box.current?.scrollTo({ left: X(today) - 3 * DAY, behavior: 'smooth' });

  function toggle(track: string) {
    const next = new Set(folded);
    if (!next.delete(track)) next.add(track);
    setFolded(next);
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify([...next]));
    } catch {
      // blocked storage only means the folding is forgotten on reload
    }
  }

  const groups: Group[] = [];
  const rows: { task: Task; y: number }[] = [];
  const pos = new Map<string, Spot>();
  let y = HEAD;
  for (const task of list) {
    if (task.track !== groups.at(-1)?.track) {
      groups.push({ track: task.track, y, tasks: [] });
      y += GROUP;
    }
    groups.at(-1)!.tasks.push(task);
    if (folded.has(task.track)) continue;
    const s = X(dayNum(task.start));
    pos.set(task.id, task.milestone
      ? { y: y + ROW / 2, s: s + DAY / 2 - 8, e: s + DAY / 2 + 8 }
      : { y: y + ROW / 2, s: s + 3, e: X(dayNum(task.end) + 1) - 3 });
    rows.push({ task, y });
    y += ROW;
  }
  const H = y + 10;

  const chain = focus && pos.has(focus) ? chainOf(tasks, focus) : null;
  const inChain = (id: string) => !chain || chain.has(id) || id === focus;

  const arrows: { d: string; x: number; y: number }[] = [];
  if (showArrows || chain) {
    for (const t of list) {
      const b = pos.get(t.id);
      for (const dep of t.deps) {
        const a = pos.get(dep);
        if (!a || !b || (chain && !(chain.has(dep) && inChain(t.id)))) continue;
        arrows.push({ d: link(a, b), x: a.e + 2, y: a.y });
      }
    }
  }

  const days: number[] = [];
  for (let n = lo; n < hi; n++) days.push(n);
  const tip = (t: Task) =>
    `${t.title}: ${t.milestone ? dayLabel(t.start) : `${dayLabel(t.start)} bis ${dayLabel(t.end)}`} · ${t.owner || 'ohne Verantwortliche'} · ${STATUS_LABEL[t.status]}`;
  const pick = (id: string) => onFocus(focus === id ? null : id);

  return (
    <div className="gantt">
      <div className="list">
        <div className="nav" style={{ height: HEAD }}>
          <button type="button" aria-label="Eine Woche zurück" onClick={() => scrollBy(-7)}>‹</button>
          <button type="button" onClick={toToday}>Heute</button>
          <button type="button" aria-label="Eine Woche vor" onClick={() => scrollBy(7)}>›</button>
        </div>
        {groups.map((g) => (
          <div key={g.track}>
            <button type="button" className="grp" style={{ height: GROUP }} aria-expanded={!folded.has(g.track)} onClick={() => toggle(g.track)}>
              <span className="ti">{g.track}</span>
              <span className="n">{g.tasks.length}</span>
              <svg className="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" /></svg>
            </button>
            {!folded.has(g.track) && g.tasks.map((t) => (
              <div
                key={t.id}
                className={`task${t.id === focus ? ' sel' : ''}${inChain(t.id) ? '' : ' dim'}${t.status === 'done' ? ' done' : ''}`}
                style={{ height: ROW }}
                title={tip(t)}
                onClick={() => pick(t.id)}
                onDoubleClick={() => onEdit(t)}
              >
                <span className="ti">{t.title}</span>
                <span className="who">{t.owner}</span>
                <button
                  type="button"
                  className="pen"
                  aria-label={`${t.title} bearbeiten`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(t);
                  }}
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l.8-3.2L10.6 3a1.4 1.4 0 012 2l-6.8 6.8z" /></svg>
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="scroll" ref={box}>
        <svg
          className="chart"
          width={W}
          height={H}
          onClick={(e) => {
            if (!(e.target as Element).closest('.hit')) onFocus(null);
          }}
        >
          {days.map((n) => {
            const wd = new Date(n * 864e5).getUTCDay();
            return (
              <g key={n}>
                {(wd === 0 || wd === 6) && <rect x={X(n)} y={HEAD} width={DAY} height={H - HEAD} fill="var(--soft)" />}
                <line x1={X(n)} x2={X(n)} y1={HEAD - 26} y2={H} stroke="var(--line)" />
              </g>
            );
          })}
          {days.filter((n, i) => i === 0 || isoOf(n).endsWith('-01')).map((n) => (
            <text key={n} x={X(n) + 8} y={18} className="month">{`${MONTHS[+isoOf(n).slice(5, 7) - 1]} ${isoOf(n).slice(0, 4)}`}</text>
          ))}
          {days.map((n) => (
            <g key={n}>
              {n === today && <rect x={X(n) + 3} y={HEAD - 22} width={DAY - 6} height={18} rx="6" fill="var(--acc)" />}
              <text x={X(n) + DAY / 2} y={HEAD - 9} textAnchor="middle" className={n === today ? 'day now' : 'day'}>{+isoOf(n).slice(8, 10)}</text>
            </g>
          ))}
          <line x1="0" x2={W} y1={HEAD - 26} y2={HEAD - 26} stroke="var(--div)" />
          <line x1="0" x2={W} y1={HEAD} y2={HEAD} stroke="var(--div)" />
          {groups.map((g) => {
            const a = Math.min(...g.tasks.map((t) => dayNum(t.start)));
            const b = Math.max(...g.tasks.map((t) => dayNum(t.end))) + 1;
            return <rect key={g.track} x={X(a) + 3} y={g.y + GROUP / 2 - 2} width={X(b) - X(a) - 6} height="4" rx="2" fill="var(--bar)" />;
          })}
          {rows.map(({ task: t, y: ry }) => {
            const p = pos.get(t.id)!;
            const cy = ry + ROW / 2;
            const fill = t.status === 'done' ? p.e - p.s : t.status === 'running' ? Math.min(p.e - p.s, Math.max(14, X(today + 1) - p.s)) : 0;
            return (
              <g key={t.id} className="hit" opacity={inChain(t.id) ? 1 : 0.3} onClick={() => pick(t.id)} onDoubleClick={() => onEdit(t)}>
                <title>{tip(t)}</title>
                <rect x="0" y={ry} width={W} height={ROW} fill={t.id === focus ? 'var(--hl)' : 'transparent'} />
                {t.milestone ? (
                  <>
                    <rect x={p.s + 2} y={cy - 6} width="12" height="12" rx="2" transform={`rotate(45 ${p.s + 8} ${cy})`} fill={t.status === 'done' ? 'var(--acc)' : 'var(--ink)'} />
                    <text x={p.e + 6} y={cy + 4} className="mdate">{dayLabel(t.start)}</text>
                  </>
                ) : (
                  <>
                    <rect x={p.s} y={cy - 7} width={Math.max(6, p.e - p.s)} height="14" rx="7" fill={t.status === 'running' ? 'var(--acc2)' : 'var(--bar)'} />
                    {fill > 0 && <rect x={p.s} y={cy - 7} width={fill} height="14" rx="7" fill="var(--acc)" />}
                  </>
                )}
              </g>
            );
          })}
          <line x1={X(today) + DAY / 2} x2={X(today) + DAY / 2} y1={HEAD} y2={H} stroke="var(--acc)" strokeWidth="1.5" />
          {arrows.map((a) => (
            <g key={a.d} className="arrow">
              <path d={a.d} />
              <circle cx={a.x} cy={a.y} r="2.5" />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
