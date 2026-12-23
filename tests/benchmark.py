"""Optional repeatable allocation/time benchmark; pass a source directory to compare releases.

Example: python tests/benchmark.py ../python-variable-explorer-2.3.1
Results are local measurements, not guaranteed performance or process RSS.
"""
import json
from pathlib import Path
import statistics
import sys
import time
import tracemalloc

root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
import numpy as np
import kernel
from workspace_features import Features

# Allocate input before tracing: measure only additional allocations for the operation.
a = np.ones((2048, 2048), dtype=np.complex64).T
features = Features({'A': a}, kernel.kind, kernel.stats, lambda: [])


def measure(function):
    function()  # Warm imports and code paths before the five measured iterations.
    times, peaks = [], []
    for _ in range(5):
        tracemalloc.start()
        start = time.perf_counter()
        result = function()
        times.append(time.perf_counter() - start)
        peaks.append(tracemalloc.get_traced_memory()[1])
        tracemalloc.stop()
        del result
    return {'median_ms': round(statistics.median(times) * 1000, 2),
            'peak_traced_MiB': round(max(peaks) / 1024**2, 3)}


print(json.dumps({'histogram': measure(lambda: features.plot({'name': 'A', 'mode': 'hist'})),
                  'stats': measure(lambda: kernel.stats(a))}, indent=2))
