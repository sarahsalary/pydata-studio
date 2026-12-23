# Local performance measurements — 2.3.2

## Method

Run `python tests/benchmark.py` from the source directory. To compare a prior extracted source tree, pass its path: `python tests/benchmark.py ../previous-source`.

The fixture is a transposed 2048 × 2048 complex64 NumPy array (32 MiB). Each operation is warmed once and measured five times in an isolated Python process. The table records median elapsed time and maximum additional allocation traced by `tracemalloc`, excluding the already allocated input. These are operation-level measurements, not whole-process RSS, end-to-end UI timings or universal guarantees.

Linux, Python 3.13.5, NumPy 2.3.5. The 2.3.1 archive was extracted separately for the baseline.

| Operation | 2.3.1 median | 2.3.2 median | 2.3.1 peak traced allocation | 2.3.2 peak traced allocation |
| --- | ---: | ---: | ---: | ---: |
| Histogram payload (bounded sample) | 35.14 ms | 0.70 ms | 32.001 MiB | 0.403 MiB |
| Full numeric summary | 52.67 ms | 15.42 ms | 36.001 MiB | 1.910 MiB |

The histogram now takes the bounded C-order sample before magnitude conversion. Full summary uses storage-order chunks and scaled running moments, rather than a full-size finite mask and squared-deviation array. Differences in data layout, dtype, machine load, library versions, optional libraries and memory allocation tracking may affect the measurements. The benchmark does not replace large real-world dataset testing.
