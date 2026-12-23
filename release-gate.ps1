param([string]$Python = "python", [Parameter(Mandatory=$true)][string]$RepositoryUrl, [string]$Branch = "main")
$ErrorActionPreference = "Stop"
function Check-Exit { if ($LASTEXITCODE -ne 0) { throw "Command failed: $LASTEXITCODE" } }
Set-Location $PSScriptRoot
if ($RepositoryUrl -notmatch '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:\.git)?$') { throw 'Supply the actual GitHub HTTPS repository URL.' }
$base = $RepositoryUrl -replace '\.git$',''
New-Item -ItemType Directory -Force release-output | Out-Null
npm pkg set repository.type=git "repository.url=$RepositoryUrl"
Check-Exit
& $Python -m pip freeze | Set-Content -Encoding utf8 release-output/python-environment.txt
Check-Exit
& $Python -m pip check
Check-Exit
& $Python -m venv release-output/audit-venv
Check-Exit
$auditPython = Join-Path $PWD 'release-output/audit-venv/Scripts/python.exe'
& $auditPython -m pip install pip-audit
Check-Exit
& $auditPython -m pip_audit -r release-output/python-environment.txt --format json --output release-output/python-audit.json
Check-Exit
New-Item -ItemType Directory -Force release-output/plotly-audit | Out-Null
Push-Location release-output/plotly-audit
try {
  '{"name":"plotly-release-audit","version":"1.0.0","private":true,"dependencies":{"plotly.js-dist-min":"3.3.1"}}' | Set-Content -Encoding ascii package.json
  npm install --ignore-scripts
  Check-Exit
  $bundled = (Get-FileHash ../../media/plotly.min.js -Algorithm SHA256).Hash
  $registry = (Get-FileHash node_modules/plotly.js-dist-min/plotly.min.js -Algorithm SHA256).Hash
  if ($bundled -ne $registry) { throw 'Bundled Plotly differs from registry distribution.' }
  npm audit --json | Set-Content -Encoding utf8 ../plotly-audit.json
  Check-Exit
} finally { Pop-Location }
npx --yes @vscode/vsce --version
Check-Exit
npx --yes @vscode/vsce package --baseContentUrl "$base/blob/$Branch/" --baseImagesUrl "$base/raw/$Branch/" --out release-output/PyData-Studio.vsix
Check-Exit
Get-FileHash release-output/PyData-Studio.vsix -Algorithm SHA256 | Format-List
