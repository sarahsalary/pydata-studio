# 1.0.5

- Reorganized the Marketplace README around installation, scientific workflows and visual customization.
- Preserved detailed feature documentation in a separate reference and updated stale pre-publication wording.
- No executable code or dependency changes.

# 1.0.4

- Updated Marketplace display name, description and search keywords.
- Preserved executable code from 1.0.3.
- Updated release gate and security evidence.

# 1.0.3 — Release candidate

- Added independent environment health and repeatable performance commands.
- Bound the complete validation process and per-worker response budget; clean up temporary reports on failure.
- Preserved the 1.0.2 scientific kernel, interface and independent identity.
- Added diagnostic report regression checks and release documentation.

## 1.0.2

- Expanded isolated validation to 16 checks and added JSON report export.
- Added optional local review reminder and manual review command.
- Updated English documentation and browser tutorial captures.

## 1.0.1

- Serial worker launch; process-level cancellation and configurable request watchdog.
- Live flushed output, elapsed execution indicator and isolated automated self-test.
- Minimum data viewport height, page/data scrollbars and four-direction navigation in primary Webviews.
- Added timeout, cancellation, fresh worker and narrow viewport regressions.
- Windows-specific import stall remains subject to real-machine verification.

# Changelog — PyData Studio

## 1.0.0 — Independent release

- New product identity: `sarah-salary.pydata-studio`, with a distinct Marketplace title, icon and Activity Bar view. The original Python Variable Explorer is not replaced or required.
- Isolated commands, configuration, Webview types, output channel, SecretStorage keys, appearance preferences, recovery filenames and Jupyter report framing. Retained the original NPZ scalar metadata format for explicit data interchange.
- New default keyboard chords and a clearly labeled CodeLens so that users can choose the desired extension when both are installed. Auto-run and automatic recovery remain disabled by default.
- Added a local English user-guide command and welcome-panel link. Regenerated the three Webview tutorials under the new product identity.
- Hardened recovery deletion against a session change during a confirmation dialog. Removed a fixed-length assumption from the Jupyter report parser.
- Inherited the scientific workspace, interactive plotting and matrix customization, data interoperability, diagnostics, optional integrations and security hardening of the audited 2.3.3 baseline. Retained all earlier regression tests and added independent identity/coexistence checks.
- No new runtime npm dependency or telemetry. No external API is called by default.

The development history of the original project is preserved in [the baseline changelog](https://github.com/sarahsalary/pydata-studio/blob/main/docs/BASELINE-CHANGELOG.md). See [the audit](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/AUDIT.md) and [verification](https://github.com/sarahsalary/pydata-studio/blob/HEAD/docs/verification.md) for tested behavior and pending desktop release gates.
