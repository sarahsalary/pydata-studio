# PyData Studio release checklist

The source is an independent product derived from the audited 2.3.3 local project. No publishing or repository push is included.

## Automated checks executed for this build

- Legacy Python kernel protocol, editing, undo and NPZ regression tests.
- Legacy Extension Host test with mocked VS Code API and a real Python process.
- Existing scientific feature and cell parsing tests.
- Advanced profile, correlation, numeric diff/checkpoint, object tree, FFT, moving average, recovery and diagnostics tests.
- Mocked public Jupyter and Debug Adapter Protocol integration tests.
- Multi-session isolation test with two real Python processes.
- Cooperative interruption test with a real Python worker.
- Chromium webview tests: previous plot types, clipboard, context menu, favorite filter, styled plot and SVG data, diff controls, object tree, large-array virtual navigation.

- Appearance schema validation, bounded profile persistence and reset.
- Chromium styling test: 1,200-variable paging/search, per-column/row fill, heat coloring, raw clipboard and edit preservation, reopening saved style, per-series color, chart export and report palettes.
- Tutorial captures regenerated for 1.0.0 use the real Webview source and real Python fixture data with a mocked host.
- Audit regression: bounded output, native stdout isolation, duplicate-column sorting, malformed/object NPZ rejection, extreme histogram handling, language policy and grid retry/extreme heat-color browser checks.
- First-party JavaScript syntax and Python source parsing; third-party Plotly bundle preserved unchanged. See `docs/AUDIT.md`.

## Manual release gates

These have not been completed in a real VS Code desktop installation:

1. Install the VSIX in VS Code on Windows; reload and check publisher/version. Run the existing `examples/demo.py` and new `examples/advanced_workspace.py` using F5 or the installed extension.
2. Verify active Python interpreter, file/selection/cell execution, edit/undo/paste, imports/exports, checkpoints and split view. Try a trusted folder using a `.venv`.
3. Test light, dark and high-contrast themes, custom palettes and keyboard-only interaction. Check persistence after reload and switching workspaces. Confirm the Getting Started walkthrough, sample button and CodeLens in an untitled Python editor in desktop VS Code.
4. Check Plot Studio overlays (including renaming the secondary variable), Matplotlib code, PNG and SVG save dialogs; for WebGL surfaces, SVG may contain embedded raster data.
5. Create two named sessions, switch between them, close them, and interrupt a long Python loop. Native blocking code may require a forced stop, which discards the active session. Check ordinary native stdout routing on Windows.
6. Enable automatic recovery only with non-sensitive data; restart the extension and restore the saved supported arrays/scalars. Check that deleting a recovery file works.
7. With Jupyter installed and a Python notebook running, use **Inspect Jupyter Notebook Variables** and approve access. Check a denied request. With debugpy paused, inspect a stack frame. These integrations are read-only reports, not the full editable grid, and require compatible external extension APIs.
8. Check optional TensorFlow and Polars integration if installed; external AI is off by default and was not live-tested.
9. Run the CI workflow across all three operating systems and Python versions; the workflow is supplied but has not run remotely yet.
10. Configure the actual independent repository first (see below), then create the official distributable with `npx @vscode/vsce package` and install that output. The supplied offline VSIX was rebuilt using the existing package metadata and verified structurally, not installed by VS Code here.

## Additional 2.3.2 checks

- [ ] On desktop, export a table containing formula-like strings to XLSX and verify the cells contain text, not formulas.
- [ ] Confirm a failing export leaves the previous destination unchanged.
- [ ] Exercise the grid with quoted TSV and an empty final cell.
- [ ] Stop or crash a worker with a request pending; confirm the session ends cleanly and a subsequent new run works.
- [ ] Review performance on representative real datasets; compare against `python tests/benchmark.py`.

## Additional 2.3.3 checks

- [ ] Verify the installed display title, new independent extension ID and 20 manifest keywords; inspect the Marketplace preview after official packaging.
- [ ] Open a rename or console prompt, switch sessions, then confirm the old prompt; the action must be rejected.
- [ ] Check the same behavior when switching away and back to the original session.
- [ ] Exercise CSV, XLSX and MAT imports from representative files.
- [ ] Compare profile statistics on narrow floating point and extreme-range arrays.

## Independent installation and publication checks

- [ ] Install the original extension and PyData Studio side by side in desktop VS Code. Verify both activity views, Command Palette categories, and labeled CodeLens entries.
- [ ] Run `A = 1` in the old extension and `A = 2` in PyData Studio; verify distinct values. Stop one and verify the other remains running.
- [ ] Confirm the default chords route only to PyData Studio and the original shortcuts still route to the original extension. Check any other installed keybindings.
- [ ] Verify settings, appearance profiles, recovery files, output channels and optional API keys remain separate after reload. Keep auto-run enabled in only one extension unless dual execution is intended.
- [ ] Open the local user guide via the welcome panel or Command Palette.
- [ ] Create or choose a separate GitHub repository for this product. The package intentionally omits repository, homepage and bugs URLs until real destinations exist. Configure the repository with `npm pkg set repository.type=git repository.url=ACTUAL_REPOSITORY_URL` (replace the argument with the actual Git URL), commit the docs/media assets and push them before packaging. The official VSCE tool uses repository metadata to resolve README images and relative links. Set homepage and bugs URL only to actual pages. Run `npm test` and `npx @vscode/vsce package`, inspect the Marketplace preview, and verify publisher authorization and availability of the new identifier before publishing.

## 1.0.1 release gate

Run the bundled self-test on the affected Windows machine before publishing. The exact native import stall has not been reproduced locally. Cancellation now stops the worker and discards unsaved variables.

## 1.0.3 release gate

See `docs/RELEASE-AUDIT-1.0.3.md`. Run `npm test`, both browser suites, and `npx @vscode/vsce package` with the actual repository metadata. Do not publish the locally assembled VSIX as an officially validated package. The Windows 1.0.2 report is historical evidence only.
