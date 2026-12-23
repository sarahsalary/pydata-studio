# Source audit — Python Variable Explorer 2.3.3

## Scope

Reviewed the supplied complete 2.3.2 source, including extension identity, session lifecycle, transport, numerical analysis, file interchange and Webview navigation. The [2.3.2 audit](AUDIT-2.3.2.md) and [2.3.1 audit](AUDIT-2.3.1.md) retain earlier findings. This is a practical source and regression review, not an exhaustive security proof or desktop certification.

| Finding | Remediation | Evidence |
| --- | --- | --- |
| Display name used `Explore`, and search tags omitted several relevant product terms. | Descriptive Marketplace title, rewritten description and 29 distinct relevant keywords; publisher, package name and commands remain unchanged. | Manifest assertions in `tests/review_test.py`; Marketplace manifest documentation. |
| Native input/confirmation dialogs could outlive a session change and apply actions to a different namespace. | Capture session owner and generation before asynchronous prompts and check again before use; increment generation on switches; guard disposed grid edits. | Two-worker stale rename and switch-away-and-back console regressions in `tests/review_host_test.js`. |
| JSON frame size checks counted UTF-16 code units rather than UTF-8 bytes. | Enforce byte limits and reject invalid request shapes; maintain buffered byte count across chunks. | Non-ASCII frame-limit and invalid request regressions in `tests/transport_test.js`. |
| Grid navigation recomputed sidebar statistics and fingerprints. | Host requests a lightweight grid page without these optional details; legacy page request still returns full metadata. | Page data/version parity and browser regression. |
| Wide fixed-width string arrays could allocate large fingerprint samples. | Cap array fingerprint sample at 256 KiB and skip individually oversized items. | Wide Unicode dtype regression. |
| Float32 variance accumulation and complex64 magnitudes could be inaccurate or overflow; extreme profile quantiles and variance could overflow intermediate calculations. | Promote narrow reductions and complex magnitudes; normalize sampled profile statistics and IQR calculations before rescaling. | Constant float32, extreme float64 and complex64 regression checks. |
| Paste and cell edits accepted non-integer or boolean coordinates. | Require exact integer coordinates before indexing. | Invalid-coordinate tests and existing editing regression. |
| CSV/XLSX/MAT import preflight could check a path different from the one decoded. | Open once, check size and applicable compressed contents, then decode from the same file handle. | Actual CSV, Excel and MATLAB round trips. |
| NPZ scalar metadata could reference missing, duplicate or non-scalar entries. | Validate references and shape before committing staged variables. | Malformed scalar metadata rejection and atomicity tests. |

## Marketplace discoverability

The display name is **Python Variable Explorer – Data Viewer & Plot Studio**. The stable extension ID is `sarah-salary.python-variable-explore`; no migration or separate listing is intended. Tags reflect implemented features, including variable explorer, data viewer, dataframe viewer, matrix editor, array viewer, NumPy, pandas, scientific computing, plots, and optional Jupyter/debugger reports. The description and README opening paragraph use natural language rather than keyword stuffing. See [VS Code Extension Manifest](https://code.visualstudio.com/api/references/extension-manifest) and [Extension Marketplace](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace). No verified search-volume or ranking data was available; these changes are relevance-based, not a guarantee of higher placement.

## Retained safeguards and compatibility

- English comments, UI, errors, guides and changelog; bilingual author note exclusively in README. Arbitrary Unicode user data remains supported.
- Pickle disabled; 1 GiB archive preflight and uncompressed limits retained. Core operation is offline. Optional AI and auto recovery remain disabled by default; local recovery is unencrypted when enabled.
- Workspace trust is checked before requests and after asynchronous interpreter discovery. Live session data is not automatically sent to external APIs. Existing UI files, tutorial captures, license, author metadata, commands and optional integrations remain present.
- JSON frames are limited to 64 MiB of UTF-8 data (application framing, not a process memory quota). Fatal framing errors or unexpected process exit discard the affected worker's unsaved namespace.

## Residual risks and manual release gates

Trusted Python execution is not a sandbox. User code, external libraries, checkpoint copies and export encoders can allocate substantial memory. A single open file handle prevents pathname substitution between preflight and decode, but does not prevent concurrent in-place modifications or every third-party parser vulnerability. CSV formula-like text is not rewritten; import it as text. Numerical reductions still have floating-point precision and representability limits. Native stderr can be voluminous. No exhaustive fuzzing or external dependency vulnerability scan was performed. The bundled plotting runtime was retained unchanged, not independently security-certified.

Desktop VS Code installation, official VSCE packaging, Windows/macOS/Python 3.9 runtime combinations, live Jupyter/debugger integrations, TensorFlow/Polars and remote AI remain unverified. The CI workflow must be run in the repository. Tutorial captures are retained from 2.3.0 and show actual Webviews in Chromium with a mocked host bridge, not full desktop screenshots. Public release remains conditional on the [release checklist](../RELEASE-CHECKS.md). See [verification](verification-baseline-2.3.3.md) and the historical [2.3.2 performance report](PERFORMANCE.md).
