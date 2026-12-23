# Build verification — 2.3.3

## Environment

Linux; Python 3.13.5; Node.js 22.16.0; system Chromium; NumPy 2.3.5; pandas 2.2.3. Desktop VS Code and the official `@vscode/vsce` packager are not installed here. The VSIX is an offline structural rebuild of the previous package manifest with current metadata, not an official VSCE build.

## Local checks

- `npm test`: fourteen suites (original kernel, host, scientific features, cell parser, advanced operations, integration contracts, session isolation, interruption, appearance, audit/language policy, transport, file hardening, discovery/numerical/import review, stale-dialog/session ownership).
- `CHROMIUM=/usr/bin/chromium python tests/webview_test.py`: Webview regression behavior.
- `CHROMIUM=/usr/bin/chromium python tests/styling_test.py`: cosmetic profiles, raw preview copy/edit, sidebar pagination and chart styles.
- First-party JavaScript syntax, Python 3.9 grammar, ZIP integrity, manifest identity and metadata, bundled resources and packaged worker smoke check.

All fourteen automated suites and both browser suites passed locally. The language-policy test found no Arabic-script characters outside README. The vendored Plotly file is unchanged. The browser runs use the real bundled HTML/JS/CSS and a mocked VS Code bridge. See [audit](AUDIT-baseline-2.3.3.md) and the historical [2.3.2 performance report](PERFORMANCE.md).

## Pending manual checks

Desktop install and execution, Windows/macOS CI, minimum Python and VS Code runtime combinations, live Jupyter/debugger, TensorFlow/Polars, remote AI, official VSCE packaging and Marketplace publication. These have not been certified by local tests. No verified Marketplace keyword search-volume or ranking data was obtained, and no new performance benchmark is claimed for this release.
