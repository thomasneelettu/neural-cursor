"use client";
import { useEffect, useRef } from "react";
import type { Aging } from "../lib/aging";
import { fit } from "../lib/draw";

export default function Rates({ a }: { a: Aging }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const { g, w, h } = fit(ref.current!), n = a.rates.length, cw = w / a.days.length, ch = h / n;
      a.rates.forEach((row, r) => row.forEach((v, d) => {
        const k = Math.min(1, Math.sqrt(v / 80)); // square root keeps quiet channels visible
        g.fillStyle = `rgb(${Math.round(255 - 232 * k)},${Math.round(255 - 222 * k)},${Math.round(255 - 226 * k)})`;
        g.fillRect(d * cw, r * ch, cw - 2, ch + 0.5);
      }));
    };
    const ro = new ResizeObserver(draw);
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, [a]);
  return (
    <div className="rates">
      <canvas ref={ref} role="img" aria-label="Firing rate of each channel on each of the 13 days" />
      <div className="cols num">{a.days.map((d) => <span key={d}>{d + 1}</span>)}</div>
      <p className="quiet">Darker means more spikes per second, up to 80. Columns are recording days.</p>
    </div>
  );
}
