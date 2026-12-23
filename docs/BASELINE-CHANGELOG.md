# Changelog

## 2.3.3 — Marketplace discoverability and reliability

- Renamed the display title to Python Variable Explorer – Data Viewer & Plot Studio; improved the description and 29 relevant keywords without changing the extension ID.
- Reject stale session-bound dialog actions and disposed grid edits; invalidate queued work on session switches.
- Enforce UTF-8 byte-based JSON frame limits and reject invalid request shapes.
- Skip expensive sidebar statistics/fingerprints on grid navigation and bound array fingerprint samples to 256 KiB.
- Promote narrow numeric reductions and complex magnitudes; stabilize extreme-value profile statistics and reject invalid edit coordinates.
- Use one open handle for CSV, Excel and MATLAB import checks and decoding; reject invalid NPZ scalar references before commit.
- Added discovery, numerical, file and session-race regression checks; refreshed English guides and audit.

## 2.3.2 — Stability, file safety and performance

- Added a bounded, independently tested JSON-lines transport that rejects pending requests on malformed replies, process exit or write failure.
- Made file exports atomic; preserve Excel formula-like values as text, validate exported MAT/XLSX archives, and preserve existing destination files when encoding fails.
- Validate NPZ names, dimensions, scalar metadata and payloads in one open archive before updating the namespace; keep pickle disabled.
- Sample strided and complex plot data before flattening or magnitude conversion; avoid integer overflow in outer-product surfaces and unnecessary N-D reshapes.
- Compute large-array statistics with bounded storage-order chunks and scaled running moments; avoid overflow for representable extreme-value summaries.
- Bound TSV input and reject invalid rectangles early; preserve quoted empty fields and clear stale selection after shape changes.
- Index sidebar favorites once per draw, avoid large spread arguments during selection execution, and avoid recalculating metadata during NPZ saves.
- Added transport, file safety, numerical and clipboard regression tests plus a reproducible performance benchmark. Retained all earlier functionality and English documentation.

## 2.3.1 — Source audit and English documentation

- Added English code comments and Python docstrings, reformatted first-party JavaScript, and added dedicated English user and developer guides.
- Added a short bilingual author note to README only; automated source-language checks cover other text files.
- Bounded Python console capture to 100,000 characters per request and isolated native stdout from JSON protocol replies.
- Added graceful handling of non-serializable results and extreme histogram ranges; stabilized matrix heat-color normalization for extreme finite values.
- Fixed DataFrame sorting by selected column position when labels or indices repeat, grid recovery after page errors, overlay rename binding, and CodeLens for untitled Python files.
- Added a request-level trust check and an NPZ save-size preflight; retained pickle prohibition and archive validation.
- Added regression checks for the new fixes, malformed archives, language policy and browser behavior. Documented pending desktop and cross-platform release gates.

## 2.3.0 — Visual customization and first-use experience

- Added five built-in palette modes (including Follow VS Code) plus Custom, with a shared appearance editor for all Webviews, density, font size and stripes.
- Added local per-variable matrix fills (column, row, cell), page/column heat coloring, data bars, display-only numeric formatting, and selected-cell raw clipboard copy.
- Expanded Plot Studio with per-series colors, line and marker styling, canvas/plot/axis/grid/text colors, 12 heatmap/surface palettes, and report chart styling. Preserved local PNG/SVG and Matplotlib export.
- Added persistent bounded cosmetic profiles with validation and reset controls. No variable values are included in appearance settings.
- Added a first-use welcome panel, bundled sample command, VS Code walkthrough and English tutorials with actual browser captures.
- Bounded workspace table rendering to 250 rows and debounced search; eliminated full-list transfers for status-only events and unrelated plot refreshes on grid paging.
- Preserved previous scientific tools, commands, shortcuts, archive safeguards and opt-in external integrations. Updated regression and browser tests.


## 2.2.0

### Added

- Session-scoped pin/favorite filter, type symbols, bounded change fingerprints, column reorder/resize, keyboard and drag interactions.
- Sampled scientific data profiling, histogram reports, Pearson correlations and visual numeric comparison against variables or checkpoints.
- FFT spectrum, moving average and optional SciPy detrending operations.
- Bounded nested object explorer with cycle detection.
- Plot Studio styling, a second overlaid series, and local PNG/SVG file export.
- Named isolated Python sessions, session closing, execution history, optional RSS and dependency diagnostics.
- Cooperative interruption on Windows and SIGINT on Unix; explicit destructive reset remains available.
- Virtual row scrollbar and optional lazy auto-paging for large arrays.
- Opt-in local NPZ recovery, `.venv`/`venv` interpreter fallback, and read-only public Jupyter/debugger reports.
- Regression, integration-contract, interruption, session-isolation and browser tests plus Windows/Linux/macOS CI configuration.

## Compatibility and security

- Retained 2.1.1 extension identity, legacy commands, core protocol, local Plotly, original tests, no-telemetry defaults, trusted-workspace restriction, 1 GiB archive limit and disabled pickle.
- External Jupyter/debugger reports are read-only and optional. Actual desktop and multi-OS CI validation is pending; see the source release checklist.

# 2.1.1

## Fixed

- Removed the redundant `onView` activation event; VS Code 1.85+ automatically activates contributed views. Kept Python language activation for CodeLens and Auto-run on Save.
- Added the existing Workspace SVG icon to the contributed webview.
- Added project-local cSpell vocabulary for extension identifiers and scientific terms.

# 2.1.0

## Added

- Offline Plotly webviews for heatmaps, line/scatter plots, histograms and 3D surfaces; reproducible Matplotlib code copying.
- CSV, XLSX, JSON, LaTeX, Markdown and MATLAB data export; CSV/XLSX and MAT import.
- `# %%` cell execution with Run Cell CodeLens and opt-in Auto-run on Save.
- Variable context menu, safe slicing and reshape, matrix algebra, pandas filtering/sorting/missing-data operations, exact array find/replace.
- Read-only PyTorch, TensorFlow, Polars and tuple previews; editable list and dictionary values.
- Split comparison, in-memory checkpoint history, quick command bar and optional code generation.
- Local code generation by default; optional user-authorized OpenAI requests with API keys in VS Code SecretStorage.

## Improved

- Theme-aware grid, sidebar and charts, keyboard cell navigation, quoted Excel/TSV paste, retained cell focus, and one-click plotting of the selected DataFrame row/column.
- Backward-compatible NPZ archive handling, disabled pickle, validated NPY headers and 1 GiB uncompressed archive checks.
- Refresh of multiple open variable views and plots after session changes.
- Legacy regression tests retained; additional tests for data operations, file interchange, plots and cell parsing.

# 2.0.0

Release candidate. The new extension ID is independent of the local PyWorkspace prototype. Disable that prototype before installation because both use the same commands.

- Configurable, sortable Workspace table with descriptive statistics.
- Rename, duplicate, transpose, delete and NPZ save/load.
- Multi-cell paste with validation and undo.
- Persistent Python execution, variable filtering and paged array editing.
