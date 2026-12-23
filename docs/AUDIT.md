# Independence and source audit — PyData Studio 1.0.0

## Scope and provenance

This standalone product is derived from the supplied Python Variable Explorer 2.3.3 source archive. It retains the author's license and the unchanged local Plotly distribution. No original project files, remote repository, or published extension were modified. The earlier product's audits are historical evidence, not a new certification of this release.

| Area | Finding or decision | Remediation / verification |
| --- | --- | --- |
| Marketplace identity | Changing only the display name would replace the original extension. | New package name `pydata-studio`, version `1.0.0`, same publisher. No dependency or extension pack entry for the original product. |
| VS Code registrations | Reusing command/view IDs risks duplicate registration or ambiguous dispatch. | All extension-owned public identifiers use `pydatastudio`; new Activity Bar container, panel types, walkthrough and command categories. Static identity disjointness and actual two-host activation checks. |
| Editor interactions | Shared keybindings and indistinguishable CodeLens labels can route actions to the wrong product. | New two-part keyboard chords and explicitly labeled editor commands and CodeLens. Other unrelated extensions may still define competing keys. |
| Preferences and secrets | Existing preferences/API keys must not be copied implicitly. | Separate configuration and SecretStorage keys, appearance storage and extension context. Independent recovery filenames and workspace storage. |
| Python processes | Both products can define identically named variables. | Separate child processes, queues, session ownership and output channels. Real workers tested concurrently using a shared mocked VS Code API. |
| Recovery deletion | A native confirmation may outlive its originating session. | Generation/owner guard applied after confirmation; regression checks preserve the saved file if the session changed. |
| Jupyter report framing | The previous parser used a hard-coded prefix length. | One constant determines the report prefix and its parsing offset. Mocked integration contract regression. |
| Data interchange | Changing NPZ metadata would break explicit data transfer. | Keep `__pyws_scalars__` as a file-format marker only; no automatic recovery/state sharing. Pickle remains disabled and archive limits remain. |
| Documentation | Old links and version descriptions could imply this is an in-place update. | New independent README, changelog, guide and historical baseline records. No assumed new GitHub repository or Marketplace listing. |
| First use | The user should not need the old extension or an external website. | Standalone bundled samples, local English guide command and walkthrough, separate icon, regenerated Chromium captures. |

## Remaining risk and intentional boundaries

Both extensions can use the same selected Python executable and can explicitly access the same user files. These are not sandboxed interpreters. Both can run on a save event if the user opts into both settings. Jupyter/debugger reports inspect external sessions only after an explicit action; actual integration availability depends on the external extension version. No migration of old state, keys or sessions is attempted. User-created file paths can be shared intentionally; manual NPZ export/import is supported.

The full baseline scientific/security regression suite is retained. The new tests check independence, not all possible interactions with arbitrary third-party extensions. The test bridge emulates VS Code registration and storage; actual desktop install/coexistence, Windows/macOS, optional TensorFlow/Polars, live Jupyter/debugger, minimum Python and VS Code runtime combinations, third-party vulnerability audit, official VSCE packaging and Marketplace publication remain unverified. No keyword volume or ranking guarantee is claimed.

See [baseline 2.3.3 audit](https://github.com/sarahsalary/pydata-studio/blob/main/docs/AUDIT-baseline-2.3.3.md), [baseline 2.3.2 audit](https://github.com/sarahsalary/pydata-studio/blob/main/docs/AUDIT-2.3.2.md), [baseline 2.3.1 audit](https://github.com/sarahsalary/pydata-studio/blob/main/docs/AUDIT-2.3.1.md), [historical performance report](https://github.com/sarahsalary/pydata-studio/blob/main/docs/PERFORMANCE.md), [verification](verification.md) and [release checklist](https://github.com/sarahsalary/pydata-studio/blob/main/RELEASE-CHECKS.md).
