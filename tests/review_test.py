"""Regression tests for the 2.3.3 discovery and numerical/file review."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
assert manifest['name'] == 'pydata-studio'
assert manifest['publisher'] == 'sarah-salary'
assert manifest['displayName'].startswith('PyData Studio')
assert 1 <= len(manifest['keywords']) <= 30
assert len(set(manifest['keywords'])) == len(manifest['keywords'])
assert {'variable explorer', 'data viewer', 'dataframe viewer', 'numpy', 'pandas'}.issubset(manifest['keywords'])

with subprocess.Popen([sys.executable, '-u', str(ROOT / 'kernel.py')],
                      stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                      text=True, encoding='utf-8') as worker:
    def ask(op, **kwargs):
        worker.stdin.write(json.dumps(dict(op=op, **kwargs)) + '\n')
        worker.stdin.flush()
        line = worker.stdout.readline()
        assert line, f'Worker exited during {op}'
        return json.loads(line)

    def ok(op, **kwargs):
        result = ask(op, **kwargs)
        assert 'error' not in result, result
        return result

    try:
        ok('run', code='''import numpy as np
import pandas as pd
uniform = np.full(20000, 1e20, dtype=np.float32)
extreme = np.array([-1e308, 1e308])
complex64_data = np.array([3e38 + 3e38j], dtype=np.complex64)
A = np.arange(24).reshape(4, 6)
wide = np.zeros(2, dtype='U100000')
frame = pd.DataFrame({'a':[1, 2], 'b':[3, 4]})
''')
        # Narrow float accumulation must not invent a nonzero variance.
        summary = ok('stats', name='uniform')['stats']
        assert float(summary['std']) == 0, summary
        assert np.isclose(float(summary['mean']), float(np.float32(1e20)), rtol=1e-12)
        report = ok('profile', name='extreme')['report']['columns'][0]
        assert report['mean'] == 0 and report['std'] == 1e308 and report['median'] == 0, report
        assert np.isclose(report['q1'], -5e307) and np.isclose(report['q3'], 5e307)
        complex_summary = ok('stats', name='complex64_data')['stats']
        assert np.isclose(float(complex_summary['mean']), np.sqrt(2) * float(np.float32(3e38)))
        # Preserve the legacy page metadata contract while allowing the host to skip it.
        full = ok('page', name='A')['page']
        lean = ok('page', name='A', details=False)['page']
        assert 'mean' in full and 'fingerprint' in full
        assert 'mean' not in lean and 'fingerprint' not in lean
        assert full['data'] == lean['data'] and full['version'] == lean['version']
        wide = next(x for x in ok('list')['items'] if x['name'] == 'wide')
        assert 'fingerprint' not in wide
        for coord in [0.5, True]:
            bad = ask('paste', name='A', row=coord, col=0, l=0,
                      version=lean['version'], cells=[['12']])
            assert 'error' in bad
            assert ok('page', name='A')['page']['data'][0][0] == '0'
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            # Invalid scalar metadata must fail atomically, not silently change type.
            for names in [['missing'], ['arr'], ['scalar', 'scalar']]:
                file = folder / 'bad.npz'
                np.savez(file, arr=np.array([1]), scalar=np.array(2),
                         __pyws_scalars__=np.asarray(names, dtype='U'))
                assert 'error' in ask('load', path=str(file))
                assert 'arr' not in {x['name'] for x in ok('list')['items']}
            # Exercise each single-handle import path, including real round trips.
            csv = folder / 'table.csv'
            ok('export', name='frame', path=str(csv))
            ok('import', path=str(csv), target='from_csv')
            assert ok('page', name='from_csv')['page']['data'] == [['1', '3'], ['2', '4']]
            if importlib.util.find_spec('openpyxl'):
                xlsx = folder / 'table.xlsx'
                ok('export', name='frame', path=str(xlsx))
                ok('import', path=str(xlsx), target='from_xlsx')
                assert ok('page', name='from_xlsx')['page']['data'] == [['1', '3'], ['2', '4']]
            if importlib.util.find_spec('scipy'):
                mat = folder / 'data.mat'
                ok('export', name='A', path=str(mat))
                ok('import', path=str(mat))
                assert ok('page', name='A_1')['page']['data'] == full['data']
        print('Discovery metadata, stable summaries, bounded grid metadata and import regressions passed')
    finally:
        worker.stdin.close()
        worker.wait(timeout=10)
        assert worker.returncode == 0
