"""How fast does a decoder go stale, and what brings it back?

One person, 13 recording days, 7 arm and hand movements (FALCON H1, DANDI 000954).

    python h1_load.py data/000954 data/h1.npz
    python aging.py data/h1.npz

Settings were chosen on the first 6 days. The last 7 are the test.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

import numpy as np

HZ, TAU, LAGS = 50, 12, (0, 8, 16)  # 240 ms smoothing, plus 160 and 320 ms of history
LAM_DAY, LAM_PAST, LAM_ADAPT = 3, 10, 10
CLIP, FLOOR = 3, 0.1  # caps what one noisy electrode can do
CAL = 48  # seconds of labeled data for a recalibration

D = np.load(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "web" / "public"
# "minival" files repeat the start of the calibration files, so they are left out.
files = [str(n) for n in D["names"] if "minival" not in str(n)]
rec = {n: {k: D[f"{n}|{k}"] for k in ("S", "pos", "vel", "mask", "trial")} for n in files}
days = sorted({n.split("|")[1] for n in files})
date = lambda d: datetime.strptime(d, "%Y%m%d")
offset = {d: (date(d) - date(days[0])).days for d in days}
late = days[6:]


def features(S):
    keep, g = np.exp(-1 / TAU), S[:25].mean(0)
    E = np.zeros(S.shape, np.float32)
    for t in range(len(S)):
        g = keep * g + (1 - keep) * S[t]
        E[t] = g
    return np.concatenate([np.roll(E, k, 0) for k in LAGS], 1)  # first 25 bins are never used


F = {n: features(r["S"].astype(np.float32)) for n, r in rec.items()}
NF = 176 * len(LAGS)


def split(d):
    """Test on the last 3 trials of the day. Calibrate on anything earlier that day."""
    f = [n for n in files if d in n]
    tr = rec[f[-1]]["trial"]
    cut = 0 if d in late else int(np.argmax(tr == np.unique(tr)[-3]))
    pool = [(n, 25, len(F[n])) for n in f[:-1]] + ([(f[-1], 25, cut)] if cut else [])
    return pool, (f[-1], max(cut, 25), len(tr))


def get(segs):
    X, Y = [], []
    for n, a, b in segs:
        m = rec[n]["mask"][a:b]
        X.append(F[n][a:b][m])
        Y.append(rec[n]["vel"][a:b][m])
    return np.concatenate(X), np.concatenate(Y)


stats = lambda X: (X.mean(0), np.sqrt(X.var(0) + FLOOR**2))
norm = lambda X, s: np.clip((X - s[0]) / s[1], -CLIP, CLIP)


def ridge(X, Y, lam, start=0):
    """Ridge that shrinks toward `start` instead of zero."""
    R = Y - X @ start if np.ndim(start) else Y
    return start + np.linalg.solve(X.T @ X + lam * 3000 * np.eye(NF), X.T @ R)


def from_past(prev):
    """One decoder from every earlier day, each day normalized to itself."""
    P = [get([(n, 25, len(F[n])) for n in files if d in n]) for d in prev]
    X = np.concatenate([norm(x, stats(x)) for x, _ in P])
    Y = np.concatenate([y for _, y in P])
    return np.linalg.solve(X.T @ X / len(X) + LAM_PAST * 3000 / len(X) * np.eye(NF), X.T @ Y / len(X))


def r2(Y, P):
    return float(1 - ((Y - P) ** 2).sum() / ((Y - Y.mean(0)) ** 2).sum())


X0, Y0 = get(split(days[0])[0])
s0 = stats(X0)
W0 = ridge(norm(X0, s0), Y0, LAM_DAY)

scores, clips = {}, []
STEP, SECS = 2, 40
for i, d in enumerate(days):
    pool, test = split(d)
    if i == 0:
        ways = {k: (s0, W0) for k in ("alone", "rezero", "recal", "past", "past_recal")}
    else:
        Xc, Yc = (a[-CAL * HZ :] for a in get(pool))
        s = stats(Xc)  # needs spikes from today, but no labels
        Zc, Wp = norm(Xc, s), from_past(days[:i])
        ways = dict(alone=(s0, W0), rezero=(s, W0), recal=(s, ridge(Zc, Yc, LAM_ADAPT, W0)),
                    past=(s, Wp), past_recal=(s, ridge(Zc, Yc, LAM_ADAPT, Wp)))
    Xt, Yt = get([test])
    for k, (st, W) in ways.items():
        scores.setdefault(k, []).append(r2(Yt, norm(Xt, st) @ W))
    # Clip for the 3D arm: true positions, then decoded velocity for three of the ways.
    n, a, b = test
    b = a + min(b - a, SECS * HZ) // STEP * STEP
    vel = [(norm(F[n][a:b], ways[k][0]) @ ways[k][1]).reshape(-1, STEP, 7).sum(1) for k in ("alone", "recal", "past")]
    clips.append(np.concatenate([rec[n]["pos"][a:b:STEP], *vel], 1))

rng = np.random.default_rng(0)
print(f"{'':12}first day {scores['alone'][0]:.2f}, then the mean of the last {len(late)} days (95% bootstrap over days)")
summary = {}
for k, v in scores.items():
    v = np.array(v[6:])
    lo, hi = np.percentile(rng.choice(v, (5000, len(v))).mean(1), [2.5, 97.5])
    summary[k] = [round(float(x), 3) for x in (v.mean(), lo, hi)]
    print(f"{k:12}{v.mean():6.2f}  [{lo:.2f}, {hi:.2f}]")

rates = np.stack([np.concatenate([rec[n]["S"] for n in files if d in n]).mean(0) * HZ for d in days], 1)
order = np.argsort(-rates[:, 0])
allpos = np.concatenate([r["pos"] for r in rec.values()])
scale = [2e4 / float(np.abs(np.concatenate([c[:, :7] for c in clips])).max()), 2e4 / float(np.abs(np.concatenate([c[:, 7:] for c in clips])).max())]
buf = b"".join(np.concatenate([c[:, :7] * scale[0], c[:, 7:] * scale[1]], 1).round().astype("<i2").tobytes() for c in clips)
(out / "arm.bin").write_bytes(buf)
(out / "aging.json").write_text(json.dumps(dict(
    days=[offset[d] for d in days], firstTest=6, cal=CAL, hz=HZ // STEP, frames=[len(c) for c in clips], scale=scale,
    lo=allpos.min(0).round(4).tolist(), hi=allpos.max(0).round(4).tolist(),
    scores={k: np.round(v, 3).tolist() for k, v in scores.items()}, summary=summary,
    rates=rates[order].round(1).tolist()), separators=(",", ":")))
