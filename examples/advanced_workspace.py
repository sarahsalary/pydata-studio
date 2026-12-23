# %% Setup: arrays, table and nested objects
import numpy as np
import pandas as pd

rng = np.random.default_rng(42)
A = rng.normal(size=(12, 12))
B = A.copy()
B[2:5, 3:6] += 2
measurements = pd.DataFrame({
    'temperature': rng.normal(22, 1, 200),
    'pressure': rng.normal(101, 2, 200),
    'group': ['A', 'B'] * 100,
})
measurements.loc[5, 'temperature'] = np.nan
measurements.loc[8, 'pressure'] = 150
nested = {'experiment': {'id': 42, 'sensor': ['A', 'B']}, 'enabled': True}

# %% FFT and signal processing
fs = 1000
t = np.arange(2000) / fs
signal = np.sin(2 * np.pi * 50 * t) + 0.3 * np.sin(2 * np.pi * 120 * t)
noisy_signal = signal + rng.normal(0, 0.15, len(t))
# Quick actions > fft > 1000 Hz creates a DataFrame with frequency and amplitude.

# %% Surface and large lazy grid
x = np.linspace(-5, 5, 100)
X, Y = np.meshgrid(x, x)
Z = np.sin(np.sqrt(X**2 + Y**2))
large = np.arange(1_000_000, dtype=np.int64).reshape(-1, 1)

# %% Snapshot demo
# First run the setup cell and save a checkpoint of A. Then run this cell.
A[0, 0] += 10
