export function fit(c: HTMLCanvasElement) {
  const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext("2d")!;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  return { g, w: r.width, h: r.height };
}
/** Each row is a neuron, each column a 20 ms bin, newest on the right. */
export function raster(c: HTMLCanvasElement, rows: ArrayLike<number>[], span = 150) {
  const { g, w, h } = fit(c);
  if (!rows.length) return;
  const n = rows[0].length, dx = w / span, dy = h / n;
  rows.forEach((r, k) => {
    const x = w - (rows.length - k) * dx;
    for (let i = 0; i < n; i++) if (r[i]) {
      g.globalAlpha = Math.min(1, 0.45 + r[i] * 0.25);
      g.fillStyle = "#17211d";
      g.fillRect(x, i * dy, Math.max(1, dx * 0.7), Math.max(1, dy * 0.8));
    }
  });
  g.globalAlpha = 1;
}
export function trail(g: CanvasRenderingContext2D, pts: number[][], color: string) {
  g.strokeStyle = color; g.lineWidth = 2; g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.stroke();
  const e = pts[pts.length - 1];
  if (e) { g.fillStyle = color; g.beginPath(); g.arc(e[0], e[1], 7, 0, 7); g.fill(); }
}
