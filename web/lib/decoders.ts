export type Kind = "ridge" | "kalman" | "gru";
export type Model = {
  synthetic: boolean; bin: number; units: number; seconds: number;
  r2: Record<Kind, number>; velScale: number; mu: number[]; sd: number[];
  center: number[]; size: number; speed95: number; enc: number[][];
  ridge: { hist: number; W: number[][][]; b: number[] };
  kalman: { M: number[][]; K: number[][]; b: number[]; lag: number; keep: number };
  gru: { wi: number[][]; wh: number[][]; bi: number[]; bh: number[]; wo: number[][]; bo: number[] };
};
export type Vec = [number, number];
/** Takes one bin of spike counts, returns scaled velocity. Only ever sees the past. */
export type Decoder = { step(counts: ArrayLike<number>): Vec };

const sig = (x: number) => 1 / (1 + Math.exp(-x));

export function makeDecoder(m: Model, kind: Kind): Decoder {
  const N = m.units;
  const norm = (c: ArrayLike<number>) => {
    const z = new Float64Array(N);
    for (let i = 0; i < N; i++) z[i] = (c[i] - m.mu[i]) / m.sd[i];
    return z;
  };
  const silent = norm(new Float64Array(N));

  if (kind === "ridge") {
    const { hist, W, b } = m.ridge;
    const past: Float64Array[] = Array(hist).fill(silent);
    return {
      step(c) {
        past.unshift(norm(c));
        past.pop();
        let x = b[0], y = b[1];
        for (let k = 0; k < hist; k++)
          for (let i = 0; i < N; i++) {
            x += past[k][i] * W[k][i][0];
            y += past[k][i] * W[k][i][1];
          }
        return [x, y];
      },
    };
  }

  if (kind === "kalman") {
    const { M, K, b, lag, keep } = m.kalman; // state: velocity, then acceleration
    let smooth = new Float64Array(N);
    const queue: Float64Array[] = Array(lag).fill(smooth);
    let s = new Float64Array(M.length);
    return {
      step(c) {
        const z0 = norm(c);
        smooth = smooth.map((v, i) => keep * v + (1 - keep) * z0[i]);
        queue.push(smooth);
        const z = queue.shift()!;
        const n = new Float64Array(M.length);
        for (let r = 0; r < n.length; r++) {
          n[r] = b[r];
          for (let j = 0; j < n.length; j++) n[r] += M[r][j] * s[j];
          for (let i = 0; i < N; i++) n[r] += K[r][i] * z[i];
        }
        s = n;
        return [s[0], s[1]];
      },
    };
  }

  const { wi, wh, bi, bh, wo, bo } = m.gru; // PyTorch gate order: reset, update, new
  const H = bo.length ? wo[0].length : 0;
  let h = new Float64Array(H);
  return {
    step(c) {
      const z = norm(c);
      const a = new Float64Array(3 * H), r = new Float64Array(3 * H);
      for (let g = 0; g < 3 * H; g++) {
        let p = bi[g], q = bh[g];
        for (let i = 0; i < N; i++) p += wi[g][i] * z[i];
        for (let j = 0; j < H; j++) q += wh[g][j] * h[j];
        a[g] = p;
        r[g] = q;
      }
      const n = new Float64Array(H);
      for (let j = 0; j < H; j++) {
        const reset = sig(a[j] + r[j]), update = sig(a[H + j] + r[H + j]);
        n[j] = (1 - update) * Math.tanh(a[2 * H + j] + reset * r[2 * H + j]) + update * h[j];
      }
      h = n;
      const o: Vec = [bo[0], bo[1]];
      for (let k = 0; k < 2; k++) for (let j = 0; j < H; j++) o[k] += wo[k][j] * h[j];
      return o;
    },
  };
}
