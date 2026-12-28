export type Mode = "alone" | "recal" | "past";
export type Aging = {
  days: number[]; firstTest: number; cal: number; hz: number; frames: number[]; scale: [number, number];
  lo: number[]; hi: number[]; rates: number[][];
  scores: Record<Mode | "rezero" | "past_recal", number[]>;
  summary: Record<Mode | "rezero" | "past_recal", [number, number, number]>;
};
export const MODES: Record<Mode, { label: string; color: string; slot: number; note: string }> = {
  alone: { label: "Leave it alone", color: "#d43d12", slot: 0, note: "The day 1 decoder, unchanged." },
  recal: { label: "Recalibrate", color: "#8a6a00", slot: 1, note: "The day 1 decoder, adjusted with 48 seconds of labeled practice from that day." },
  past: { label: "Learn from past days", color: "#17705a", slot: 2, note: "One decoder trained on every earlier day. It only needs today's spikes to re-center the sensors, with no labeled practice." },
};
export async function loadAging() {
  const [a, b] = await Promise.all(["/aging.json", "/arm.bin"].map(async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(u);
    return u.endsWith("json") ? r.json() : r.arrayBuffer();
  }));
  return { a: a as Aging, bin: new Int16Array(b as ArrayBuffer) };
}
const ANCHOR = 3; // seconds between restarts from the true pose
/** Poses for one day: what was cued, and what the decoder makes of the spikes. */
export function poses(a: Aging, bin: Int16Array, day: number, mode: Mode) {
  const start = a.frames.slice(0, day).reduce((s, n) => s + n * 28, 0);
  const real: number[][] = [], dec: number[][] = [];
  for (let t = 0; t < a.frames[day]; t++) {
    const at = (c: number) => bin[start + t * 28 + c];
    const now = Array.from({ length: 7 }, (_, i) => at(i) / a.scale[0]);
    real.push(now);
    if (t % (ANCHOR * a.hz) === 0) { dec.push([...now]); continue; }
    dec.push(dec[t - 1].map((x, i) => {
      const room = (a.hi[i] - a.lo[i]) * 0.15; // the arm has joint limits
      return Math.min(a.hi[i] + room, Math.max(a.lo[i] - room, x + at(7 + MODES[mode].slot * 7 + i) / a.scale[1]));
    }));
  }
  return { real, dec };
}
