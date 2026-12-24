# PyData Studio – Python Variable Explorer & Data Viewer

[![Marketplace version](https://img.shields.io/visual-studio-marketplace/v/sarah-salary.pydata-studio)](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio) [![Installs](https://img.shields.io/visual-studio-marketplace/i/sarah-salary.pydata-studio)](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio) [![Rating](https://img.shields.io/visual-studio-marketplace/r/sarah-salary.pydata-studio)](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio)

**Your Python variables. Your workspace. Your colors.**

Explore, edit and visualize live Python variables, NumPy arrays and pandas DataFrames directly in VS Code. Inspired by MATLAB and Spyder, PyData Studio combines a persistent scientific workspace, interactive matrix editor, signal analysis and customizable plots. Core features work offline; no account is required.

[Install from Marketplace](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio) · [User guide](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/USER-GUIDE.md) · [Feature reference](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/FEATURE-REFERENCE.md) · [Report an issue](https://github.com/sarahsalary/pydata-studio/issues)

![Quick start: sample and workspace](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/quick-start.gif)

## Key features

| Tool | Capabilities |
| --- | --- |
| Variable Explorer | Persistent Python sessions, search, sorting, favorites and bounded previews |
| Matrix & DataFrame Editor | Edit supported cells, paste TSV, undo, checkpoints and visual comparisons |
| Plot Studio | Interactive line, scatter, histogram, heatmap and 3D surface plots; PNG/SVG export |
| Scientific analysis | FFT, moving average, optional SciPy detrend, statistics, Pearson correlation and matrix operations |
| Appearance | Custom themes, cell/row/column fills, heat coloring, data bars, number formats and chart styling |
| Data exchange | NPZ workspace save/load; CSV, Excel and supported MATLAB MAT import/export; additional export formats |
| Diagnostics | Isolated validation, environment health and performance benchmark |

## Get started

Requires desktop VS Code 1.85+ and Python 3.9+. Open a trusted folder and select a Python interpreter. Install the core scientific dependencies in that environment:

```sh
python -m pip install numpy pandas
```

1. Open PyData Studio from the Activity Bar.
2. Select **Open sample** or run **PyData Studio: Open Interactive Sample** from the Command Palette.
3. Run the sample with **Ctrl+K, Ctrl+Alt+R** (press the two chords in sequence).
4. Double-click a variable to inspect or edit it; right-click for plotting and analysis.

Run selections with **Ctrl+K, Ctrl+Alt+L**, or cells with **Ctrl+K, Ctrl+Alt+C**. Nothing in the sample runs until you explicitly execute it.

## Matrix editor and personalized appearance

![Matrix styling tutorial](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/matrix-styling.gif)

Choose a theme or customize individual cells, rows and columns. Display fixed decimals, scientific notation or significant digits without rounding the underlying Python values. Heat coloring is normalized over the visible page or column; manual fills follow positions, not labels. Grids fetch at most 100 × 16 cells per request.

## Interactive Plot Studio

![Plot Studio customization](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/plot-studio.gif)

Customize series colors, markers, line styles, axes, backgrounds and color scales. Export PNG/SVG or copy equivalent Matplotlib code. Matplotlib output is not pixel-identical to every Plotly style; WebGL SVG exports may contain raster content. Large plots are sampled and complex values are displayed by magnitude.

## Scientific Python and signal processing

- Compute FFT spectra in Hz using a specified sampling rate: one-sided for real signals, shifted two-sided for complex signals.
- Apply moving averages and optional SciPy detrending without changing the source variable.
- Inspect finite statistics, missing values, histograms and Pearson correlations; compare arrays positionally with a tolerance.
- Use matrix multiplication, inverse, eigenvalues, Frobenius norm, determinant, slicing and reshaping.

Profiling and visualization use bounded samples; see the [feature reference](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/FEATURE-REFERENCE.md) for numerical limits and semantics.

## Sessions, interoperability and privacy

Up to eight named independent Python processes support file, selection and cell execution. Interrupting or timing out a request terminates the worker and discards unsaved live variables. Optional recovery snapshots are local, unencrypted and disabled by default. NPZ loading disables pickle; use trusted files and code only. MATLAB v7.3 is not supported.

Optional Jupyter and paused debugger inspection is read-only, with full desktop integration validation still pending. Optional AI code generation is disabled by default; remote requests require confirmation and send selected variable metadata, not values or source code. No telemetry is collected. See the [security policy](https://github.com/sarahsalary/pydata-studio/blob/HEAD/SECURITY.md) for dependency advisories.

PyData Studio is independent of Python Variable Explore, based on the earlier codebase with separate commands, settings and sessions. No automatic migration occurs. If both extensions are installed, enable auto-run on save in only one unless duplicate execution is intentional.

## Validation and support

Run **PyData Studio: Run Complete Validation** for 16 isolated checks, then **Export Validation Report** to save JSON. The Windows Python 3.11.0 validation report for the 1.0.4 release recorded 16 successful checks; this does not establish full desktop or cross-platform coverage. Environment Health and Performance Benchmark are also available. Optional dependency failures may be warnings.

Tutorial images are actual extension Webview captures in Chromium with a simulated VS Code bridge and real Python worker data, not full desktop screenshots.

[Detailed feature reference](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/FEATURE-REFERENCE.md) · [Developer guide](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/DEVELOPER-GUIDE.md) · [Audit report](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/AUDIT.md) · [Release checks](https://github.com/sarahsalary/pydata-studio/blob/HEAD/RELEASE-CHECKS.md)

If PyData Studio is useful, consider leaving an honest [Marketplace review](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio). The optional local reminder can be disabled with `pydatastudio.reviewReminder.enabled`.

## About the author | دربارهٔ سازنده

Developed by **Sarah Salary**, a Persian-speaking developer, for the global scientific Python community. Feedback from users of every language is welcome.

این افزونه به‌دست Sarah Salary، توسعه‌دهنده‌ای فارسی‌زبان، برای جامعهٔ جهانی پایتون علمی ساخته شده است. هدف آن فراهم‌کردن محیطی کاربردی، زیبا و قابل شخصی‌سازی برای پژوهشگران، مهندسان و برنامه‌نویسان است. از بازخورد کاربران فارسی‌زبان و دیگر کاربران استقبال می‌کنم.

Copyright © 2026 Sarah Salary.
