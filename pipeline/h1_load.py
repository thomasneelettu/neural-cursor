"""Turn the FALCON H1 files (one person, 13 recording days) into one compact .npz.

python h1_load.py data/000954 data/h1.npz
"""
import sys
from datetime import datetime
from pathlib import Path

import h5py
import numpy as np

BIN = 0.02
out = {}
names = []
for fn in sorted(Path(sys.argv[1]).glob("*/*.nwb")):
    split = fn.parent.name.replace("sub-HumanPitt-", "")
    when = datetime.strptime(fn.stem.split("_ses-")[1], "%Y%m%dT%H%M%S")
    with h5py.File(fn) as f:
        a = f["acquisition"]
        pos = a["OpenLoopKinematics/data"][:]
        vel = a["OpenLoopKinematicsVelocity/data"][:]
        mask = a["eval_mask/data"][:].astype(bool)
        trial = a["TrialNum/data"][:]
        ends = f["units/spike_times_index"][:].astype(int)
        trains = np.split(f["units/spike_times"][:], ends[:-1])
    # Each sample is stamped at the end of its bin, matching the benchmark's loader.
    edges = np.arange(-1, len(pos)) * BIN
    S = np.stack([np.histogram(s, edges)[0] for s in trains], 1).astype(np.uint8)
    key = f"{split}|{when:%Y%m%d}|{when:%H%M%S}"
    names.append(key)
    for k, v in (("S", S), ("pos", pos.astype(np.float32)), ("vel", vel), ("mask", mask), ("trial", trial.astype(np.float32))):
        out[f"{key}|{k}"] = v
    print(key, f"{len(pos) * BIN:.0f}s", f"moving {mask.mean():.0%}", f"trials {len(np.unique(trial))}", "nan", int(np.isnan(vel).any(1).sum()))
np.savez_compressed(sys.argv[2], names=np.array(names), **out)
