"""Regression checks added during the 2.3.1 source and safety review."""
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unicodedata
import zipfile

ROOT = Path(__file__).resolve().parents[1]
TEXT_SUFFIXES = {'.py', '.js', '.html', '.css', '.json', '.md', '.txt', '.svg', '.yml', '.yaml'}

# README is the only intentional bilingual project file. Check vendored text too.
for file in ROOT.rglob('*'):
    if not file.is_file() or file.suffix.lower() not in TEXT_SUFFIXES:
        continue
    if file == ROOT / 'README.md' or any(part in ('node_modules', '.git', '.venv', '__pycache__') for part in file.parts):
        continue
    assert not any('ARABIC' in unicodedata.name(ch, '') for ch in file.read_text(encoding='utf-8')), file

with subprocess.Popen([sys.executable, '-u', str(ROOT / 'kernel.py')],
                      stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      text=True, encoding='utf-8') as worker:
    def ask(op, **kwargs):
        worker.stdin.write(json.dumps(dict(op=op, **kwargs)) + '\n')
        worker.stdin.flush()
        line = worker.stdout.readline()
        assert line, f'Worker exited during {op}'
        return json.loads(line)

    try:
        # Console capture is bounded; native stdout must not corrupt JSON framing.
        reply = ask('run', code="import os\nos.write(1, b'native-output\\n')\nprint('x' * 200000 + 'END')")
        assert not reply.get('error'), reply
        assert len(reply['output']) == 100000 and reply['output'].endswith('END\n')
        assert not ask('run', code="import numpy as np\nimport pandas as pd\nD = pd.DataFrame([[2, 1], [1, 3], [3, 0]], columns=['x', 'x'], index=[7, 7, 8])\nA = np.array([-1e308, 1e308])").get('error')

        # Select the second of two identically labeled columns by position.
        result = ask('operation', name='D', action='sort', target='sorted_D',
                     arg=json.dumps({'column': 1, 'ascending': True}))
        assert not result.get('error'), result
        page = ask('page', name='sorted_D')['page']
        assert page['data'] == [['3', '0'], ['2', '1'], ['1', '3']]
        assert page['labels'] == ['8', '7', '7']

        # Nonrepresentable histogram ranges return an error, not invalid JSON.
        result = ask('plot', name='A', mode='hist')
        assert result.get('error') and 'rescale' in result['error'].lower(), result
        assert not ask('list').get('error')

        with tempfile.TemporaryDirectory() as temp:
            # Object arrays must not be deserialized, even inside valid ZIP files.
            import numpy as np
            bad = Path(temp) / 'object.npz'
            np.savez(bad, data=np.array([{'unsafe': True}], dtype=object))
            assert ask('load', path=str(bad)).get('error')
            # A tiny member with a huge declared shape must be rejected before allocation.
            bad = Path(temp) / 'malformed.npz'
            header = io.BytesIO()
            np.lib.format.write_array_header_1_0(header, {'descr': '<f8', 'fortran_order': False, 'shape': (2**30,)})
            with zipfile.ZipFile(bad, 'w') as archive:
                archive.writestr('bad.npy', header.getvalue())
            assert ask('load', path=str(bad)).get('error')
            assert not ask('list').get('error')
    finally:
        worker.stdin.close()
        worker.wait(timeout=10)
        assert worker.returncode == 0

print('Audit regressions and English-source policy passed')
