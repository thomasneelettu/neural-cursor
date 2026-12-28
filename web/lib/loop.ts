import { makeDecoder, type Decoder, type Kind, type Model, type Vec } from "./decoders.ts";

function poisson(rate: number) {
  const limit = Math.exp(-rate);
  let k = 0, p = Math.random();
  while (p > limit) { k++; p *= Math.random(); }
  return k;
}

/**
 * Closed loop: where you point becomes an intended velocity, simulated neurons
 * fire for that intention, and a decoder that sees only the spikes moves the cursor.
 * Positions run 0 to 1 across the board, y up.
 */
export class Loop {
  cursor: Vec = [0.5, 0.5];
  counts: Uint8Array;
  /** What the decoder sees: dead channels masked to their mean, added noise re-centered. */
  private seen: Float64Array;
  silenced = 0; // share of neurons lost
  noise = 0; // extra random spikes, as a share of each neuron's normal rate
  private order: number[];
  private decoder!: Decoder;
  private m: Model;

  constructor(m: Model, kind: Kind) {
    this.m = m;
    this.counts = new Uint8Array(m.units);
    this.seen = new Float64Array(m.units);
    this.order = Array.from({ length: m.units }, (_, i) => (i * 61 + 17) % m.units);
    // Fall back to a plain order if the stride repeats units.
    if (new Set(this.order).size < m.units) this.order = this.order.map((_, i) => i);
    this.setDecoder(kind);
  }
  setDecoder(kind: Kind) { this.decoder = makeDecoder(this.m, kind); }

  step(target: Vec | null) {
    const { m } = this;
    let vx = 0, vy = 0;
    if (target) {
      const toVel = (4 * m.size) / m.velScale;
      vx = (target[0] - this.cursor[0]) * toVel;
      vy = (target[1] - this.cursor[1]) * toVel;
      const s = Math.hypot(vx, vy);
      if (s > m.speed95) { vx *= m.speed95 / s; vy *= m.speed95 / s; }
    }
    const speed = Math.hypot(vx, vy);
    const lost = Math.round(this.silenced * m.units);
    for (let k = 0; k < m.units; k++) {
      const i = this.order[k];
      if (k < lost) { this.counts[i] = 0; this.seen[i] = m.mu[i]; continue; }
      const [b, x, y, s] = m.enc[i];
      const rate = Math.min(Math.exp(b + x * vx + y * vy + s * speed), 6);
      this.counts[i] = poisson(rate + this.noise * m.mu[i]);
      this.seen[i] = this.counts[i] - this.noise * m.mu[i];
    }
    const v = this.decoder.step(this.seen);
    const k = (m.velScale * m.bin) / m.size;
    this.cursor = [
      Math.min(1, Math.max(0, this.cursor[0] + v[0] * k)),
      Math.min(1, Math.max(0, this.cursor[1] + v[1] * k)),
    ];
  }
}
