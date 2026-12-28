"""Train three causal decoders and export them for the browser.

python train.py path/to/train.nwb            real recording
python train.py path/to/fake.nwb --synthetic labels every output as synthetic
"""
import argparse
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import torch
from sklearn.linear_model import PoissonRegressor

from load import BIN, load, segments

HIST = 20  # 400 ms of past spikes for ridge
ap = argparse.ArgumentParser()
ap.add_argument("nwb")
ap.add_argument("--synthetic", action="store_true")
ap.add_argument("--epochs", type=int, default=40)
args = ap.parse_args()
root = Path(__file__).resolve().parent.parent
out = root / "web" / "public"
torch.manual_seed(0)
np.random.seed(0)

S, P, V, valid = load(args.nwb)
T, N = S.shape
segs = segments(valid)
print(f"{N} units, {valid.sum() * BIN:.0f} s usable in {len(segs)} segment(s)")

# A row counts only if its whole history is inside one segment.
row = np.zeros(T, bool)
for a, b in segs:
    row[a + HIST - 1 : b] = True
rows = np.where(row)[0]
c1, c2 = rows[int(.7 * len(rows))], rows[int(.8 * len(rows))]
GAP = HIST  # keeps history windows from straddling two splits
tr, va, te = rows[rows < c1], rows[(rows >= c1 + GAP) & (rows < c2)], rows[rows >= c2 + GAP]

mu, sd = S[tr].mean(0), S[tr].std(0) + 1e-3
vs = float(V[tr].std())  # one scale for both axes
Z, Y = (S - mu) / sd, V / vs


def r2(pred, ix):
    e = ((Y[ix] - pred[ix]) ** 2).sum(0)
    return float(np.mean(1 - e / ((Y[ix] - Y[ix].mean(0)) ** 2).sum(0)))


# 1. Ridge on the last 400 ms
def lagged(ix):
    return np.concatenate([Z[ix - k] for k in range(HIST)], 1)


Xt = lagged(tr)
ym = Y[tr].mean(0)
xm = Xt.mean(0)
G, B = (Xt - xm).T @ (Xt - xm), (Xt - xm).T @ (Y[tr] - ym)
Xv, best = lagged(va), None
for lam in 10.0 ** np.arange(1, 7):
    W = np.linalg.solve(G + lam * np.eye(len(G)), B)
    p = np.zeros_like(Y)
    p[va] = (Xv - xm) @ W + ym
    s = r2(p, va)
    if best is None or s > best[0]:
        best = (s, lam, W)
_, lam, W = best
b_ridge = ym - xm @ W
pr = np.zeros_like(Y)
pr[rows] = lagged(rows) @ W + b_ridge


# 2. Kalman filter with a velocity + acceleration state and a steady-state gain.
# Velocity alone models a reach as simple decay and scores far worse.
ACC = np.zeros_like(Y)
for a, b in segs:
    ACC[a + 1 : b] = np.diff(Y[a:b], axis=0)
X = np.c_[Y, ACC / ACC[tr].std()]


def kalman(lag, tau, trust):
    """lag: bins spikes lead movement. tau: causal smoothing (bins). trust: noise scale."""
    keep = float(np.exp(-1 / tau)) if tau else 0.0
    G = np.zeros_like(Z)
    for a, b in segs:
        g = np.zeros(N)
        for t in range(a, b):
            g = keep * g + (1 - keep) * Z[t]
            G[t] = g
    k = tr[tr - lag >= 0]
    k = k[valid[k - lag]]
    x, y = X[k], G[k - lag]
    j = tr[np.isin(tr + 1, tr)]
    D = X.shape[1]
    A = np.linalg.lstsq(X[j], X[j + 1], rcond=None)[0].T
    w = np.cov((X[j + 1] - X[j] @ A.T).T) + 1e-9 * np.eye(D)
    C = np.linalg.lstsq(np.c_[x, np.ones(len(x))], y, rcond=None)[0].T
    C, d = C[:, :D], C[:, D]
    Q = np.cov((y - x @ C.T - d).T)
    Qi = np.linalg.inv(trust * (Q + 1e-2 * np.trace(Q) / N * np.eye(N)))
    Pm = np.eye(D)
    for _ in range(3000):
        Pm = np.linalg.inv(np.linalg.inv(A @ Pm @ A.T + w) + C.T @ Qi @ C)
    K = Pm @ C.T @ Qi
    M = (np.eye(D) - K @ C) @ A
    p = np.zeros_like(Y)
    for a, b in segs:
        u, s = (G - d) @ K.T, np.zeros(D)
        for t in range(a + lag, b):
            s = M @ s + u[t - lag]
            p[t] = s[:2]
    return p, M, K, -K @ d, lag, keep


fits = [kalman(l, tau, q) for l in (0, 2, 4) for tau in (0, 3, 5) for q in (1, 3)]
pk, KM, KK, kb, klag, keep = max(fits, key=lambda f: r2(f[0], va))


# 3. Small GRU
class Net(torch.nn.Module):
    def __init__(self, h=64):
        super().__init__()
        self.drop = torch.nn.Dropout(.3)
        self.gru = torch.nn.GRU(N, h, batch_first=True)
        self.out = torch.nn.Linear(h, 2)

    def forward(self, x):
        return self.out(self.drop(self.gru(self.drop(x))[0]))


Zt, Yt = torch.tensor(Z, dtype=torch.float32), torch.tensor(Y, dtype=torch.float32)
net = Net()
opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-2)
L, BURN = 100, HIST
starts = np.array([a for a in tr if a + L < c1 and valid[a : a + L].all()])


def run():
    net.eval()
    p = np.zeros_like(Y)
    with torch.no_grad():
        for a, b in segs:
            p[a:b] = net(Zt[None, a:b])[0].numpy()
    return p


best, state, bad = -9, None, 0
for ep in range(args.epochs):
    net.train()
    for ix in np.random.permutation(starts)[: 64 * 60].reshape(-1, 64) if len(starts) >= 3840 else [np.random.choice(starts, 64) for _ in range(60)]:
        w = torch.tensor(ix)[:, None] + torch.arange(L)
        loss = ((net(Zt[w]) - Yt[w])[:, BURN:] ** 2).mean()
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 1.)
        opt.step()
    s = r2(run(), va)
    if s > best:
        best, state, bad = s, {k: v.clone() for k, v in net.state_dict().items()}, 0
    else:
        bad += 1
        if bad >= 6:
            break
net.load_state_dict(state)
pg = run()

preds = {"ridge": pr, "kalman": pk, "gru": pg}
score = {k: round(r2(p, te), 4) for k, p in preds.items()}
print("Held-out velocity R2:", score)

# Tuning curves for the simulator: velocity in, spikes out.
lag = 5
ix = tr[tr + lag < T]
ix = ix[valid[ix + lag]]
F = np.c_[Y[ix + lag], np.linalg.norm(Y[ix + lag], axis=1)]
enc = []
for i in range(N):
    m = PoissonRegressor(alpha=1e-3, max_iter=300).fit(F, S[ix, i])
    enc.append([m.intercept_, *m.coef_])

rd = lambda a, n=5: np.round(np.asarray(a, float), n).tolist()
sdict = {k: v.numpy() for k, v in state.items()}
span = np.percentile(P[tr], [1, 99], axis=0)
model = dict(
    synthetic=args.synthetic, bin=BIN, units=N, r2=score, velScale=vs,
    seconds=round(float(valid.sum() * BIN)), mu=rd(mu), sd=rd(sd),
    center=rd(span.mean(0)), size=float((span[1] - span[0]).max()),
    speed95=float(np.percentile(np.linalg.norm(Y[tr], axis=1), 95)), enc=rd(enc),
    ridge=dict(hist=HIST, W=rd(W.reshape(HIST, N, 2), 6), b=rd(b_ridge)),
    kalman=dict(M=rd(KM, 7), K=rd(KK, 7), b=rd(kb, 7), lag=klag, keep=keep),
    gru=dict(wi=rd(sdict["gru.weight_ih_l0"]), wh=rd(sdict["gru.weight_hh_l0"]),
             bi=rd(sdict["gru.bias_ih_l0"]), bh=rd(sdict["gru.bias_hh_l0"]),
             wo=rd(sdict["out.weight"]), bo=rd(sdict["out.bias"])),
)
(out / "model.json").write_text(json.dumps(model, separators=(",", ":")))

# Replay clip: the longest unbroken held-out stretch, up to 60 s.
a, b = max(segments(np.isin(np.arange(T), te)), key=lambda s: s[1] - s[0])
b = min(b, a + int(60 / BIN))
print(f"Replay clip: {(b - a) * BIN:.1f} s")
clip = dict(spikes=["".join(str(int(min(x, 9))) for x in r) for r in S[a:b]],
            pos=rd(P[a:b], 3), vel=rd(Y[a:b], 4))
(out / "replay.json").write_text(json.dumps(clip, separators=(",", ":")))

# Reference outputs so the TypeScript port can be checked against Python.
ref = {}
q = min(300, b - a)
st, g, queue = np.zeros(len(KM)), np.zeros(N), [np.zeros(N)] * klag
kf = []
for t in range(q):
    g = keep * g + (1 - keep) * Z[a + t]
    queue.append(g)
    st = KM @ st + KK @ queue.pop(0) + kb
    kf.append(st[:2])
ref["kalman"] = rd(kf)
ref["ridge"] = rd(pr[a : a + q])
with torch.no_grad():
    ref["gru"] = rd(net(Zt[None, a : a + q])[0].numpy())
(root / "web" / "test" / "reference.json").write_text(json.dumps(ref))

fig, ax = plt.subplots(2, 1, figsize=(10, 5), sharex=True)
w = slice(a, min(b, a + 500))
tt = np.arange(w.stop - w.start) * BIN
for k in range(2):
    ax[k].plot(tt, Y[w, k], "k", lw=1.6, label="actual")
    ax[k].plot(tt, pg[w, k], "#d9480f", lw=1.2, label="GRU")
    ax[k].plot(tt, pr[w, k], "#1c7ed6", lw=.8, alpha=.8, label="ridge")
    ax[k].set_ylabel("xy"[k] + " velocity (scaled)")
ax[0].legend(ncol=3, frameon=False)
ax[0].set_title("Held-out decoding" + (" (SYNTHETIC DATA)" if args.synthetic else ""))
ax[1].set_xlabel("seconds")
fig.savefig(root / "decoding.png", dpi=130, bbox_inches="tight")
