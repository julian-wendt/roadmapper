/**
 * The Gantt chart: a list on the left (tracks you can fold, tasks, owners) and
 * a day grid on the right that fills the window, scrolls sideways when the
 * plan is longer, and opens at today. A click on
 * a row highlights everything that task waits on (its chain) and dims the rest;
 * the pencil at the row end, or a double click, opens the editor. The status
 * button next to the pencil, or a right click on a row or bar, opens a menu that
 * sets the status at once. Arrows show when `showArrows` is on, and always
 * inside a highlighted chain.
 *
 * Example: with "Go live" focused, "Write copy" and "Banner
 * bauen" stay bright, every other row fades, and two lines run from the ends
 * of their bars to the release diamond.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { chainOf, dayLabel, dayNum, isoOf, ordered, STATUS_LABEL, todayIso, type Status, type Task } from './plan.ts';
import { StatusDot, StatusMenu } from './StatusMenu.tsx';

const MIN_DAY = 12;
const HEAD = 52;
const GROUP = 48;
const ROW = 44;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FOLD_KEY = 'roadmapper.folded';

type Props = {
  tasks: Task[];
  showArrows: boolean;
  focus: string | null;
  onFocus: (id: string | null) => void;
  onEdit: (task: Task) => void;
  onStatus: (task: Task, status: Status) => void;
};

type Group = { track: string; y: number; tasks: Task[] };
type Spot = { y: number; s: number; e: number; out?: number };

function readFolded(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOLD_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function link(a: Spot, b: Spot) {
  const ex = (a.out ?? a.e) + 2;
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

export function Gantt({ tasks, showArrows, focus, onFocus, onEdit, onStatus }: Props) {
  const [menu, setMenu] = useState<{ task: Task; x: number; y: number; edit: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [folded, setFolded] = useState(readFolded);

  const today = dayNum(todayIso());
  const list = ordered(tasks);
  const lo = Math.min(...list.map((t) => dayNum(t.start)), today) - 3;
  const hi = Math.max(...list.map((t) => dayNum(t.end)), today) + 10;
  const DAY = Math.max(MIN_DAY, boxWidth / (hi - lo));
  const X = (n: number) => (n - lo) * DAY;
  const W = X(hi);

  useEffect(() => {
    box.current?.scrollTo({ left: X(today) - 3 * DAY });
  }, [lo, DAY]);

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
      ? { y: y + ROW / 2, s: s + DAY / 2 - 8, e: s + DAY / 2 + 8, out: s + DAY / 2 + 18 + dayLabel(task.start).length * 6.5 }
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
        arrows.push({ d: link(a, b), x: (a.out ?? a.e) + 2, y: a.y });
      }
    }
  }

  const days: number[] = [];
  for (let n = lo; n < hi; n++) days.push(n);
  const tip = (t: Task) =>
    `${t.title}: ${t.milestone ? dayLabel(t.start) : `${dayLabel(t.start)} to ${dayLabel(t.end)}`} · ${t.owner || 'no owner'} · ${STATUS_LABEL[t.status]}`;
  const pick = (id: string) => onFocus(focus === id ? null : id);
  const openAt = (t: Task) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMenu({ task: t, x: e.clientX, y: e.clientY, edit: true });
  };

  return (
    <div className="gantt">
      <div className="list">
        <div className="nav" style={{ height: HEAD }}>
          <button type="button" aria-label="One week back" onClick={() => scrollBy(-7)}><svg className="ico" viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 3l-3 3 3 3" /></svg></button>
          <button type="button" onClick={toToday}>Today</button>
          <button type="button" aria-label="One week ahead" onClick={() => scrollBy(7)}><svg className="ico" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 3l3 3-3 3" /></svg></button>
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
                onContextMenu={openAt(t)}
              >
                <span className="ti">{t.title}{t.owner && <span className="who">{t.owner}</span>}</span>
                <button
                  type="button"
                  className={menu?.task.id === t.id && !menu.edit ? 'stat open' : 'stat'}
                  aria-label={`Status of ${t.title}: ${STATUS_LABEL[t.status]}`}
                  aria-haspopup="menu"
                  onClick={(e) => {
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenu({ task: t, x: r.left, y: r.bottom + 4, edit: false });
                  }}
                >
                  <StatusDot status={t.status} />
                </button>
                <button
                  type="button"
                  className="pen"
                  aria-label={`Edit ${t.title}`}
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
            <text key={n} x={X(n) + 8} y={13} dominantBaseline="central" className="month">{`${MONTHS[+isoOf(n).slice(5, 7) - 1]} ${isoOf(n).slice(0, 4)}`}</text>
          ))}
          {days.map((n) => (
            <g key={n}>
              {n === today && <rect x={X(n) + DAY / 2 - 12} y={HEAD - 22} width={24} height={18} rx="4" fill="var(--acc)" />}
              {(DAY >= 22 || n === today || (new Date(n * 864e5).getUTCDay() === 1 && Math.abs(n - today) > 1)) && <text x={X(n) + DAY / 2} y={HEAD - 13} dominantBaseline="central" textAnchor="middle" className={n === today ? 'day now' : 'day'}>{+isoOf(n).slice(8, 10)}</text>}
            </g>
          ))}
          <line x1="0" x2={W} y1={HEAD - 26} y2={HEAD - 26} stroke="var(--div)" />
          <line x1="0" x2={W} y1={HEAD} y2={HEAD} stroke="var(--div)" />
          {groups.map((g) => {
            const a = Math.min(...g.tasks.map((t) => dayNum(t.start)));
            const b = Math.max(...g.tasks.map((t) => dayNum(t.end))) + 1;
            return <rect key={g.track} x={X(a) + 3} y={g.y + GROUP / 2 - 2} width={X(b) - X(a) - 6} height="4" rx="2" fill="var(--bar)" />;
          })}
          {rows.map(({ task: t, y: ry }) => (
            <g key={t.id} className={t.id === focus ? 'hit sel' : 'hit'} onClick={() => pick(t.id)} onDoubleClick={() => onEdit(t)} onContextMenu={openAt(t)}>
              <title>{tip(t)}</title>
              <rect x="0" y={ry} width={W} height={ROW} fill={t.id === focus ? 'var(--hl)' : 'transparent'} />
            </g>
          ))}
          <line x1={X(today) + DAY / 2} x2={X(today) + DAY / 2} y1={HEAD} y2={H} stroke="var(--acc)" strokeWidth="1.5" />
          {arrows.map((a) => (
            <g key={a.d} className="arrow">
              <path d={a.d} />
              <circle cx={a.x} cy={a.y} r="2.5" />
            </g>
          ))}
          {rows.map(({ task: t, y: ry }) => {
            const p = pos.get(t.id)!;
            const cy = ry + ROW / 2;
            const fill = t.status === 'done' ? p.e - p.s : t.status === 'running' ? Math.min(p.e - p.s, Math.max(14, X(today + 1) - p.s)) : 0;
            return (
              <g key={t.id} className={t.id === focus ? 'marks sel' : 'marks'} opacity={inChain(t.id) ? 1 : 0.3}>
                {t.milestone ? (
                  <>
                    <rect x={p.s + 2} y={cy - 6} width="12" height="12" rx="2" transform={`rotate(45 ${p.s + 8} ${cy})`} fill={t.status === 'done' ? 'var(--acc)' : 'var(--ink)'} />
                    <text x={p.e + 6} y={cy} dominantBaseline="central" className="mdate">{dayLabel(t.start)}</text>
                  </>
                ) : (
                  <>
                    <rect x={p.s} y={cy - 8} width={Math.max(6, p.e - p.s)} height="16" rx="4" fill={t.status === 'running' ? 'var(--acc2)' : 'var(--bar)'} />
                    {fill > 0 && <rect x={p.s} y={cy - 8} width={fill} height="16" rx="4" fill="var(--acc)" />}
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {menu && (
        <StatusMenu
          x={menu.x}
          y={menu.y}
          current={menu.task.status}
          edit={menu.edit}
          onPick={(s) => {
            setMenu(null);
            onStatus(menu.task, s);
          }}
          onEdit={() => {
            setMenu(null);
            onEdit(menu.task);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
