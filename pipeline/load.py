"""Read an NLB-style NWB file (plain HDF5) into aligned 20 ms bins."""
import h5py
import numpy as np
from scipy.ndimage import gaussian_filter1d

BIN = 0.02  # seconds


def _find(f, name):
    hits = []
    f.visititems(lambda p, o: hits.append(p) if isinstance(o, h5py.Group)
                 and p.split("/")[-1] == name and "data" in o else None)
    return f[hits[0]] if hits else None


def _series(g):
    data = np.asarray(g["data"], dtype=float)
    if data.shape[0] < data.shape[-1]:
        data = data.T
    if "timestamps" in g:
        t = np.asarray(g["timestamps"], dtype=float)
    else:
        st = g["starting_time"]
        t = float(st[()]) + np.arange(len(data)) / float(st.attrs["rate"])
    return t, data


def segments(valid):
    """Start/stop pairs of each run of True."""
    d = np.diff(np.r_[0, valid.astype(int), 0])
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def load(path):
    with h5py.File(path, "r") as f:
        finger, cursor = _find(f, "finger_pos"), _find(f, "cursor_pos")
        if finger is None and cursor is None:
            raise SystemExit("No finger_pos or cursor_pos here. Use the *train* file, not the test file.")
        t, pos = _series(finger if finger is not None else cursor)
        if pos.shape[1] > 2:
            if cursor is None:
                raise SystemExit("finger_pos has more than 2 columns and there is no cursor to match it to.")
            # Unknown axis order: use the cursor, which the finger drives in this task.
            t, pos = _series(cursor)
            pos = pos[:, :2]
        u = f["units"]
        times = np.asarray(u["spike_times"], dtype=float)
        ends = np.asarray(u["spike_times_index"], dtype=int)
        trains = np.split(times, ends[:-1])
        obs = None
        if "obs_intervals" in u and "obs_intervals_index" in u:
            obs = np.asarray(u["obs_intervals"])[: int(u["obs_intervals_index"][0])]

    t0, n = t[0], int((t[-1] - t[0]) / BIN)
    edges = t0 + np.arange(n + 1) * BIN
    spikes = np.stack([np.histogram(s, edges)[0] for s in trains], 1).astype(np.float32)

    # Mean position per bin, NaN where nothing was recorded.
    ok = np.isfinite(pos).all(1)
    idx = ((t - t0) / BIN).astype(int)
    keep = ok & (idx < n)
    cnt = np.bincount(idx[keep], minlength=n)
    with np.errstate(invalid="ignore", divide="ignore"):
        p = np.stack([np.bincount(idx[keep], pos[keep, k], n) / cnt for k in range(2)], 1)
    valid = cnt > 0
    if obs is not None:
        c = (edges[:-1] + edges[1:]) / 2
        valid &= np.any([(c >= a) & (c <= b) for a, b in obs], axis=0)

    vel = np.zeros_like(p)
    for a, b in segments(valid):
        if b - a < 10:
            valid[a:b] = False
            continue
        p[a:b] = gaussian_filter1d(p[a:b], 1.5, axis=0)
        vel[a:b] = np.gradient(p[a:b], BIN, axis=0)
    p[~valid] = 0
    good = spikes[valid].mean(0) / BIN > 0.5  # drop near-silent units
    return spikes[:, good], p, vel, valid
