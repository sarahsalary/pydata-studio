# Release security status

Local review: no npm runtime or development dependencies declared. Bundled Plotly.js identifies itself as 3.3.1 and includes an MIT license. Its registry provenance and known vulnerabilities have not been verified online. Python dependencies are supplied by the selected user environment. Local pip check reported an unrelated MoviePy/Pillow version conflict; this is not a Windows result or vulnerability scan.

Reviewed controls: workspace trust checks before worker creation and requests; Python subprocess launched without a shell; NPZ array serialization and reading use allow_pickle=False; AI and auto-run default off; optional AI sends variable metadata after confirmation, uses SecretStorage and opens generated code for review rather than executing it. These are targeted source observations, not a comprehensive penetration test. Python code execution is intentional and is not sandboxed. Untrusted data files and resource exhaustion remain risk areas.

Local full self-test, identity smoke test, reminder policy and audit regression passed. Windows 1.0.3 report is included as historical evidence. Executable source is unchanged in this metadata release. Official VSCE unavailable: npm registry DNS EAI_AGAIN. pip-audit unavailable. Online vulnerability and license review, actual repository URL, official packaging and desktop smoke test remain release gates. Do not publish the locally assembled VSIX as an officially validated artifact.

Run release-gate.ps1 with the actual GitHub repository URL and selected Python interpreter after pushing the documentation assets. The script stops on failed checks, compares bundled Plotly against registry bytes, and does not publish. It has not been executed on Windows here.
