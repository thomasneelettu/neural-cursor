"use client";
import { useEffect, useRef, useState } from "react";
import { makeDecoder, type Kind, type Model } from "../lib/decoders";
import { fit, raster, trail } from "../lib/draw";
import Picker from "./Picker";

export type Clip = { spikes: string[]; pos: number[][]; vel: number[][] };
const ANCHOR = 150; // bins between re-anchors (3 s)

export default function Replay({ m, clip }: { m: Model; clip: Clip }) {
  const [kind, setKind] = useState<Kind>("gru");
  const [on, setOn] = useState(true);
  const board = useRef<HTMLCanvasElement>(null), ras = useRef<HTMLCanvasElement>(null);
  const at = useRef(0), playing = useRef(on);
  playing.current = on;

  useEffect(() => {
    const counts = clip.spikes.map((r) => Uint8Array.from(r, Number));
    const d = makeDecoder(m, kind);
    const dec: number[][] = [];
    counts.forEach((c, t) => {
      const v = d.step(c);
      const from = t % ANCHOR === 0 ? clip.pos[t] : dec[t - 1];
      dec.push(t % ANCHOR === 0 ? [...from] : [from[0] + v[0] * m.velScale * m.bin, from[1] + v[1] * m.velScale * m.bin]);
    });
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (playing.current) acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      while (acc >= m.bin) { acc -= m.bin; at.current = (at.current + 1) % counts.length; }
      if (!board.current || !ras.current) return;
      const t = at.current, { g, w } = fit(board.current);
      const px = (p: number[]) => [w * (0.5 + 0.84 * (p[0] - m.center[0]) / m.size), w * (0.5 - 0.84 * (p[1] - m.center[1]) / m.size)];
      const s = Math.max(t - (t % ANCHOR), t - 40);
      trail(g, clip.pos.slice(s, t + 1).map(px), "#17211d");
      trail(g, dec.slice(s, t + 1).map(px), "#d43d12");
      raster(ras.current, counts.slice(Math.max(0, t - 149), t + 1));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m, clip, kind]);

  return (
    <>
      <div className="stage">
        <canvas ref={board} className="square" role="img" aria-label="Actual and decoded cursor paths" />
        <canvas ref={ras} className="raster" role="img" aria-label="Spikes from each neuron over the last three seconds" />
      </div>
      <div className="bar">
        <Picker id="replay" value={kind} set={setKind} />
        <button onClick={() => setOn(!on)}>{on ? "Pause" : "Play"}</button>
        <div className="key"><span><i />actual</span><span><i className="d" />decoded from spikes</span></div>
      </div>
    </>
  );
}
