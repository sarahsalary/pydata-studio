# Verification — 1.0.1

The reported Windows 3.11.0 NumPy import stall was not reproduced in the Linux build environment. The serial worker removes concurrent stdin reads during native initialization; the watchdog and process-level cancellation prevent reuse of interrupted native modules. This is a mitigation, not a confirmed root-cause fix.

- `npm test`: 17 sequential test invocations, including isolated self-test and host timeout/cancellation recovery.
- `CHROMIUM=/usr/bin/chromium python tests/webview_test.py`: passed, including 350 × 350 viewport and scroll navigation.
- `CHROMIUM=/usr/bin/chromium python tests/styling_test.py`: passed.
- Python 3.13.5 on Linux; mock VS Code host and real Python subprocesses. No Windows desktop execution, live Jupyter/debugger, or official VSCE packaging was performed.
- Self-test checks actual imports separately from installed-package discovery. Optional imports may warn without failing the scientific core test.
- Cancellation and timeout discard unsaved live variables. Default timeout is 60 seconds; configurable or disabled.
- Existing tutorial GIFs depict the previous release; they are retained as conceptual tutorials.

## 1.0.2 verification

Linux, Python 3.13.5, NumPy 2.3.5, pandas 2.2.3, Node 22.16.0: npm test (18 sequential stages), 16 isolated validation checks, Chromium webview and styling suites passed. Browser bridge is mocked; desktop VS Code, Windows/macOS for this release, real Jupyter/debugger, and official VSCE packaging remain unverified. The earlier Windows 1.0.1 user report showed successful scientific execution in 0.75 s. This is not a benchmark of 1.0.2.
