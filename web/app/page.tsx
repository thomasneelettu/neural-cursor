"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Arm from "../components/Arm";
import DayChart from "../components/DayChart";
import Rates from "../components/Rates";
import { MODES, loadAging, type Aging, type Mode } from "../lib/aging";

const fmt = (x: number) => x.toFixed(2).replace("-", "\u2212");

export default function Page() {
  const [d, setD] = useState<{ a: Aging; bin: Int16Array } | null>(null);
  const [err, setErr] = useState(false);
  const [day, setDay] = useState(9);
  const [mode, setMode] = useState<Mode>("alone");
  useEffect(() => { loadAging().then(setD).catch(() => setErr(true)); }, []);
  const a = d?.a;
  return (
    <main>
      <nav><span aria-current="page">Arm: how decoders age</span><Link href="/cursor">Cursor: decoding live</Link><Link href="/copilot">Arm: co-pilot</Link></nav>
      <h1>A brain decoder goes stale in days</h1>
      <p>A person with a spinal cord injury watched a virtual arm and tried to move along with it, while sensors in their motor cortex recorded the spikes. I trained a decoder on the first day, then ran it on recordings from the next five and a half weeks.</p>
      {err && <p role="alert">The recordings didn&apos;t load. Refresh to try again.</p>}
      {!d && !err && <p>Loading the recordings…</p>}
      {d && a && <>
        <Arm a={a} bin={d.bin} day={day} mode={mode} />
        <div className="bar">
          <fieldset aria-label="What to do about it">
            {(Object.keys(MODES) as Mode[]).map((k) => (
              <label key={k}><input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} /><span>{MODES[k].label}</span></label>
            ))}
          </fieldset>
          <label className="slide day"><span>Day <output>{a.days[day] + 1}</output></span>
            <input type="range" min={0} max={a.days.length - 1} value={day} onChange={(e) => setDay(+e.target.value)} aria-valuetext={`Day ${a.days[day] + 1}`} />
          </label>
          <span className="num">R² {fmt(a.scores[mode][day])}</span>
        </div>
        <p className="note">{MODES[mode].note}</p>

        <section>
          <h2>Old data beat new calibration</h2>
          <p>Each line is one way of handling a new day. A score of 1 is perfect, and 0 is no better than always guessing the average. Tap a day to load it above.</p>
          <DayChart a={a} day={day} mode={mode} pick={setDay} />
          <table><thead><tr><th>On the last 7 days</th><th>Labeled data needed that day</th><th>R² (95% range)</th></tr></thead><tbody>
            {([["alone", "Leave it alone", "None"], ["rezero", "Re-center each sensor", "None"], ["recal", "Recalibrate", "48 seconds"], ["past", "Learn from every past day", "None"], ["past_recal", "Past days, plus recalibrate", "48 seconds"]] as const).map(([k, name, need]) => (
              <tr key={k}><td>{name}</td><td>{need}</td><td className="num">{fmt(a.summary[k][0])} ({fmt(a.summary[k][1])} to {fmt(a.summary[k][2])})</td></tr>
            ))}
          </tbody></table>
          <p>The decoder that had seen many past days beat the recalibrated day 1 decoder on all seven test days, and adding fresh labels on top barely helped. It also had far more training data, which is the point: that data already exists, and nobody had to stop and practice. Neuralink reported the same direction at a vastly larger scale: <a href="https://neuralink.com/updates/pretraining-on-50000-hours/">pretraining on 50,000 hours</a> let some decoders last for weeks.</p>
        </section>

        <section>
          <h2>What changes underneath</h2>
          <p>Each row is one of 176 sensor channels, sorted by how busy it was on day 1. If nothing drifted, every row would stay one shade from left to right.</p>
          <Rates a={a} />
        </section>

        <section>
          <h2>What this doesn&apos;t show</h2>
          <p>Even the best method here is weak on later days, so nobody could comfortably use this arm. The person was following a scripted movement and couldn&apos;t correct mistakes, which live users do constantly. It&apos;s one person, a linear decoder, and seven test days.</p>
          <p>I picked settings on the first six days. After a first look at the last seven, I capped extreme sensor readings, because one electrode jumped from 14 to 105 spikes per second on day 37, and let the decoder learn from every earlier day. So the final scores come from a second look at the test days.</p>
          <p>Data: <a href="https://dandiarchive.org/dandiset/000954">FALCON H1, DANDI 000954</a>, from the Rehab Neural Engineering Labs at the University of Pittsburgh, CC BY 4.0. Dates are shifted in the source for privacy. Code is on <a href="https://github.com/thomasneelettu/neural-cursor">GitHub</a>.</p>
        </section>
      </>}
    </main>
  );
}
