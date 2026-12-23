"""Verify diagnostic modes, report contracts, and manifest identity."""
import json
import pathlib
import subprocess
import sys
import tempfile
root = pathlib.Path(__file__).resolve().parents[1]
manifest = json.loads((root/'package.json').read_text())
assert manifest['version'] == '1.0.4'
assert manifest['publisher']+'.'+manifest['name'] == 'sarah-salary.pydata-studio'
assert not manifest.get('extensionDependencies')
with tempfile.TemporaryDirectory() as tmp:
    for mode in ('health','benchmark'):
        report = pathlib.Path(tmp)/'report.json'
        subprocess.run([sys.executable,str(root/'self_test.py'),'--mode',mode,'--report',str(report)],check=True,timeout=120)
        result=json.loads(report.read_text())
        assert result['mode']==mode
        if mode=='health':
            assert len(result['results'])==5 and result['requiredFailures']==0
        else:
            assert result['iterations']==5 and result['results']['summary']['median_ms']>=0
print('Release diagnostic contracts passed')
