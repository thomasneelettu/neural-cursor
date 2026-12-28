"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Kind, Model, Vec } from "../lib/decoders";
import { fit, raster } from "../lib/draw";
import { Loop } from "../lib/loop";
import Picker from "./Picker";

const G = 6, HOLD = 0.4, ROUND = 60;

export default function Play({ m }: { m: Model }) {
  const [kind, setKind] = useState<Kind>("gru");
  const [lost, setLost] = useState(0);
  const [noise, setNoise] = useState(0);
  const [hud, setHud] = useState({ state: "idle" as "idle" | "live" | "done", hits: 0, left: ROUND });
  const board = useRef<HTMLCanvasElement>(null), ras = useRef<HTMLCanvasElement>(null);
  const sim = useRef<Loop | null>(null), aim = useRef<Vec | null>(null);
  const game = useRef({ live: false, hits: 0, left: ROUND, held: 0, cell: [4, 4] });
  if (!sim.current) sim.current = new Loop(m, kind);

  useEffect(() => { sim.current!.setDecoder(kind); }, [kind]);
  useEffect(() => { sim.current!.silenced = lost / 100; sim.current!.noise = noise / 100; }, [lost, noise]);

  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0;
    const history: Uint8Array[] = [];
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = sim.current!, q = game.current;
      while (acc >= m.bin) {
        acc -= m.bin;
        s.step(aim.current);
        history.push(s.counts.slice());
        if (history.length > 150) history.shift();
        if (!q.live) continue;
        q.left -= m.bin;
        const cx = Math.min(G - 1, Math.floor(s.cursor[0] * G)), cy = Math.min(G - 1, Math.floor(s.cursor[1] * G));
        q.held = cx === q.cell[0] && cy === q.cell[1] ? q.held + m.bin : 0;
        if (q.held >= HOLD) {
          q.hits++; q.held = 0;
          const old = q.cell.join();
          do q.cell = [Math.floor(Math.random() * G), Math.floor(Math.random() * G)]; while (q.cell.join() === old);
          setHud({ state: "live", hits: q.hits, left: q.left });
        }
        if (q.left <= 0) { q.live = false; setHud({ state: "done", hits: q.hits, left: 0 }); }
        else if (Math.ceil(q.left) !== Math.ceil(q.left + m.bin)) setHud({ state: "live", hits: q.hits, left: q.left });
      }
      if (!board.current || !ras.current) return;
      const { g, w } = fit(board.current), u = w / G;
      if (q.live) {
        const x = q.cell[0] * u, y = (G - 1 - q.cell[1]) * u;
        g.fillStyle = "#cfe3d8"; g.fillRect(x, y, u, u);
        g.fillStyle = "#6fae8d"; g.fillRect(x, y + u * (1 - q.held / HOLD), u, u * q.held / HOLD);
      }
      g.strokeStyle = "#dde3de"; g.lineWidth = 1; g.beginPath();
      for (let i = 1; i < G; i++) { g.moveTo(i * u, 0); g.lineTo(i * u, w); g.moveTo(0, i * u); g.lineTo(w, i * u); }
      g.stroke();
      if (aim.current) {
        g.strokeStyle = "#17211d"; g.lineWidth = 1.5; g.beginPath();
        g.arc(aim.current[0] * w, (1 - aim.current[1]) * w, 11, 0, 7); g.stroke();
      }
      g.fillStyle = "#d43d12"; g.beginPath(); g.arc(s.cursor[0] * w, (1 - s.cursor[1]) * w, 8, 0, 7); g.fill();
      raster(ras.current, history);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m]);

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const c = (x: number) => Math.min(1, Math.max(0, x));
    aim.current = [c((e.clientX - r.left) / r.width), c(1 - (e.clientY - r.top) / r.height)];
  };
  const start = () => {
    game.current = { live: true, hits: 0, left: ROUND, held: 0, cell: [4, 4] };
    setHud({ state: "live", hits: 0, left: ROUND });
  };

  return (
    <>
      <div className="stage">
        <canvas ref={board} className="square play" onPointerMove={move} onPointerDown={move} role="img" aria-label="Target grid. Point where you want the decoded cursor to go." />
        <canvas ref={ras} className="raster" role="img" aria-label="Simulated spikes" />
      </div>
      <div className="bar">
        <button onClick={start}>{hud.state === "idle" ? "Start 60 second round" : "Restart"}</button>
        <span className="num" aria-live="polite">
          {hud.state === "idle" ? "Hold the orange dot on the green square" : hud.state === "live" ? `${hud.hits} hit, ${Math.ceil(hud.left)}s left` : `Final: ${hud.hits} targets per minute`}
        </span>
      </div>
      <div className="bar">
        <Picker id="play" value={kind} set={setKind} />
        <label className="slide"><span>Neurons lost <output>{lost}%</output></span><input type="range" max={95} step={5} value={lost} onChange={(e) => setLost(+e.target.value)} /></label>
        <label className="slide"><span>Added noise <output>{noise}%</output></span><input type="range" max={300} step={10} value={noise} onChange={(e) => setNoise(+e.target.value)} /></label>
      </div>
    </>
  );
}
