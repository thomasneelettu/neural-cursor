# Neural Cursor

Decodes cursor movement from motor cortex spikes, live in the browser.

- **Replay:** decoders run on held-out spikes beside the true path.
- **Steer:** your pointer drives simulated neurons, and the decoder sees only their spikes.

## Run it

    bash setup.sh

This downloads the recording (about 51 MB), trains, runs the tests and opens the demo.
You need Node.js 22+ and Python 3.10+.

## Results

Velocity R² on the held-out last 20% of the recording:

| Decoder | R² |
| --- | --- |
| Ridge | 0.593 |
| Kalman | 0.506 |
| GRU | 0.724 |

![Held-out decoding](decoding.png)

## How it works

1. `pipeline/load.py` counts spikes in 20 ms bins and computes velocity.
2. `pipeline/train.py` fits ridge regression (400 ms of history), a Kalman filter
   (velocity and acceleration) and a 64-unit GRU.
3. The weights go to JSON, and `web/lib/decoders.ts` runs them in plain TypeScript.
4. `npm test` checks that TypeScript and Python give the same output.

The split is chronological: first 70% train, next 10% for tuning, last 20% test,
with gaps so history windows never cross a split. Decoders only use past spikes.

## Limits

- One session from one animal, decoded offline.
- The movement target is lightly smoothed (Gaussian, 30 ms). Only the Kalman filter smooths its input,
  and only over past bins.
- Replay re-anchors to the true position every 3 s, since integrated velocity drifts.
- The steering game uses simulated neurons. Its scores are not comparable with implant results.

## Data

MC_RTT, [DANDI 000129](https://dandiarchive.org/dandiset/000129), CC BY 4.0. Recorded by
O'Doherty et al., packaged by the [Neural Latents Benchmark](https://neurallatents.github.io).
