# Audit of an agent loop

**6 of 8 kept steps hold up.**

- Question: Does each kept change beat the one before it?
- Log format: autoresearch
- Metric: `val_loss`, lower is better
- Command: `python3 train.py`
- Fresh runs: 72 of 72, 8 of each commit, interleaved, with ANVIL_SEED set to the number of the repeat

Only fresh runs decide. The logged score of a kept change was chosen because it was high, so it is shown only beside the fresh one.

## Commits

| Commit | Logged | Fresh mean | Fresh runs | Description |
| --- | --- | --- | --- | --- |
| `ce1cce8` | 1.982 | 1.982 | 1.989, 1.973, 1.977, 1.984, 1.977, 2, 1.987, 1.971 | baseline |
| `6b1076b` | 1.974 | 1.976 | 1.975, 1.957, 1.977, 1.981, 1.989, 1.977, 1.984, 1.969 | hidden 128 to 160 |
| `19da70e` | 1.959 | 1.957 | 1.959, 1.937, 1.961, 1.959, 1.963, 1.959, 1.971, 1.943 | lr 0.004 to 0.005 |
| `b13ef03` | 1.93 | 1.931 | 1.924, 1.925, 1.938, 1.938, 1.927, 1.938, 1.929, 1.932 | embed 16 to 20 |
| `7367742` | 1.899 | 1.907 | 1.903, 1.9, 1.914, 1.915, 1.909, 1.905, 1.906, 1.906 | batch 128 to 160 |
| `ca6eca5` | 1.888 | 1.882 | 1.873, 1.877, 1.903, 1.88, 1.875, 1.881, 1.885, 1.881 | embed 20 to 24 |
| `afd6b10` | 1.879 | 1.876 | 1.867, 1.873, 1.89, 1.874, 1.876, 1.877, 1.878, 1.871 | lr 0.005 to 0.006 |
| `d1b5c33` | 1.857 | 1.865 | 1.868, 1.862, 1.866, 1.864, 1.864, 1.858, 1.869, 1.867 | embed 24 to 28 |
| `1a26731` | 1.843 | 1.853 | 1.853, 1.852, 1.848, 1.858, 1.849, 1.859, 1.862, 1.847 | batch 160 to 176 |

## Verdicts

| Change | Against | Logged gain | Fresh gain | Verdict |
| --- | --- | --- | --- | --- |
| `6b1076b` | `ce1cce8` | +0.007913 | +0.006301 (likely -0.007562 to +0.02016) | not proven: the difference is too small to show with 10 runs |
| `19da70e` | `6b1076b` | +0.01537 | +0.01948 (likely +0.004727 to +0.03424) | holds up |
| `b13ef03` | `19da70e` | +0.029 | +0.02524 (likely +0.01211 to +0.03837) | holds up |
| `7367742` | `b13ef03` | +0.03088 | +0.02403 (likely +0.01588 to +0.03219) | holds up |
| `ca6eca5` | `7367742` | +0.0112 | +0.02523 (likely +0.01405 to +0.03642) | holds up |
| `afd6b10` | `ca6eca5` | +0.008981 | +0.006517 (likely -0.00532 to +0.01835) | not proven: the difference is too small to show with 10 runs |
| `d1b5c33` | `afd6b10` | +0.02194 | +0.01076 (likely +0.002502 to +0.01902) | holds up |
| `1a26731` | `d1b5c33` | +0.0135 | +0.01134 (likely +0.004565 to +0.01811) | holds up |

A gain is positive when it is better. The verdict uses Welch's t-test at 5%, divided by the 8 changes judged.

## Notes

- The log does not say whether lower is better. Anvil assumed it is. Pass --higher-is-better if not.
