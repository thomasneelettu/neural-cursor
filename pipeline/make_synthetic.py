"""Write a FAKE recording in the same layout as MC_RTT, for testing the code only."""
import sys
import h5py
import numpy as np

rng = np.random.default_rng(7)
FS, DUR, N = 1000, 600, 130
grid = np.linspace(-50, 50, 8)
pos, cur = [], np.zeros(2)
while sum(map(len, pos)) < FS * DUR:
    tgt = rng.choice(grid, 2)
    d = np.linalg.norm(tgt - cur)
    if d < 1:
        continue
    n = int((0.35 + d / 220 + rng.uniform(0, .15)) * FS)
    s = np.linspace(0, 1, n)
    s = 10 * s**3 - 15 * s**4 + 6 * s**5
    bend = rng.normal(0, .12) * np.array([-(tgt - cur)[1], (tgt - cur)[0]])
    pos.append(cur + s[:, None] * (tgt - cur) + np.sin(np.pi * s)[:, None] * bend)
    cur = tgt
pos = np.concatenate(pos)[: FS * DUR]
vel = np.gradient(pos, 1 / FS, axis=0) / 100
sp = np.linalg.norm(vel, axis=1)
th, depth = rng.uniform(0, 2 * np.pi, N), rng.gamma(2, .2, N)
base, sg = np.log(rng.gamma(2, 4, N) + 1), rng.normal(.1, .15, N)
drift = np.cumsum(rng.normal(0, 1, (DUR * 10 + 1, 5)), 0)
drift = (drift - drift.mean(0)) / drift.std(0)
drift = np.stack([np.interp(np.arange(len(pos)) / 100, np.arange(len(drift)), x) for x in drift.T], 1)
load = rng.normal(0, .12, (N, 5))
times = []
for i in range(N):
    lag = int(rng.uniform(60, 140))
    r = np.exp(base[i] + depth[i] * (vel @ [np.cos(th[i]), np.sin(th[i])]) + sg[i] * sp + drift @ load[i])
    r = np.roll(np.minimum(r, 150), -lag)
    times.append(np.where(rng.random(len(r)) < r / FS)[0] / FS)
with h5py.File(sys.argv[1], "w") as f:
    for k, d in (("finger_pos", pos), ("cursor_pos", pos)):
        g = f.create_group(f"processing/behavior/{k}")
        d = d.copy()
        d[300_000:303_000] = np.nan  # a gap, so gap handling gets exercised
        g["data"] = d
        g["timestamps"] = np.arange(len(d)) / FS
    f["units/spike_times"] = np.concatenate(times)
    f["units/spike_times_index"] = np.cumsum([len(x) for x in times])
