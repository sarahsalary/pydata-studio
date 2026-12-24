# PyData Studio — Detailed Feature Reference

[User guide](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/USER-GUIDE.md) · [Developer guide](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/DEVELOPER-GUIDE.md) · [Audit report](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/AUDIT.md)

A Python variable explorer, NumPy array editor, pandas DataFrame viewer and interactive plot studio for VS Code, inspired by MATLAB and Spyder. Inspect, edit, plot and transform variables in named, independent persistent Python processes. Your scripts are not rewritten.


**Your Python variables. Your workspace. Your colors.**

Inspect a matrix, edit a DataFrame, compare simulation results, and create publication-ready charts directly in VS Code. No account or Internet connection is required for core features. All computation runs in your selected Python process.

## Validation and diagnostics

Run **PyData Studio: Run Complete Validation** for 16 isolated checks, including matrix and DataFrame edits, undo, checkpoint restore, FFT peak, plot payload and NPZ/CSV/Excel/MAT round trips. Optional dependency failures are warnings. Use **PyData Studio: Export Validation Report** to save the last completed JSON report. Timings include worker startup and are not comparable to script-only execution times. This command does not test the desktop UI; browser regression tests are included in the source package.

Use **PyData Studio: Check Python Environment Health** for five isolated import checks, or **PyData Studio: Run Performance Benchmark** for five repeated histogram and numeric summary measurements on a fixed 32 MiB array. Export the most recent diagnostic using **Export Validation Report**. RSS snapshots are not peak RSS.

If the extension is useful, consider leaving an honest [Marketplace review](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio). The optional local reminder can be disabled with `pydatastudio.reviewReminder.enabled`. No usage counters are transmitted.


Use **PyData Studio: Run Automated Self-Test** (or the Workspace **Complete validation** button) to check the selected interpreter, actual imports, scientific execution and matrix retrieval in isolated processes. Results appear in Output → PyData Studio. No packages are installed or changed. Optional library failures are warnings.

PyData Studio is a standalone extension from the same author, based on the audited Python Variable Explorer 2.3.3 codebase. Its identifier is `sarah-salary.pydata-studio`; the older extension is not a dependency, and installing this package does not update or remove it. Commands, settings, Activity Bar, CodeLens labels, default keyboard chords, Python workers, secrets and appearance/recovery storage are separate. No settings or API keys are migrated automatically. You may manually exchange supported NPZ files between the products. If both products have auto-run enabled, both may execute a saved script independently; enable that feature in only one unless you intentionally want both.

This is an independent release, not a new implementation from scratch. See the [independence audit](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/AUDIT.md), [verification](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/verification.md) and [baseline changelog](https://github.com/sarahsalary/pydata-studio/blob/main/docs/BASELINE-CHANGELOG.md).

## Quick start for new users

1. Open a trusted folder in desktop VS Code and select a Python 3.9+ interpreter. Install `numpy` and `pandas` in that environment.
2. Open **PyData Studio** from the Activity Bar, then select **Open sample** (or run **PyData Studio: Open Interactive Sample** from the Command Palette).
3. Run the sample with **Ctrl+K, Ctrl+Alt+R**. Double-click a variable to open its grid, or right-click for plotting and analysis. You can also find the **Get started with PyData Studio** walkthrough in VS Code's Getting Started view. Select **User guide** or run **PyData Studio: Open User Guide** for the bundled English guide.

The sample opens in an unsaved Python editor. Nothing is executed until you explicitly run it.

![Quick start: sample and workspace](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/quick-start.gif)

## A personalized scientific workspace

### Make every view yours

The **Appearance** panel is available in Workspace, Grid, Plot Studio and reports. Choose Follow VS Code, Midnight, Paper, Ocean, Forest or Custom. Customize the background, header, text, borders, accent, positive/negative colors, font size, density and alternating rows. The default follows VS Code; custom palettes apply only to this extension's Webviews. The active palette is shared across open views.

### Style a matrix without changing your numbers

![Matrix styling tutorial](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/matrix-styling.gif)

1. Open a variable and expand **Matrix styling & number format**.
2. Select a cell, choose **Selected column**, **Selected row** or **Selected cell**, choose a fill color, then **Apply fill**. A readable light/dark foreground is selected automatically. Use **Clear fill** to remove a specific override.
3. For numeric columns, enable **Heat coloring** or **Data bars**. Set custom low/high colors. Heat ranges and bars are normalized over the visible page or visible column, not the whole dataset. Manual colors override heat coloring (cell > row > column). Colors use absolute zero-based row/column coordinates and apply across layers. They follow positions, not DataFrame labels after reordering.
4. Choose original, fixed decimals, scientific or significant digits. Display formatting does not round underlying Python values. Double-click edits the original preview text; **Copy page** and Ctrl+C on a focused cell copy the original preview text, not the rounded rendering. Existing preview truncation limits still apply. Very large integers may display approximately in scientific/significant mode.

![Paper palette and colored columns](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/matrix-paper.png)

### Plot Studio: publication-friendly colors and controls

![Plot Studio customization tutorial](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/plot-studio.gif)

Use the main controls for title, axis labels, log axes and legend. Expand **Advanced chart styling** to independently choose series colors, line thickness and pattern, marker shape and size, opacity, chart/plot backgrounds, text, axes, grid color, Z label and color-scale reversal. Heatmaps and surfaces offer 12 palettes, including Viridis, Cividis, Plasma and Turbo. Enable the matching override toggle for custom chart elements. **Report chart styling** offers colors and palettes for profiling histograms and correlation heatmaps.

Export PNG or SVG using the existing buttons, or copy equivalent Matplotlib code. The PNG/SVG uses the current chart style. Matplotlib code reproduces data and major style options; it is not a pixel-identical export of every Plotly setting. WebGL surface exports may embed raster content in SVG.

![Midnight chart with custom colors](https://github.com/sarahsalary/pydata-studio/raw/HEAD/docs/media/plot-midnight.png)

### Faster, less cluttered Workspace

- The variable list renders at most 250 rows at once, with full-list search, sorting and pagination. Search input is debounced; busy status updates no longer resend the entire namespace.
- Grid page navigation refreshes only the requested panel, rather than recalculating all open plots. Matrix pages remain bounded at 100 × 16 cells.
- Plot styling is coalesced using animation frames. No claim is made about a universal speedup; Python computation and transfers still depend on the dataset and environment.
- New-user guidance, collapsible external-session/recovery tools, persistent cosmetic preferences, keyboard focus outlines and responsive controls reduce visual clutter.
- Preferences are stored locally in VS Code workspace state: one shared palette and up to 100 per-variable grid/plot/report profiles. Each grid profile supports up to 512 explicit colors per target type. Reset buttons restore defaults. Renaming a variable creates a new cosmetic profile; values are never stored as styling metadata.

The tutorial GIFs and screenshots are captures of the actual extension HTML/CSS/JavaScript running in Chromium with a mocked VS Code bridge and data from its real Python worker. They are not screenshots of a full VS Code desktop installation. See `tests/styling_test.py` to reproduce them.

## Scientific features

- **Workspace UI:** type symbols, session-scoped favorites, pin filter, best-effort new/changed highlighting, drag headers to reorder, resize column edges, and drag variable names onto the quick command bar. Space pins the focused variable; Enter opens it. Array fingerprints sample at most 4,096 values and 256 KiB; oversized individual items may be skipped. DataFrame fingerprints are sampled, so some changes may not be highlighted.
- **Data inspector:** missing values, infinity counts, finite statistics, quartiles, median, 1.5×IQR outliers and histograms. Numeric samples are capped at 100,000 values/rows, with the first 32 columns of a table inspected. For Polars the first bounded rows are used. Up to eight histograms are drawn. Counts in sampled reports describe the sample, not the whole dataset.
- **Correlation:** Pearson correlation heatmap across numeric columns, excluding infinities and using pairwise available values. Complex values are represented by magnitude. Select `correlation` in Quick actions to save the resulting matrix as a new variable.
- **Visual diff:** compare two numeric arrays of identical shape or compare against a checkpoint. View changed values and absolute differences, set an absolute tolerance, and jump to a row, column or layer. Comparison is positional, not label-aligned; floating-point differences follow numeric conversion precision. NaN pairs are treated as equal.
- **Plot Studio:** edit title, axis labels, log axes, legend and primary series color, overlay one additional line/scatter series, and save PNG/SVG through a VS Code file dialog. WebGL plots may use raster content even in SVG. Matplotlib copying reproduces the data and plot type; not every Plotly cosmetic setting has an exact Matplotlib equivalent.
- **Signal tools:** FFT (frequency in Hz and normalized amplitude), moving-average smoothing, and optional SciPy detrend. All produce new variables, leaving the source unchanged. Moving-average output is shorter by `window - 1`; FFT uses a one-sided amplitude spectrum for real signals and a shifted two-sided spectrum for complex signals.
- **Object explorer:** bounded nested dict/list/tuple and instance-attribute tree, including cycle detection. It does not recursively execute properties or arbitrary repr methods. Preview is capped at depth four, 50 children per node and 500 nodes.
- **Sessions and diagnostics:** up to eight named independent Python processes, with switching and closing, interpreter path and version, package detection, estimated variable sizes, optional RSS via `psutil`, and the last 100 execution records. Reports refresh on demand. Existing grid and plot panels close when switching sessions so edits never target the wrong kernel.
- **Interruption:** Cancel or Interrupt terminates the active worker and discards unsaved live variables. The next run creates a clean process. The default request timeout is 60 seconds; set `pydatastudio.requestTimeoutSeconds` to 0 for unlimited requests or increase it for long computations.
- **Large arrays:** the grid fetches at most 100 rows × 16 columns per request. A virtual row scrollbar, jump slider and optional auto-page-on-scroll give bounded lazy navigation without constructing a DOM for the complete array. It is windowed, not an unrestricted continuous spreadsheet.
- **Recovery:** explicitly save/restore a session NPZ in local workspace storage. Set `pydatastudio.autoRecovery` to `true` to save supported arrays and scalars after successful execution. It defaults to `false`; files are unencrypted, existing variables are not overwritten on restore, and functions, arbitrary objects, DataFrames and unsaved live execution state are not recovered. Delete recovery files using **PyData Studio: Delete Local Recovery Snapshot**. Pickle remains disabled and the 1 GiB archive limit still applies.
- **Interpreter discovery:** selected Python environment first, then `.venv` / `venv` in the file folder or first workspace root, then PATH; an explicit configured path overrides all of these.

### Try the advanced features

Open `examples/advanced_workspace.py` and run the `# %%` cells. Right-click `measurements` and select **Data inspector** or **Correlation**. Compare `A` and `B` with **Visual diff**, or save a checkpoint of `A`, run the last cell and compare with that checkpoint. Open `large` and use the virtual row scrollbar. Run FFT on `signal` with a 1000 Hz sampling rate, then inspect the resulting DataFrame.

Independent keyboard chords: `Ctrl+K, Ctrl+Alt+C` runs the current cell; `Ctrl+K, Ctrl+Alt+I` requests interruption. The legacy extension retains its own shortcuts. Press the two parts of each chord in sequence. Shortcut conflicts can be resolved in VS Code Keyboard Shortcuts.

### Optional Jupyter and debugger integration

- Run a Python notebook cell with Microsoft's Jupyter extension. Use **PyData Studio: Inspect Jupyter Notebook Variables**, select the active notebook kernel and approve inspection. The extension requests bounded metadata from the existing kernel through the public Jupyter API. It does not start a duplicate kernel or edit variables. The kernel may be remote; this action executes a small metadata-inspection snippet in that kernel. Access can be denied or unavailable in older Jupyter versions.
- Pause a Python/debugpy debug session, select a frame and use **PyData Studio: Inspect Paused Python Debugger**. The report uses Debug Adapter Protocol scopes and variable previews, with a thread/frame picker if active frame APIs are unavailable. It does not evaluate arbitrary expressions or edit debugged variables.
- These reports are separate read-only views. Direct full grid editing of an external Jupyter or debugger namespace is not supported. Refresh is explicit, and full desktop validation of the optional external integrations remains pending.

### Optional dependencies

`python -m pip install numpy pandas scipy openpyxl matplotlib tabulate jinja2 psutil`

Only NumPy and pandas are core scientific dependencies. SciPy, Excel and table exporters, Matplotlib, and RSS reporting use optional packages. See `RELEASE-CHECKS.md` in the source distribution for verified and pending release tests.

## Quick start

1. Open a trusted folder in desktop VS Code 1.85 or newer. Select Python 3.9+ using **Python: Select Interpreter** or **PyData Studio: Set Python Executable**.
2. Install the base dependencies in that environment:

   ```sh
   python -m pip install numpy pandas
   ```

3. Open a Python file and run the entire file with **Ctrl+K, Ctrl+Alt+R**. Run a selection or current line with **Ctrl+K, Ctrl+Alt+L**. The **Run Cell in PyData Studio** CodeLens executes only the indicated `# %%` cell.

   ```python
   # %% Initialize
   import numpy as np
   import pandas as pd
   A = np.arange(1, 21, dtype=float).reshape(4, 5)
   B = A.T
   wave = np.sin(np.linspace(0, 4 * np.pi, 96))
   cube = np.arange(60).reshape(3, 4, 5)
   df = pd.DataFrame({'value': wave, 'index': np.arange(wave.size)})

   # %% Analyze the current values
   total = A.sum()
   print(total)
   ```

4. Click the PyData Studio activity icon. Double-click `A` to open its grid, then double-click a cell to edit it. The view `B` reflects the edit because it shares storage. Duplicate a variable for independent storage.

## Workspace and grids

- Search by name, type, shape or preview. Click column headings to sort; use **Columns** to show statistics and byte sizes.
- Small numeric arrays (up to 50,000 elements) have automatic statistics. **Statistics** computes finite-value minimum, maximum, mean and population standard deviation. Complex values use magnitude. Large scans may consume additional memory.
- Grid navigation is zero-based: 100 rows by 16 columns per page. Leading array dimensions are flattened in C order into the **Layer** selector.
- Double-click or press F2/Enter to edit a cell; Enter saves, Escape cancels. NumPy numeric/Boolean/fixed-width Unicode arrays, pandas numeric and Boolean columns, Python basic scalars, list elements and dictionary values are editable. Lists and dictionaries accept Python literals, not arbitrary expressions. Tuples, tensors, Polars and unsupported DataFrame cells are read-only. Truncated cells cannot be edited directly.
- Select a cell and paste an Excel or TSV rectangle (up to 10,000 cells). Quoted fields and CRLF line endings are supported. Invalid conversions reject the entire paste. **Copy page** copies the visible data to the system clipboard.
- **Undo** reverses the most recent cell edit or paste across variables. Up to 50 edits are retained until Python execution or a namespace operation.
- **Compare** opens two variables in separate editor groups. Changes from workspace execution and edits refresh all open grids; views do not monitor independent terminal/debugger processes or background mutations until refresh.
- **Checkpoint** stores an independent in-memory copy; **History** restores it into its original or a new variable. There are up to 10 checkpoints, 64 MiB estimated per checkpoint and 128 MiB total, with oldest-first eviction. Checkpoints survive normal execution and undo resets, but not a stopped session. Arbitrary custom objects are not supported. Restoring replaces the binding, not any other aliases of the original object.

## Interactive plots (offline)

Select a variable and choose **Plot**. A dedicated VS Code webview displays a locally bundled Plotly.js chart; no browser or Matplotlib window opens.

| Plot | Input |
| --- | --- |
| Heatmap | Numeric matrix or a selected multidimensional layer |
| Line / scatter | Numeric vector, row or column of a DataFrame |
| Histogram | Numeric array or selected DataFrame row/column |
| Surface | A 2D matrix, one selected layer of a 3D/higher-dimensional array, or the outer product of two numeric vectors |

Zoom, hover, pan and rotate (3D). **Copy Matplotlib Code** copies reproducible Python code based on the selected source and sampling. Complex numbers are visualized by magnitude. Nonfinite plot points are gaps. Large vectors are sampled to at most 10,000 points; matrix surfaces and heatmaps use at most 200 × 200 points. Histograms use 30 bins of the sampled finite data. Surface rendering requires working WebGL on your device. Matplotlib is needed only if you execute the copied code.

## Data interchange

**Export** saves the selected variable as CSV, Excel `.xlsx`, JSON, LaTeX `.tex`, Markdown `.md` or MATLAB `.mat`. Tabular exports omit the DataFrame index; arrays above 2D export the selected layer in table formats. JSON preserves array nesting (nonfinite numbers become null; complex values are represented by real/imaginary fields); pandas uses split orientation. MAT export requires homogeneous non-object data.

**Import** reads CSV or Excel into a new or explicitly confirmed existing variable as a DataFrame or NumPy array. Choose whether the first row is a header; Excel supports sheet name or index. MATLAB v5–v7.2 files import all valid variable names with numeric suffixes for conflicts. HDF5-based MATLAB v7.3 is not supported. Older MAT v4 files are not supported by this release.

**Save NPZ / Load NPZ** preserves existing NumPy and Python scalar compatibility. Unsupported values are skipped during save; loading preserves existing names by adding suffixes. Pickle is disabled. NPZ array headers are checked against actual archive member sizes. NPZ and XLSX archives and compressed MAT v5 records have a 1 GiB uncompressed-size limit; ordinary import files also have a 1 GiB file-size limit. These limits are not a guarantee of total process memory use. Use trusted data only. XLSX exports preserve formula-like strings as literal text. CSV exports preserve the original data and spreadsheet applications may interpret formula-like CSV text; use plain-text import for untrusted CSV files. File exports replace the destination only after successful encoding.

Optional dependencies, installed only by you in the selected Python environment:

```sh
python -m pip install openpyxl scipy tabulate jinja2 matplotlib
```

The extension provides a clear error when an optional dependency is missing. For tensors and Polars install the appropriate framework separately; they are detected when already imported by the session. PyTorch previews read individual tensor cells (including device transfers); TensorFlow needs eager tensors/variables. Some specialized sparse or quantized tensor types may not support conversion or plotting.

## Quick actions and command bar

Right-click a variable or choose **Quick actions**. Results are placed in a new variable by default; replacing an existing name requires confirmation.

- Slice (`:, 1:4`), reshape (`(5, 4)`), flatten, transpose.
- Matrix multiply, inverse, eigenvalues, Frobenius norm and determinant.
- pandas DataFrame filter (choose a column, comparison operator and JSON value), sort, drop missing values, fill missing values (Python literal), describe.
- Exact find/replace on numeric, Boolean and Unicode arrays. This creates a result array; explicitly choose the original name if replacement is intended.
- Rename, duplicate and delete remain available as separate actions.

Use the Workspace quick command input:

```text
:sum A
:plot A
:hist df.value
:head df
```

Sum and head appear in **Output → PyData Studio**. For plot/hist column syntax, use a DataFrame column name. Use **Command** for arbitrary Python expressions and statements.

## Settings and AI

| Setting | Default | Description |
| --- | --- | --- |
| `pydatastudio.pythonPath` | `""` | Absolute Python path; empty uses the Python extension or PATH |
| `pydatastudio.autoRunOnSave` | `false` | Execute saved Python files in the live session in trusted workspaces |
| `pydatastudio.autoRecovery` | `false` | Opt in to unencrypted local recovery snapshots of supported arrays and scalars |
| `pydatastudio.ai.enabled` | `false` | Allow optional remote code generation, after explicit confirmation |
| `pydatastudio.ai.model` | `gpt-4.1-mini` | Model used for optional OpenAI API requests |

**Generate Plot/Analysis Code** works offline using local Python templates. It opens an unsaved Python editor and never runs the generated code. For optional remote generation, enable the AI setting and run **PyData Studio: Set Optional AI API Key**. The key is stored using VS Code SecretStorage (not plain settings). Each request requires confirmation, and only the selected variable name, type, shape and dtype are sent to the OpenAI API. No variable values or source code are sent. API usage may incur charges. Review all generated code before running it. No telemetry is collected.

## Session behavior

Execution runs locally in the extension host, with your privileges. Use trusted Python code. Each named session has an independent interpreter that persists across file, selection and cell execution. The first run establishes the working directory. Unsaved editor text is included; source files are never modified by grid edits. Output appears in **Output → PyData Studio**. Python console capture retains the most recent 100,000 characters per request; native output is routed separately to the output channel. Interactive stdin and attaching to arbitrary terminal sessions are not supported. Jupyter and debugger inspection are optional read-only reports, described below. **Stop and Clear Session** discards the active session’s live variables, history and checkpoints. Native stdout is separated from protocol replies. Do not change process streams or interfere with the private JSON-lines channel.

In a DataFrame grid, select a cell and use **Plot column** or **Plot row** to choose a line, scatter or histogram for that row or column directly.

## Screenshots

The tutorials above include real Webview captures of the workspace, grid and Plot Studio. Desktop VS Code captures may be added after manual validation of the Activity Bar, CodeLens, split view and surface plot.

## Development and packaging

This complete source tree is based on the original local 2.0.0 project and includes a distinct icon and activity-bar icon, the original license, debug configuration, original demo and regression tests. Open the project root directly in VS Code. The Plotly bundle is already included under `media/`; there are no runtime npm or CDN dependencies. See `media/Plotly-LICENSE.txt` for its MIT license.

```sh
npm test
npx @vscode/vsce package
```

PyData Studio is distributed through the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio). See the [release checklist](https://github.com/sarahsalary/pydata-studio/blob/HEAD/RELEASE-CHECKS.md) for future releases.

Launch the extension with F5 and manually verify light/dark themes, all plots (including WebGL), clipboard paste, cell CodeLens, split view and Auto-run on Save before future releases. Tests cover the legacy Python/host protocol, scientific operations, import/export, cell parsing, session isolation, interruption, diagnostics and mocked integration contracts. Optional browser smoke tests use Playwright and Chromium (not runtime dependencies). Run `python -m pip install playwright pillow`, `python -m playwright install chromium`, then `python tests/webview_test.py` and `python tests/styling_test.py`. To regenerate the documentation GIFs, run `python tests/styling_test.py --capture`.

## About the author | دربارهٔ سازنده

Developed by **Sarah Salary**, a Persian-speaking developer, for the global scientific Python community. The interface, source comments and user guide are in English. Feedback from users of every language is welcome.

این افزونه به‌دست Sarah Salary، توسعه‌دهنده‌ای فارسی‌زبان، برای جامعهٔ جهانی پایتون علمی ساخته شده است. هدف آن فراهم‌کردن محیطی کاربردی، زیبا و قابل شخصی‌سازی برای پژوهشگران، مهندسان و برنامه‌نویسان است. از بازخورد کاربران فارسی‌زبان و دیگر کاربران استقبال می‌کنم.

Copyright © 2026 Sarah Salary.

## Security

See the [security policy and dependency advisory](https://github.com/sarahsalary/pydata-studio/blob/HEAD/SECURITY.md). Run only trusted Python code in trusted workspaces.
