# PyData Studio — User Guide

**Version 1.0.1** · VS Code 1.85+ · Python 3.9+

PyData Studio is a persistent scientific Python workspace inside Visual Studio Code. You can inspect, edit, plot, compare and transform live data without changing your Python source files. Core features run locally and work offline.

## Contents

1. [Install and configure](#1-install-and-configure)
2. [Your first session](#2-your-first-session)
3. [Run files, selections and cells](#3-run-files-selections-and-cells)
4. [Explore and edit data](#4-explore-and-edit-data)
5. [Personalize the appearance](#5-personalize-the-appearance)
6. [Create and export plots](#6-create-and-export-plots)
7. [Analyze and transform variables](#7-analyze-and-transform-variables)
8. [Import, export and recover data](#8-import-export-and-recover-data)
9. [Manage sessions and external integrations](#9-manage-sessions-and-external-integrations)
10. [Settings, privacy and limitations](#10-settings-privacy-and-limitations)
11. [Troubleshooting](#11-troubleshooting)

## 1. Install and configure

Install the extension from the Marketplace if the desired version is available, or install a downloaded VSIX manually. In desktop VS Code, open the Command Palette (`Ctrl+Shift+P` on Windows/Linux, `Cmd+Shift+P` on macOS), choose **Extensions: Install from VSIX...**, and select the downloaded package. Reload VS Code when requested.

Alternatively, run this command from the directory containing the file:

```sh
code --install-extension pydata-studio-1.0.1.vsix --force
```

If the file is in a different directory, use its full path in quotes. The extension identifier is `sarah-salary.pydata-studio`. Install it directly; the original Python Variable Explorer may remain installed. Settings and saved state are independent. If both products have auto-run enabled, each may run the file on save.

Open a trusted local folder. Install Python 3.9 or later and select the desired interpreter using **Python: Select Interpreter** if the Microsoft Python extension is available. You can also use **PyData Studio: Set Python Executable** to enter an absolute executable path. The choice applies when a new worker starts. Stop the previous session before changing its interpreter; doing so discards its live state.

Install core dependencies in the same environment:

```sh
python -m pip install numpy pandas
```

On systems where the command is `python3`, substitute that executable. Optional packages unlock specific features:

| Package | Feature |
| --- | --- |
| `scipy` | MATLAB v5–v7.2 files and signal detrending |
| `openpyxl` | Excel XLSX files |
| `tabulate`, `jinja2` | Markdown and LaTeX table exports |
| `matplotlib` | Running copied Matplotlib code |
| `psutil` | Process memory (RSS) in diagnostics |
| `torch`, `tensorflow`, `polars` | Optional extended data types, when imported in the worker |

Install only the optional dependencies you need. The bundled Plotly.js charts do not require a separate Python Plotly installation or internet connection.

## 2. Your first session

Select **PyData Studio** in the Activity Bar. Choose **Open sample** in the welcome area or execute **PyData Studio: Open Interactive Sample** from the Command Palette. The sample opens as an unsaved Python editor. Nothing runs until you explicitly execute code. Open this local guide from the welcome panel or run **PyData Studio: Open User Guide**.

![Quick start](media/quick-start.gif)

Run the sample with `Ctrl+K, Ctrl+Alt+R`. The workspace should list arrays, scalars and a DataFrame. Double-click `A` to inspect its matrix. Right-click a variable to see plotting, analysis, comparison and management actions.

You can also create your own file:

```python
# %% Initialize data
import numpy as np
import pandas as pd

A = np.arange(1, 21, dtype=float).reshape(4, 5)
B = A.T.copy()
t = np.linspace(0, 2 * np.pi, 200)
signal = np.sin(t)
df = pd.DataFrame({'time': t, 'value': signal})

# %% Compute a result
mean_value = signal.mean()
print(mean_value)
```

Run the first cell before the second. Variables persist between executions in the active session.

## 3. Run files, selections and cells

| Shortcut (default) | Action |
| --- | --- |
| `Ctrl+K, Ctrl+Alt+R` | Run the active Python file |
| `Ctrl+K, Ctrl+Alt+L` | Run the selected source or current line |
| `Ctrl+K, Ctrl+Alt+C` | Run the current `# %%` cell |
| `Ctrl+K, Ctrl+Alt+I` | Request interruption |
| `F2` / `Enter` in a grid cell | Start editing |
| `Enter` while editing | Commit the edit |
| `Esc` while editing | Cancel the edit |

Use the **Run Cell in PyData Studio** CodeLens above a cell marker. The CodeLens also supports untitled Python sample editors. All shortcuts can be customized in VS Code Keyboard Shortcuts. If another extension intercepts a shortcut, use the corresponding **PyData Studio** command from the Command Palette.

The **Python Command** action executes Python expressions or statements in the live worker. Output is displayed in **Output → PyData Studio**. Normal Python console capture retains the most recent 100,000 characters per request. Native output may appear separately in the output channel. Interactive stdin is not supported. The first run establishes the worker's working directory; running another script does not automatically change it.

## 4. Explore and edit data

The Workspace table supports full-list search, sorting, configurable columns, resizing, drag-to-reorder, session-specific favorites and best-effort change highlighting. Only up to 250 rows are rendered at once. Large-array fingerprints are sampled, so some changes may not be highlighted.

Double-click a variable to open the Matrix Editor. The grid displays a window of up to 100 rows and 16 columns. Row, column and layer indices are zero-based. For arrays with more than two dimensions, choose a flattened leading-dimension layer. Use the arrow buttons, jump slider or virtual scrollbar to navigate large data.

Editable values include supported NumPy numeric, Boolean and fixed-width Unicode arrays, pandas numeric and Boolean columns, Python basic scalars, list elements and dictionary values. Lists and dictionaries accept Python literals, not arbitrary expressions. Tuples, unsupported dtypes, PyTorch/TensorFlow and Polars previews are read-only. Very long preview strings are truncated and cannot be edited directly.

To paste from Excel, select the starting cell and paste a rectangular TSV selection. A paste may contain up to 10,000 cells and 4,194,304 text characters (UTF-16 code units in the Webview). Invalid conversions reject the whole rectangle; paste does not resize the array. **Copy page** copies the visible preview, and Ctrl+C on a focused cell copies its original preview text. Use a file export for complete data, since preview values may be truncated.

**Undo** reverses the most recent edit or paste, including edits to other variables in the active session. Up to 50 edit records are kept; code execution and namespace operations clear the edit history. **Checkpoint** keeps independent snapshots with a 10-entry limit, estimated 64 MiB per variable and 128 MiB total. Restore via **History**. Snapshots are lost when the worker is stopped.

If two NumPy arrays share storage (for example `B = A.T`), editing one can affect the other. Use `.copy()` or Duplicate for independent arrays. **Compare** opens two variables side by side; refresh reflects changes from PyData Studio operations.

## 5. Personalize the appearance

Expand **Appearance** in Workspace, Grid, Plot Studio or a scientific report. Choose Follow VS Code, Midnight, Paper, Ocean, Forest or Custom. Custom mode allows independent colors for background, text, headers, borders, accent and positive/negative values. You can change font size, density and alternating rows. Reset returns to the default palette.

![Matrix styling tutorial](media/matrix-styling.gif)

For a specific matrix, expand **Matrix styling & number format**:

1. Select a cell in the grid.
2. Select the target (column, row or cell) and choose a fill color.
3. Click **Apply fill**. Use **Clear fill** to remove that target's override.
4. Enable heat coloring or data bars for numeric data; set low and high gradient colors.
5. Choose original, fixed decimals, scientific notation or significant digits.

Manual cell colors override row colors, which override column colors. Heat ranges and bars are normalized over the visible page or column, not the entire dataset. Colors are stored by absolute positions and apply across layers. Sorting a DataFrame does not attach colors to its row labels. Formatting never modifies values in Python; very large integers may display approximately in some formats. Preferences persist locally, with up to 100 scoped profiles and 512 fills per target type per grid.

![Styled matrix](media/matrix-paper.png)

## 6. Create and export plots

Right-click a numeric variable and select **Plot**. Choose the desired plot type:

| Plot | Suitable input |
| --- | --- |
| Heatmap | 2D numeric matrix or selected multidimensional layer |
| Line / scatter | Numeric vector or DataFrame row/column |
| Histogram | Numeric array or selected row/column |
| Surface | Matrix, selected layer or outer product of two vectors |

When a DataFrame is open, select a cell and use **Plot column** or **Plot row**. Use the Plot Studio controls for axis labels, title, legend, linear/log axes and one additional overlaid line or scatter series. Expand **Advanced chart styling** to set series colors, thickness, dash pattern, marker shape and size, opacity, backgrounds, fonts, grid lines and axis colors. Enable the appropriate override toggle. Heatmap and surface palettes can be reversed.

![Plot Studio tutorial](media/plot-studio.gif)

Hover over points, zoom and pan; rotate a surface with your mouse. Export the current chart as PNG or SVG. WebGL charts can contain raster content even in SVG. **Copy Matplotlib Code** copies reproducible source for the data and major style options; it is not a pixel-identical rendering of every Plotly control.

Vectors are sampled to at most 10,000 points and heatmaps/surfaces to at most 200 × 200 points. Histogram counts describe the sampled finite data. Complex arrays use magnitudes, and nonfinite values are omitted or rendered as gaps. Extremely wide or narrow histogram ranges may require rescaling the input. Working WebGL is required for 3D surfaces.

![Styled plot](media/plot-midnight.png)

## 7. Analyze and transform variables

Right-click a variable to access Quick actions. New results use a separate variable name by default; replacing an existing variable requires confirmation.

- Array actions: slice, reshape, flatten, transpose, exact find/replace.
- Matrix algebra: matrix multiplication, inverse, eigenvalues, norm and determinant.
- pandas tools: filter by structured comparison, sort by column, drop/fill missing values and describe. Sorting uses the selected column position even with duplicate column names.
- Signal tools: FFT (enter the sampling frequency in Hz), moving average (enter the window length), SciPy detrend.
- Data inspector: finite statistics, missing values, quartiles, IQR outliers and histograms.
- Correlation: Pearson heatmap and a Quick action that saves the matrix.
- Visual diff: compare equally shaped numeric variables or a checkpoint, using an absolute tolerance. Comparison is positional, not label-aligned.
- Object explorer: bounded read-only nested previews of Python containers and instance attributes.

The data inspector samples at most 100,000 values/rows and considers at most 32 table columns; not all reported counts represent the full dataset. Complex numeric summaries use magnitude. See the [README](../README.md) for precise limits.

Quick command examples:

```text
:sum A
:plot signal
:hist df.value
:head df
```

Sum and head write to the output channel; plot and hist open Plot Studio. For arbitrary Python, use Python Command instead.

## 8. Import, export and recover data

Use **Import** to load CSV, Excel XLSX or supported MATLAB MAT files. CSV and XLSX can create a DataFrame or NumPy array; choose header handling and the worksheet when applicable. MAT v5–v7.2 imports add suffixes to avoid existing names. MAT v4 and HDF5-based v7.3 are not supported.

Use **Export** on a selected variable to save CSV, XLSX, JSON, LaTeX, Markdown or MAT. Table exports omit DataFrame indices and select one layer for higher-dimensional arrays. JSON preserves array nesting; nonfinite numbers become null and complex values use real/imaginary fields. MAT requires homogeneous non-object data.

**Save NPZ / Load NPZ** stores supported arrays and scalars without pickle. DataFrames, arbitrary objects and functions are not included. Loaded names are made unique instead of replacing existing values. Archives are checked against a 1 GiB uncompressed-size limit; ordinary import files also have a 1 GiB file-size limit. These limits are not a guarantee of total process memory consumption. Open only trusted files. Exports use a temporary file and replace the destination only after successful encoding. XLSX exports preserve formula-like strings as literal text. CSV values are preserved verbatim as data; spreadsheet applications may interpret formula-like CSV text. Import untrusted CSV as plain text rather than evaluating formulas.

For recovery across restarts, use **Save Local Recovery Snapshot**, **Restore Local Recovery Snapshot** or **Delete Local Recovery Snapshot** from the Command Palette. `pydatastudio.autoRecovery` is optional and disabled by default. Recovery files are unencrypted local NPZ files, not complete session images. Save sensitive data only if that local storage is appropriate.

## 9. Manage sessions and external integrations

Use **New Python Session**, **Switch Python Session** and **Close Python Session** to manage up to eight named independent workers. Each has a separate namespace and edit history. Changing sessions closes live grid and plot panels to avoid editing the wrong data. Diagnostics reports the interpreter, package availability, the latest 100 execution records and optional RSS memory.

Interrupt or Cancel terminates the active worker and discards unsaved variables, checkpoints and undo history. Run again to start a fresh process. The default request timeout is 60 seconds; increase `pydatastudio.requestTimeoutSeconds` for long jobs, or set it to 0 to disable the timeout.

Optional integrations are read-only:

- **Inspect Jupyter Notebook Variables**: requires a compatible Microsoft Jupyter extension and a running Python kernel. Select the notebook and authorize metadata inspection. The kernel may be remote; the inspection snippet executes in that kernel.
- **Inspect Paused Python Debugger**: requires a paused Python/debugpy session. Select a frame if requested. The report uses Debug Adapter Protocol scopes and variable previews, not arbitrary evaluation.

These reports do not provide full editable grids for external namespaces. Real desktop integration testing remains a release gate; support depends on compatible external extension APIs.

## 10. Settings, privacy and limitations

| Setting | Default | Description |
| --- | --- | --- |
| `pydatastudio.pythonPath` | `""` | Override the Python executable with an absolute path. |
| `pydatastudio.autoRunOnSave` | `false` | Execute saved Python files in trusted workspaces. |
| `pydatastudio.autoRecovery` | `false` | Save supported local recovery data after successful execution. |
| `pydatastudio.ai.enabled` | `false` | Permit optional remote code generation after confirmation. |
| `pydatastudio.ai.model` | `gpt-4.1-mini` | Model used for optional remote generation. |

Core features have no telemetry, required account or CDN requests. **Generate Plot/Analysis Code** works offline with templates. Optional remote AI requires enabling the setting, storing a key with **Set Optional AI API Key** (VS Code SecretStorage), and approving each request. The request sends variable name, type, shape and dtype, not source code or variable values. API usage may incur charges. Generated code is never executed automatically; review it before running.

The persistent worker executes trusted Python with your privileges and is not a sandbox. Imported data and user code can contain arbitrary Unicode even though the extension's authored interface is English. Do not execute code or load files from unknown sources. Optional tensor libraries can allocate device or host memory when converting data. Checkpoint and recovery limits are not hard process-memory guarantees.

## 11. Troubleshooting

| Symptom | What to check |
| --- | --- |
| VSIX install fails with `ENOENT` | Select the actual downloaded file using **Install from VSIX...** or use a quoted full path. |
| Workspace does not show variables | Open a trusted folder, run a Python file, and check **Output → PyData Studio** for errors. |
| `ModuleNotFoundError` | Install the missing package in the interpreter shown by Diagnostics, not an unrelated environment. |
| Interpreter change has no effect | Stop the active session after saving needed data, then start a new one. |
| Grid cell is read-only | Check the dtype, truncation status and whether the object is an unsupported or external type. |
| Paste is rejected | Check rectangular shape, target bounds and typed values. The data is not automatically expanded. |
| Plot fails | Select numeric data, a valid layer or a vector/column. For 3D, check WebGL availability. Rescale extreme values when asked. |
| Python will not interrupt | A native operation may be blocked. Use Stop and Clear Session only after considering data loss. |
| Jupyter/Debugger report unavailable | Install compatible external extensions and select a running kernel or paused frame. |
| UI colors are difficult to read | Choose Follow VS Code or Paper/Midnight, or use Reset Appearance and Reset matrix styling. |

Report reproducible issues with the extension version, operating system, VS Code version, Python interpreter/version, package versions, a minimal sample and relevant error text. Remove private data and API keys first.

The tutorial images in this guide are captures of the actual Webview implementation in Chromium with a mocked VS Code bridge and real Python fixture data, not full desktop VS Code screenshots. See [verification](verification.md) for the automated checks and remaining desktop release gates.

### A session closes after a protocol failure

A malformed or oversized response, broken process pipe or unexpected worker exit stops the affected session rather than risking a mismatched reply. If a dialog is left open while you switch sessions, its original action is rejected; reopen the action in the intended session. The JSON transport accepts frames of up to 64 MiB of UTF-8 data; the limit is not a process memory quota. Review the PyData Studio output, then start a new session and rerun your code or restore a saved NPZ. Unsaved live variables in the stopped worker are lost.

## Automated self-test

Click **Self-test** in the Workspace or run **PyData Studio: Run Automated Self-Test** from the Command Palette. The selected interpreter runs independent imports and live worker checks with bounded waits. Open **Output → PyData Studio** for PASS, FAIL, WARN and timings. Optional package failures are warnings; NumPy and pandas are required for the scientific test. The test does not alter your live session or install packages.

Use the scroll target selector and four arrow buttons in each primary panel to scroll the data, entire panel, appearance or matrix styling. Native scrollbars remain available.

## Complete validation and feedback

Run **PyData Studio: Run Complete Validation** from the Command Palette or select **Complete validation** in Workspace. The 16 isolated checks do not modify the active namespace. Open Output → PyData Studio for results. Use **Export Validation Report** to save JSON. WARN indicates an optional dependency or interchange failure; FAIL indicates a required check failed. Desktop UI testing is separate.

Use **Rate & Review** to open the Marketplace listing. Disable the optional reminder in Settings by searching for `pydatastudio.reviewReminder.enabled`. The reminder uses local aggregate counters only.

## Release diagnostics (1.0.3)

Open the Command Palette and run `PyData Studio: Check Python Environment Health` or `PyData Studio: Run Performance Benchmark`. These use isolated Python processes and do not install packages or modify active variables. Export the most recent report with `PyData Studio: Export Validation Report`. The benchmark reports median operation time, traced allocations and optional process RSS snapshots, not peak RSS or desktop UI latency.
