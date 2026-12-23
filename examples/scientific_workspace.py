"""Run each # %% cell in PyData Studio to explore the scientific tools."""
# %% Matrices and linear algebra
import numpy as np
import pandas as pd

A = np.arange(1, 21, dtype=float).reshape(4, 5)
B = A.T.copy()
M = np.array([[4., 1., 2.], [1., 5., 3.], [2., 3., 6.]])

# %% Signals and DataFrame
rng = np.random.default_rng(42)
t = np.linspace(0, 4 * np.pi, 500)
signal = np.sin(t)
noise = rng.normal(0, 0.1, t.size)
df = pd.DataFrame({'time': t, 'value': signal, 'measurement': signal + noise})
df.loc[0, 'measurement'] = np.nan

# %% Surfaces and array layers
x = np.linspace(-5, 5, 100)
y = np.linspace(-5, 5, 100)
X, Y = np.meshgrid(x, y)
Z = np.sin(np.sqrt(X**2 + Y**2))
cube = np.stack([Z, Z * 2, Z * 3])

# %% Native Python containers
numbers = [10, 20, 30, 40]
coordinates = (12.5, 45.7, 3.2)
parameters = {'frequency': 10, 'amplitude': 2.5, 'enabled': True}
