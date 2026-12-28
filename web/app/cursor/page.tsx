"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NAMES } from "../../components/Picker";
import Play from "../../components/Play";
import Replay, { type Clip } from "../../components/Replay";
import type { Kind, Model } from "../../lib/decoders";

export default function Page() {
  const [d, setD] = useState<{ m: Model; clip: Clip } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    Promise.all(["/model.json", "/replay.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw 0; return r.json(); })))
      .then(([m, clip]) => setD({ m, clip })).catch(() => setErr(true));
  }, []);
  const m = d?.m;
  return (
    <main>
      {m?.synthetic && <p className="warn"><strong>Test build on synthetic data.</strong> These spikes were made by a script, not recorded from a brain. Run setup.sh to train on the real recording.</p>}
      <nav><Link href="/">Arm: how decoders age</Link><span aria-current="page">Cursor: decoding live</span><Link href="/copilot">Arm: co-pilot</Link></nav>
      <h1>Moving a cursor with spikes</h1>
      <p>Neurons in motor cortex fire in patterns that track where the arm is going. The decoders on this page read those spikes 20 milliseconds at a time and turn them into cursor movement, entirely in your browser.</p>
      {err && <p role="alert">The model files didn&apos;t load. Refresh to try again.</p>}
      {!d && !err && <p>Loading the decoders…</p>}
      {d && m && <>
        <section>
          <h2>{m.synthetic ? "Replay a test recording" : "Replay a real recording"}</h2>
          <p>{m.synthetic ? "Generated" : "A monkey's"} reaches, from a stretch the decoders never trained on. Each row on the right is one of {m.units} neurons. The decoded path restarts from the true position every 3 seconds, because small velocity errors add up.</p>
          <Replay m={m} clip={d.clip} />
        </section>
        <section>
          <h2>Try steering it yourself</h2>
          <p>Point or drag on the grid. Your aim drives simulated neurons whose tuning was fitted to the recording, and the decoder sees only their spikes. Then take neurons away and see how long you keep control. Lost channels are masked at their average rate, as if the system knew they had died.</p>
          <Play m={m} />
        </section>
        <section>
          <h2>How well it works</h2>
          <p>Velocity R² on the last 20% of the recording, held out in time. 1 is perfect and 0 is no better than guessing the average.</p>
          <table><thead><tr><th>Decoder</th><th>R²</th></tr></thead><tbody>
            {(Object.keys(NAMES) as Kind[]).map((k) => <tr key={k}><td>{NAMES[k]}</td><td className="num">{m.r2[k].toFixed(3)}</td></tr>)}
          </tbody></table>
          <p>This is one {m.synthetic ? "synthetic" : "animal, one"} session of {Math.round(m.seconds / 60)} minutes. The steering game is a simulation, so its scores can&apos;t be compared with results from people using implants.</p>
          {!m.synthetic && <p>Data: <a href="https://dandiarchive.org/dandiset/000129">MC_RTT, DANDI 000129</a>, recorded by Joseph O&apos;Doherty and colleagues, packaged by the <a href="https://neurallatents.github.io">Neural Latents Benchmark</a>, CC BY 4.0. Binned and filtered here.</p>}
        </section>
      </>}
    </main>
  );
}
