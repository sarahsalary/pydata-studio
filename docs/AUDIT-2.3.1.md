# Source Audit — Python Variable Explore 2.3.1

## Scope and conclusion

Reviewed the supplied complete 2.3.0 source archive and rebuilt a compatible patch release. The review covered first-party JavaScript, Python worker and scientific modules, HTML/CSS and Webview messaging, the manifest, dependency/packaging metadata, documentation and existing regression tests. This is a practical source and regression audit, not a penetration test, exhaustive security proof or desktop certification.

The extension identity, publisher, original license, scientific workflows, keyboard commands and local Plotly runtime were retained. No Marketplace publication or repository push was performed. The patch is suitable for the next desktop validation round; public release remains conditional on the manual gates.

## Findings and remediation

| Area | Finding in 2.3.0 | Change in 2.3.1 | Evidence |
| --- | --- | --- | --- |
| Resource management | Console output accumulated in an unbounded StringIO before being truncated. | Keep only the most recent 100,000 characters per request during capture. | Real worker test prints over 200,000 characters and checks the retained tail. |
| Protocol resilience | Native fd-1 writes could enter the JSON reply stream. | Reserve a private duplicate stdout descriptor and route ordinary native stdout to stderr. | Real worker test writes directly to fd 1, then reads valid JSON. |
| Scientific plotting | Extreme finite histogram ranges can overflow NumPy bin arithmetic or create nonfinite JSON values. | Reject invalid bin arithmetic with a rescaling message; retain a strict-JSON serialization fallback. | Extreme-range regression and subsequent successful worker request. |
| DataFrame sorting | Selection by column index was translated to a possibly non-unique label. | Sort by the selected column's positional order and preserve original row labels. | Regression with duplicate column names and duplicate index values. |
| Grid resilience | A failed page response could leave the grid in a busy state. | Deliver a grid-specific error message and release busy state. | Chromium regression exercises a failed page and retry. |
| Visual correctness | A finite numeric range could overflow during heat-color normalization. | Normalize extreme ranges using a finite scaling factor. | Chromium checks valid hex CSS fills for opposite-sign values near float64 limits. |
| First use | CodeLens registration excluded untitled Python sample editors. | Register Python CodeLens for file and untitled schemes. | Source/syntax review; actual VS Code CodeLens behavior remains a manual gate. |
| Live plot binding | Renaming an overlaid variable did not update its overlay binding. | Update the overlay name along with primary and surface bindings. | Source review and existing regression suites; dedicated desktop rename/overlay test remains a manual gate. |
| Workspace trust | Worker creation checked trust, but subsequent requests relied on that initial check. | Recheck trust at the request boundary. | Source review and existing host/session tests. |
| Archive limits | NPZ saves checked the archive limit only after writing. | Add a raw-array size preflight; retain final uncompressed archive checks. | Existing NPZ tests and source review. |
| Maintainability | Several first-party scripts were densely formatted with limited explanatory comments. | Reformat first-party JavaScript and add targeted English comments/docstrings. | Syntax checks and all regression suites. |
| Language and documentation | Existing project text was English, but lacked an explicit author-language policy and a standalone comprehensive guide. | Add English user/developer guides and a bilingual author note exclusively in README. | Automated Unicode script scan of project text, excluding only README and generated/dependency directories. |

## Safeguards retained

- NPZ pickle disabled and declared NPY sizes checked against actual archive member sizes. Regression tests reject object arrays and malformed oversized shape declarations. NPZ/XLSX and supported MAT records retain uncompressed-size checks.
- Workspace trust declaration, local Webview resources, CSP nonce-protected scripts and no required CDN or account.
- Local bounded preview, history and checkpoint limits, with explicit import/export and overwrite confirmation flows.
- Optional remote AI and automatic recovery remain disabled by default; the AI key uses SecretStorage, remote requests require confirmation, and recovery is unencrypted when enabled.
- The original third-party Plotly distribution and accompanying license remain byte-for-byte unchanged. No new runtime npm dependencies were introduced.

## Residual risks and release gates

- Python executes trusted code with the user's privileges; the subprocess is not a sandbox. User code may alter process state or allocate arbitrary resources. Application-level limits are not operating-system resource quotas. Extreme numeric ranges can still overflow other statistical calculations; values are not guaranteed to be representable in finite float64 arithmetic.
- Import parsing depends on NumPy, pandas, SciPy and openpyxl. Archive checks are not a proof against every malformed file, decompression/parser issue, concurrent file modification or excessive memory use. Keep the environment patched and use trusted files.
- Spreadsheet applications may interpret formula-like text in CSV/XLSX exports. This release does not rewrite user data to escape formulas; use plain-text import for untrusted text.
- No live vulnerability database or full dependency supply-chain scan was performed. The bundled plotting runtime was not modified or independently security-certified.
- Desktop VS Code installation, UI accessibility under real OS themes, actual Jupyter/debugpy connections, TensorFlow/Polars in their own environments, remote AI requests, Python 3.9 runtime and Windows/macOS CI remain unverified in this environment. Native interruption and fd routing should be checked on Windows. The source supports the declared minimum versions; minimum-runtime compatibility is not certified by syntax checks alone.
- Tutorial GIFs are retained from 2.3.0 and depict the unchanged Webview design running in Chromium with a mocked host bridge and real fixture data. They are not desktop VS Code screenshots.
- The delivered VSIX is an offline structural rebuild from the previous package manifest. Official `vsce` packaging, real installation and Marketplace validation remain pending.

See [verification](verification.md) for the automated evidence and [release checklist](../RELEASE-CHECKS.md) for manual steps.
