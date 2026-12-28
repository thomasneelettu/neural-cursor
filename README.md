# Neural Cursor

Two browser demos of decoding movement from motor cortex spikes.

- **Arm** (`/`): a 3D arm driven by recorded human brain activity. Move through 40 days and
  watch the day 1 decoder go stale, then compare ways to fix it.
- **Cursor** (`/cursor`): three decoders running live in the browser on a monkey's recording,
  plus a game where you steer through simulated neurons.

## How decoders age

Seven arm and hand movements, one person, 13 recording days. R² on the last 7 days:

| Method | Labeled data needed that day | R² | 95% range over days |
| --- | --- | --- | --- |
| Leave the day 1 decoder alone | none | -0.71 | -1.06 to -0.35 |
| Re-center each sensor | none | 0.04 | -0.01 to 0.10 |
| Recalibrate the day 1 decoder | 48 s | 0.08 | 0.02 to 0.13 |
| Learn from every past day | none | 0.16 | 0.12 to 0.21 |
| Past days, plus recalibrate | 48 s | 0.17 | 0.12 to 0.22 |

On day 1 itself, held-out R² is 0.45.

- Settings were chosen on the first 6 days. After a first look at the last 7, I added a cap on
  extreme sensor readings (one electrode jumped from 14 to 105 Hz) and let the decoder train on
  every earlier day. The table is the second look.
- The benchmark's "minival" files repeat the start of the calibration files, so they're excluded.
- These are my own splits of the public files, not FALCON leaderboard scores.
- The arm restarts from the true pose every 3 s, and its axes are drawn for readability.

To rebuild it after `setup.sh` has run once:

    .venv/bin/dandi download -o data DANDI:000954
    .venv/bin/python pipeline/h1_load.py data/000954 data/h1.npz
    .venv/bin/python pipeline/aging.py data/h1.npz

## Run it

    bash setup.sh

This downloads the recording (about 51 MB), trains, runs the tests and opens the demo.
You need Node.js 22+ and Python 3.10+.

## Cursor results

Velocity R² on the held-out last 20% of the recording:

| Decoder | R² |
| --- | --- |
| Ridge | 0.593 |
| Kalman | 0.506 |
| GRU | 0.724 |

![Held-out decoding](decoding.png)

## How the cursor demo works

1. `pipeline/load.py` counts spikes in 20 ms bins and computes velocity.
2. `pipeline/train.py` fits ridge regression (400 ms of history), a Kalman filter
   (velocity and acceleration) and a 64-unit GRU.
3. The weights go to JSON, and `web/lib/decoders.ts` runs them in plain TypeScript.
4. `npm test` checks that TypeScript and Python give the same output.

The split is chronological: first 70% train, next 10% for tuning, last 20% test,
with gaps so history windows never cross a split. Decoders only use past spikes.

## Cursor limits

- One session from one animal, decoded offline.
- The movement target is lightly smoothed (Gaussian, 30 ms). Only the Kalman filter smooths its input,
  and only over past bins.
- Replay re-anchors to the true position every 3 s, since integrated velocity drifts.
- The steering game uses simulated neurons. Its scores are not comparable with implant results.

## Data

MC_RTT, [DANDI 000129](https://dandiarchive.org/dandiset/000129), CC BY 4.0. Recorded by
O'Doherty et al., packaged by the [Neural Latents Benchmark](https://neurallatents.github.io).

FALCON H1, [DANDI 000954](https://dandiarchive.org/dandiset/000954), CC BY 4.0. Recorded by the
Rehab Neural Engineering Labs, University of Pittsburgh. See the
[FALCON benchmark](https://snel-repo.github.io/falcon/).
