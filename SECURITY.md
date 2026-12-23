# Security policy

## Reporting

Please use the repository's [Security tab](https://github.com/sarahsalary/pydata-studio/security) to report vulnerabilities privately if private reporting is enabled. Otherwise contact the publisher through the Marketplace publisher profile to request a private reporting channel. Do not post exploit details, credentials or private data in public issues.

## Trust boundary

PyData Studio runs Python code with the privileges of the selected interpreter. It is not a sandbox. Use trusted workspaces, scripts and data, and maintain the security of your Python environment.

## Known dependency advisory (2026-12-23)

The CI Python dependency audit reported Pillow 13.0.0, CVE-2026-137940 ([GHSA-rr9w-vmjp-9cg9](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9)). The supplied audit report lists no fixed version. The reported issue is an integer overflow in ImageMath division/modulo that can terminate the process. Pillow is a transitive Matplotlib dependency and is used directly in development image tests. The inspected 1.0.4 VSIX does not bundle Pillow; no direct ImageMath call was found in the reviewed first-party Python/JavaScript source. Indirect reachability has not been exhaustively established. This is not a claim of non-impact or a fix. Keep Python dependencies updated when a verified fix becomes available.

The supplied Plotly npm audit reported no known vulnerabilities in its audited scope. These checks do not establish absence of vulnerabilities.

## Release status

Official VSCE packaging of 1.0.4 succeeded locally. The Python audit remains failing; the public release gate is retained. A rebuilt package must be inspected and tested before public release. Full desktop integration and security validation remain incomplete.
