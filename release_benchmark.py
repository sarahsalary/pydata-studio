"""Measure reproducible local operations without modifying the active workspace."""
import platform
import statistics
import sys
import time
import tracemalloc


def benchmark():
    import numpy as np
    import kernel
    from workspace_features import Features
    a = np.ones((2048, 2048), dtype=np.complex64).T
    features = Features({'A': a}, kernel.kind, kernel.stats, lambda: [])
    try:
        import psutil
        rss = lambda: psutil.Process().memory_info().rss
    except ImportError:
        rss = lambda: None
    def measure(fn):
        fn()
        times, peaks = [], []
        before = rss()
        for _ in range(5):
            tracemalloc.start()
            try:
                start = time.perf_counter()
                fn()
                times.append((time.perf_counter()-start)*1000)
                peaks.append(tracemalloc.get_traced_memory()[1])
            finally:
                tracemalloc.stop()
        return dict(median_ms=statistics.median(times), peak_traced_bytes=max(peaks), rss_before_bytes=before, rss_after_bytes=rss())
    return dict(schema=1, mode='benchmark', platform=platform.system(), python=sys.version.split()[0], numpy=np.__version__, fixture='2048x2048 transposed complex64 ones', iterations=5, results={'histogram':measure(lambda: features.plot({'name':'A','mode':'hist'})), 'summary':measure(lambda:kernel.stats(a))})
