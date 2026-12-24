"""Prepare and inspect a platform-specific preview; never publish it."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('stage', type=Path)
p.add_argument('output', type=Path)
p.add_argument('npm_tools', type=Path)
a = p.parse_args()
stage, out, tools = (x.resolve() for x in (a.stage, a.output, a.npm_tools))
out.mkdir(parents=True, exist_ok=True)
def node(script, *args):
    subprocess.run(['node', str(script), *map(str,args)], cwd=stage, check=True)
# Preserve module boundaries and webview CSP; no source maps.
js = list(stage.glob('*.js')) + [f for f in (stage/'media').glob('*.js') if f.name != 'plotly.min.js']
for f in js:
    tmp = f.with_suffix('.min.tmp.js')
    subprocess.run(['node', '-e', 'require(process.argv[1]).buildSync({entryPoints:[process.argv[2]],outfile:process.argv[3],minify:true,keepNames:true,legalComments:"inline"})', str(tools/'node_modules/esbuild'), str(f), str(tmp)], cwd=stage, check=True)
    tmp.replace(f)
for test in ('host','cells_test','integrations_test','sessions_test','appearance_test','transport_test','review_host_test','recovery_host_test','reminder_test'):
    node(stage/'tests'/f'{test}.js')
manifest = json.loads((stage/'package.json').read_text(encoding='utf-8-sig'))
manifest['version'] = '1.0.6'
(stage/'package.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
with (stage/'.vscodeignore').open('a',encoding='utf-8') as f:
    f.write('\ntools/**\n'+'native-validation.json\n**/*.map\n**/*.c\n**/*.cpp\n**/*.pyx\n')
platform = subprocess.check_output(['node','-p','process.platform+"-"+process.arch'],text=True).strip()
target = {'win32-x64':'win32-x64','linux-x64':'linux-x64','darwin-arm64':'darwin-arm64','darwin-x64':'darwin-x64'}.get(platform)
if not target: raise SystemExit('Unsupported preview platform: '+platform)
name = f'PyData-Studio-Native-Preview-{target}-cp311.vsix'
vsix = out/name
node(tools/'node_modules/@vscode/vsce/vsce', 'package','--target',target,'--out',vsix)
with zipfile.ZipFile(vsix) as z:
    assert z.testzip() is None
    names = set(z.namelist())
    for mod in ('kernel','advanced','workspace_features'):
        assert any(n.startswith('extension/'+mod+'.') and n.endswith(('.pyd','.so')) for n in names), mod
    assert not {'extension/advanced.py','extension/workspace_features.py'} & names
    assert z.read('extension/kernel.py') == (stage/'kernel.py').read_bytes()
    assert not any(n.startswith(('extension/tests/','extension/tools/')) or n.endswith(('.map','.pyx','.c','.cpp')) for n in names)
    assert z.read('extension/media/plotly.min.js') == (stage/'media/plotly.min.js').read_bytes()
    assert json.loads(z.read('extension/package.json'))['version']=='1.0.6'
(out/'SHA256SUMS.txt').write_text(hashlib.sha256(vsix.read_bytes()).hexdigest()+'  '+name+'\n',encoding='ascii')
print('Preview archive verified; not approved for publication.')
