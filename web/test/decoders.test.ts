import { readFileSync } from "node:fs";
import { makeDecoder, type Kind, type Model } from "../lib/decoders.ts";
import { Loop } from "../lib/loop.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const m: Model = read("../public/model.json");
const clip = read("../public/replay.json"), ref = read("./reference.json");
let failed = false;

for (const kind of ["ridge", "kalman", "gru"] as Kind[]) {
  const d = makeDecoder(m, kind);
  let worst = 0;
  ref[kind].forEach((want: number[], t: number) => {
    const got = d.step([...clip.spikes[t]].map(Number));
    // Python had earlier context, so skip the first 100 bins; counts above 9 are clipped in the clip.
    if (t >= 100) worst = Math.max(worst, Math.abs(got[0] - want[0]), Math.abs(got[1] - want[1]));
  });
  const ok = worst < 0.01;
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"} ${kind} matches Python (largest gap ${worst.toExponential(1)})`);
}

for (const kind of ["ridge", "kalman", "gru"] as Kind[])
  for (const silenced of [0, 0.5, 0.9]) {
    const loop = new Loop(m, kind);
    loop.silenced = silenced;
    let hits = 0, held = 0, cell = [2, 3];
    for (let t = 0; t < 60 / m.bin; t++) {
      loop.step([(cell[0] + 0.5) / 6, (cell[1] + 0.5) / 6]);
      const on = Math.floor(loop.cursor[0] * 6) === cell[0] && Math.floor(loop.cursor[1] * 6) === cell[1];
      held = on ? held + 1 : 0;
      if (held * m.bin >= 0.4) { hits++; held = 0; cell = [Math.floor(Math.random() * 6), Math.floor(Math.random() * 6)]; }
    }
    console.log(`     ${kind}, ${silenced * 100}% silenced: ${hits} targets/min with perfect aim`);
  }
process.exit(failed ? 1 : 0);
