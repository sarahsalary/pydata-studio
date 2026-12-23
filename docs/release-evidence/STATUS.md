# Release gate status

Windows validation: 16/16 PASS, Python 3.11.0, sum of reported durations 9.6715 s. The supplied report does not embed an extension version.

Official VSCE: blocked in the build environment by npm registry DNS failure (EAI_AGAIN). The supplied VSIX is a byte-identical copy of the previously tested local package, not an official VSCE build.

Dependency inventory: no npm runtime or development dependencies declared in package.json; bundled Plotly.js 3.3.1 (MIT); Python packages are user-environment dependencies. No live vulnerability clearance has been obtained. The supplied PowerShell script audits the selected Python environment and the Plotly npm distribution and invokes VSCE; it does not establish equivalence of every embedded third-party component or audit VS Code itself. Review findings and licenses before publishing. The script requires network access and may stop at the first failing gate. No publication is performed.

The public display name already contains no version. The manifest version remains 1.0.3. The installer is unchanged to preserve the tested build.
