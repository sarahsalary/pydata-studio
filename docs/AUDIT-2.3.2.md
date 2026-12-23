# Source audit — Python Variable Explore 2.3.2

## Scope

Reviewed the supplied complete 2.3.1 source and performed a focused second audit of worker transport, namespace operations, interchange, plotting, numerical summaries and Webview input. Changes preserve the extension identity, previous commands, bundled Plotly and appearance workflows. The [prior audit](AUDIT-2.3.1.md) documents earlier hardening. This is a practical source/regression review, not an exhaustive security proof or desktop certification.

| Finding in 2.3.1 | Remediation in 2.3.2 | Evidence |
| --- | --- | --- |
| Invalid worker replies were logged and skipped, leaving a pending request unresolved or risking FIFO desynchronization. | Separate bounded JSON transport; fatal framing errors reject pending requests and stop the affected worker. Write and close events are handled explicitly. | `tests/transport_test.js`, real-worker host/session tests. |
| Direct exports could truncate existing files when a later encoder step failed. | Stage all export formats in the destination directory; validate MAT/XLSX archives before atomic replacement; clean temporary files on failure. | Existing-format tests and failed timezone-aware XLSX export regression. |
| XLSX formula-like values could become active formulas or spreadsheet errors. | Convert formula/error string cells to literal text before saving. CSV retains exact data and needs safe plain-text import. | Openpyxl reload verifies literal header and cell data types. |
| NPZ validation reopened a replaceable filename and checked some metadata only after loading. | Validate names, member sizes, dimensions and scalar metadata, then read from the same open archive with pickle disabled; commit only after staging. | Malformed names, metadata and oversized zero-width dtype tests. |
| Complex and strided plots could allocate entire magnitude/flattened arrays before sampling. | Sample first, select layers directly without full reshaping, then convert bounded payload. | Complex strided layer and histogram regressions; benchmark. |
| Outer-product surface could wrap narrow integer values. | Promote sampled vectors to float before multiplication, including generated Matplotlib code. | int8 outer-product regression. |
| Large summary calculations allocated full arrays and extreme finite values could overflow intermediate arithmetic. | Bounded storage-order iteration, scaled running moments and finite filtering. | Extreme and mixed-scale tests, large strided summary and benchmark. |
| TSV parsing could drop a final quoted empty cell, accept malformed quote suffixes or allocate many cells before checking limits. | Validate 4 Mi-character/10,000-cell limits during parsing, preserve quoted empties and validate cell types server-side. | Browser and worker regressions. |
| Repeated favorite lookup and NPZ-save metadata scans added avoidable work. | Index favorites once per draw, skip sidebar statistics during save, iterate dictionary paste keys once. | Existing tests, code review. |
| Large selections used spread arguments; shape shrink could leave stale cell selection. | Loop-based indentation measurement, bounds-check selection on refreshed page. | Source review and existing browser/host checks. |

## Retained safeguards and compatibility

- English comments, UI, errors, guides and changelog; bilingual author note exclusively in README. The language-policy test scans all first-party text and vendored text. User data may contain any language.
- Pickle disabled; 1 GiB archive preflight and uncompressed limits retained. Core operation is offline. Optional AI and auto recovery remain disabled by default. Local recovery is unencrypted when enabled.
- Workspace trust is checked before requests and again after asynchronous interpreter discovery. Live session data is not automatically sent to external APIs. All existing UI files, GIFs, license, author metadata and optional integrations remain present.
- JSON frames are bounded by 64 Mi UTF-16 code units, not an OS memory quota. A fatal framing error or unexpected process exit discards that worker's unsaved namespace. This is intentional to prevent wrong-variable edits.

## Residual risks and manual release gates

Trusted Python execution is not a sandbox. User code may allocate memory, alter process state or write files. Large input conversions (including pandas/tensor conversions), external libraries, checkpoint copies and export encoders can still consume considerable memory. Archive validation is not a proof against all malformed files or concurrent in-place modification. CSV formula-like strings are not rewritten; import them as text. Numerical reductions can lose precision for extreme dynamic ranges or unsupported data types. Native stderr can still be voluminous. No dependency vulnerability database scan or exhaustive fuzzing was performed. The bundled plotting runtime was retained byte-for-byte, not independently security-certified.

Desktop VS Code installation, official VSCE packaging, all Windows/macOS/Python 3.9 runtime combinations, live Jupyter/debugger integrations, TensorFlow/Polars and remote AI remain unverified here. The included CI workflow must be run in the repository. Tutorial images are retained actual Webview browser captures from 2.3.0 with a mocked host bridge, not desktop screenshots. Public release remains conditional on the [release checklist](../RELEASE-CHECKS.md). See [verification](verification.md) and [performance](PERFORMANCE.md).
