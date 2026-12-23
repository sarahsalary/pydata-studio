# Release audit — 1.0.3

Baseline: standalone 1.0.2. The supplied Windows report for 1.0.2 contains 16 passing checks. This is not a Windows test of 1.0.3.

Changes: isolated health and benchmark commands, diagnostic deadline and temporary-directory cleanup, per-worker total response budget, report contract tests, CI matplotlib dependency, English documentation. No scientific algorithm or UI layout changes were made. Existing browser regression tests were rerun.

Security review scope: workspace trust checks, subprocess argument arrays, NPZ pickle prohibition, local review counters, optional AI opt-in and bundled Plotly license were inspected. Python execution is not sandboxed; only run trusted code. Optional AI requests transmit selected variable metadata to the configured OpenAI endpoint when explicitly invoked. No external vulnerability database scan was possible. Plotly MIT license is included; no claim of comprehensive third-party license clearance is made.

Validation: 16 pre-existing regression stages passed; the aggregate command was interrupted by the execution environment before its last stages, which were run separately and passed (16-check self-test, reminder policy, release diagnostic contracts). Both Chromium browser suites passed. Host tests use mocked VS Code APIs. Official VSCE was unavailable and npm registry DNS resolution failed. The local VSIX uses the prior manifest layout with updated identity version. Remote CI, desktop VS Code 1.0.3, real Jupyter/debugger and official Marketplace packaging remain unverified. No publication was attempted.

Before publication: configure the real repository URL, run official VSCE, inspect the listing and run remote CI. See RELEASE-CHECKS.md. No repository URL is invented.
