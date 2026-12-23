# Developer Guide — 1.0.1

This guide describes the existing first-party architecture. Code, comments, UI labels, diagnostics and the user guide are English. The root README contains a short bilingual author note; arbitrary Unicode in user data remains supported. The bundled third-party Plotly distribution is retained unchanged with its license.

## Architecture and ownership

| File | Responsibility |
| --- | --- |
| `extension.js` | VS Code activation, commands, interpreter resolution, session lifecycle, serialized requests, panels and file dialogs |
| `kernel.py` | Persistent namespace, typed cell editing, bounded grid windows, undo, execution and JSON-lines protocol |
| `workspace_features.py` | Import/export, safe archive checks, scientific actions, plots, checkpoints |
| `advanced.py` | Bounded statistics, correlations, visual diff, object inspection, signal processing and diagnostics |
| `cells.js` | Standalone `# %%` marker detection and source ranges |
| `integrations.js` | Optional Jupyter and Debug Adapter Protocol inspection |
| `appearance.js` | Validation and persistence of scoped cosmetic profiles |
| `sidebar.html`, `grid.html`, `plot.html`, `report.html` | Static Webview markup and Content Security Policy |
| `media/sidebar.js`, `media/grid.js`, `media/plot.js`, `media/report.js` | UI state, rendering and messages to the host |
| `media/appearance.js`, `media/grid-style.js`, `media/ui.css` | Shared theme controls, display-only formatting, layout and accessibility |
| `media/plotly.min.js` | Bundled third-party plotting runtime (do not hand-edit) |

## Request lifecycle

1. A VS Code command or Webview message enters the extension host.
2. The host resolves the active worker and queues the operation. Queued work carries its session owner and generation so stale work can be skipped. Native dialogs also capture this guard before yielding; every session switch increments the generation, including switching back to the original name.
3. A JSON object followed by a newline is written to Python stdin. The extension launches the serial worker mode; the main thread reads and executes one request at a time. Cancellation terminates the worker. The legacy protocol test mode retains its reader thread.
4. The worker returns a JSON object containing an `output` string and operation-specific fields such as `items`, `page`, `plot`, `report` or `error`. A private duplicate stdout descriptor carries replies; ordinary native fd-1 output goes to stderr.
5. The host applies replies to the active owning session and updates the relevant Webview. Grid navigation refreshes only that panel; mutations can refresh all live panels.

This is a private process protocol, not an external network API or a security sandbox. Do not write protocol messages from user code. Preserve operation names and payload fields when making compatible changes.

## Data and mutation invariants

- `scope` owns live Python variables. Webviews receive bounded textual/numeric previews rather than the entire namespace.
- Grid coordinates are absolute and zero-based; higher-dimensional leading axes are mapped to a flattened layer index.
- Mutation `version` guards stale cell edits and paste requests. A cell edit also checks its previous unformatted preview value.
- Paste validates the entire rectangle before writing and rolls back already-applied edits on failure. Undo is capped at 50 records and cleared by code execution/namespace changes.
- Aliases of the same array may observe in-place edits. Checkpoint restore and result operations can rebind variables instead of altering aliases.
- Cosmetic profiles never contain live variable values and must not affect data conversion, clipboard source or generated mutation messages.
- Each session has a separate worker; closing panels when changing sessions prevents reuse of an old variable binding.

## Security and resource boundaries

- VS Code declares untrusted and virtual workspaces unsupported; the worker request path also checks workspace trust.
- The interpreter runs trusted user code with user privileges. Do not treat metadata inspection, object traversal or Python dependency checks as protection against hostile user code.
- Webviews load only bundled scripts and use nonces; no CDN runtime is required. Dynamic cosmetic styles require inline CSS. Keep new dynamic UI text in `textContent` rather than inserting untrusted HTML.
- NPZ load uses `allow_pickle=False`, validates member sizes and array headers, and stages values before updating the namespace. Compressed NPZ/XLSX/MAT payloads have explicit size checks. Saving NPZ uses a temporary file and atomic replacement.
- Recovery is off by default and unencrypted when enabled. Optional AI is off by default, uses SecretStorage, requests consent per call and sends metadata only.
- Grid, plot, profile, object-tree, checkpoint, history and appearance limits are application-level bounds. They are not hard CPU or RAM quotas; optional libraries and user code can allocate more memory.
- Spreadsheet exports may be interpreted by external applications as formulas. Treat files and data from unknown sources as untrusted. File parsing relies on third-party libraries; keep the Python environment patched.

## Style and maintenance

Use descriptive English names, comments and docstrings. Explain ownership, lifecycle, index mapping, invariants, sampling and security constraints rather than repeating obvious statements. Keep changes to third-party code separate and record versions and licenses. Avoid bundling secrets, Python environments, private datasets or generated recovery files.

First-party JavaScript was reformatted with the TypeScript parser/printer for this maintenance release, without a new runtime dependency. Python modules contain English docstrings and targeted comments; no formatter or build step is required at runtime. Keep HTML/CSS resource names in sync with the host's local-resource mapping.

## Test and release

From the source root, install core and optional test dependencies in the chosen Python environment and run:

```sh
python -m pip install numpy pandas scipy openpyxl tabulate jinja2 psutil
npm test
```

The fourteen suites include legacy kernel/host, feature, cell parsing, advanced analysis, external integration contracts, session isolation, interruption, appearance audit/language-policy, transport, file hardening, discovery/numerical review and stale-dialog checks. For browser tests:

```sh
python -m pip install playwright pillow
python -m playwright install chromium
python tests/webview_test.py
python tests/styling_test.py
```

Set the `CHROMIUM` environment variable to an installed Chromium binary if desired. To regenerate tutorial captures, use `python tests/styling_test.py --capture`. The browser harness uses a mocked VS Code message bridge; it does not replace desktop extension-host testing.

Before publishing, open the project in VS Code, use F5, complete [release checks](../RELEASE-CHECKS.md), and run the official packager:

```sh
npx @vscode/vsce package
```

The Marketplace display name may evolve independently. The independent package name and publisher are `pydata-studio` and `sarah-salary`. Keep the `pydatastudio` command, configuration and view namespaces distinct from the original extension. Preserve the legacy NPZ scalar metadata marker for explicit file interchange. Update the version, changelog, guide and audit record together. Do not publish a release as desktop-verified until the manual gates have been completed. See [audit report](AUDIT.md) and [verification](verification.md).

## Transport and resource boundaries

`transport.js` owns JSON-lines framing and FIFO pending requests. It bounds incoming and outgoing frames by UTF-8 bytes (64 MiB), rejects all pending requests once on transport failure, and notifies the host to dispose the affected worker. Treat malformed replies as fatal rather than silently skipping them: skipping a reply risks assigning the next response to an unrelated edit. Native stderr is separate. The host still executes trusted Python and does not provide an operating-system sandbox.

`kernel.stats` uses storage-order, buffered chunks for large arrays and merges scaled running moments; `Features.plot` samples before creating magnitude or float payloads. The exact plotted subset uses C-order sampling. The optional `tests/benchmark.py` measures operation-level elapsed time and traced peak allocations, excluding the existing input array.

File exports stage into a temporary file in the destination directory and replace it only after successful encoding and applicable archive validation. CSV, XLSX and MAT preflight and decoding use a single open file handle. NPZ validation and reads share one open archive; the namespace is updated only after all members have been staged. These are defense-in-depth checks, not guarantees against every parser issue or concurrent in-place file modification.
