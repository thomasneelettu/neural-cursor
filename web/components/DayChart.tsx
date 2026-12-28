"use client";
import { useEffect, useRef, useState } from "react";
import { MODES, type Aging, type Mode } from "../lib/aging";

const LOW = -0.3, HIGH = 0.5;

export default function DayChart({ a, day, mode, pick }: { a: Aging; day: number; mode: Mode; pick: (d: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const h = w < 600 ? 300 : 340, L = 40, R = w < 600 ? 14 : 170, T = 30, B = 40, last = a.days[a.days.length - 1];
  const x = (d: number) => L + (d / last) * (w - L - R);
  const y = (v: number) => T + ((HIGH - Math.max(LOW, v)) / (HIGH - LOW)) * (h - T - B);
  const cut = (x(a.days[a.firstTest - 1]) + x(a.days[a.firstTest])) / 2;
  const modes = (Object.keys(MODES) as Mode[]).sort((p, q) => +(p === mode) - +(q === mode));
  const ends: Record<Mode, number> = { past: y(a.scores.past[12]), recal: y(a.scores.recal[12]), alone: y(a.scores.alone[12]) };
  if (ends.recal - ends.past < 18) ends.recal = ends.past + 18;
  return (
    <div ref={box} className="chart">
      <svg width={w} height={h} role="img" aria-label="Decoding score by day for three methods. Leaving the decoder alone falls below zero. Learning from past days stays highest.">
        <rect x={cut} y={T} width={w - R - cut + 6} height={h - T - B} fill="#e8ede8" />
        <text x={L} y={16}>Tuning days</text><text x={cut + 8} y={16}>Test days</text>
        {[-0.2, 0, 0.2, 0.4].map((v) => <g key={v}><line x1={L} x2={w - R + 6} y1={y(v)} y2={y(v)} stroke={v ? "#dbe2dc" : "#5b6862"} /><text x={L - 8} y={y(v) + 5} textAnchor="end" className="num">{v === 0 ? "0" : v.toFixed(1).replace("-", "\u2212")}</text></g>)}
        <line x1={x(a.days[day])} x2={x(a.days[day])} y1={T} y2={h - B} stroke="#17211d" strokeDasharray="2 4" />
        {modes.map((k) => {
          const c = MODES[k].color, s = a.scores[k];
          return <g key={k} opacity={k === mode ? 1 : 0.55}>
            <polyline fill="none" stroke={c} strokeWidth={k === mode ? 3 : 2} strokeLinejoin="round" points={s.map((v, i) => `${x(a.days[i])},${y(v)}`).join(" ")} />
            {s.map((v, i) => v < LOW
              ? <path key={i} d={`M${x(a.days[i]) - 5},${y(LOW) - 3}h10l-5,9z`} fill={c} />
              : <circle key={i} cx={x(a.days[i])} cy={y(v)} r={i === day ? 6 : 3.5} fill={c} />)}
            {w >= 600 && <text x={w - R + 14} y={ends[k] + 5} fill={c} style={{ fontWeight: k === mode ? 600 : 400 }}>{MODES[k].label}</text>}
          </g>;
        })}
        {[0, 7, 14, 19, 26, 32, 39].map((d) => <text key={d} x={x(d)} y={h - 14} textAnchor="middle" className="num">{d + 1}</text>)}
        {a.days.map((d, i) => {
          const l = i ? (x(a.days[i - 1]) + x(d)) / 2 : 0, r = i < 12 ? (x(a.days[i + 1]) + x(d)) / 2 : w - R + 6;
          return <rect key={d} x={l} y={T} width={r - l} height={h - T} fill="transparent" style={{ cursor: "pointer" }} onClick={() => pick(i)}><title>{`Day ${d + 1}`}</title></rect>;
        })}
      </svg>
      {w < 600 && <div className="key">{(Object.keys(MODES) as Mode[]).map((k) => <span key={k}><i style={{ background: MODES[k].color }} />{MODES[k].label}</span>)}</div>}
      <p className="quiet">Triangles are scores too low to fit. The worst is {Math.min(...a.scores.alone).toFixed(2).replace("-", "\u2212")}.</p>
    </div>
  );
}
