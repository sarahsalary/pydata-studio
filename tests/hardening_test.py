"""Regression tests for the 2.3.2 file, numeric and input hardening."""
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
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
        ok('run', code='''import numpy as np, pandas as pd
small_int = np.array([100, -100], dtype=np.int8)
complex_data = (np.arange(24).reshape(2, 3, 4) + 2j).transpose(1, 0, 2)
large = np.arange(200000, dtype=float)[::-1]
scaled = np.concatenate([np.zeros(100000), np.full(100000, 1e308), np.full(100000, -1e308)])
extreme = np.array([-1e308, 1e308])
long_strings = np.array(['one', 'two'], dtype='U20')
text_data = pd.DataFrame({'=1+1': ['=2+2', '#N/A', 'ordinary']})
invalid_xlsx = pd.DataFrame({'valid': [1], 'tz': [pd.Timestamp('2026-01-01', tz='UTC')]})
''')
        # Narrow integer multiplication must not wrap before plotting.
        surface = ok('plot', name='small_int', other='small_int', mode='surface')['plot']
        assert surface['traces'][0]['z'] == [[10000, -10000], [-10000, 10000]], surface
        compile(surface['code'], '<matplotlib>', 'exec')
        # Direct layer indexing preserves C-order layer mapping even on transposed arrays.
        heatmap = ok('plot', name='complex_data', mode='heatmap', layer=1)['plot']
        expected = np.abs((np.arange(24).reshape(2, 3, 4) + 2j).transpose(1, 0, 2)[1])
        assert np.allclose(heatmap['traces'][0]['z'], expected)
        compile(heatmap['code'], '<matplotlib>', 'exec')
        hist = ok('plot', name='complex_data', mode='hist')['plot']
        assert sum(hist['traces'][0]['y']) == 24
        compile(hist['code'], '<matplotlib>', 'exec')
        # Extreme finite values and large strided arrays get bounded stable summaries.
        extreme = ok('stats', name='extreme')['stats']
        assert float(extreme['mean']) == 0 and np.isclose(float(extreme['std']), 1e308)
        stats = ok('stats', name='large')['stats']
        assert float(stats['mean']) == 99999.5 and np.isclose(float(stats['std']), np.std(np.arange(200000)))
        scaled = ok('stats', name='scaled')['stats']
        assert abs(float(scaled['mean'])) < 1e294 and np.isclose(float(scaled['std']), 1e308 * np.sqrt(2 / 3))
        page = ok('page', name='long_strings')['page']
        bad = ask('paste', name='long_strings', row=0, col=0, l=0,
                  version=page['version'], cells=[['new'], [42]])
        assert 'error' in bad and ok('page', name='long_strings')['page']['data'] == [['one'], ['two']]
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            if importlib.util.find_spec('openpyxl'):
                from openpyxl import load_workbook
                file = folder / 'export.xlsx'
                ok('export', name='text_data', path=str(file))
                book = load_workbook(file, data_only=False)
                try:
                    sheet = book.active
                    for coordinate, expected in [('A1', '=1+1'), ('A2', '=2+2'), ('A3', '#N/A')]:
                        assert sheet[coordinate].value == expected and sheet[coordinate].data_type == 's'
                finally:
                    book.close()
                before = file.read_bytes()
                # pandas rejects time-zone-aware timestamps after opening the writer.
                assert 'error' in ask('export', name='invalid_xlsx', path=str(file))
                assert file.read_bytes() == before and list(folder.iterdir()) == [file]
            # Reject invalid metadata and names before committing any variables.
            file = folder / 'malformed.npz'
            np.savez(file, valid=np.array([1]), __pyws_scalars__=np.array(1))
            assert 'error' in ask('load', path=str(file))
            assert 'valid' not in {x['name'] for x in ok('list')['items']}
            np.savez(file, valid=np.array([1]), **{'bad/name': np.array([2])})
            assert 'error' in ask('load', path=str(file))
            assert 'valid' not in {x['name'] for x in ok('list')['items']}
            header = io.BytesIO()
            np.lib.format.write_array_header_1_0(header, {'descr': '<U0', 'fortran_order': False, 'shape': (2**32,)})
            with zipfile.ZipFile(file, 'w') as archive:
                archive.writestr('huge.npy', header.getvalue())
            assert 'error' in ask('load', path=str(file))
            assert 'huge' not in {x['name'] for x in ok('list')['items']}
        print('File atomicity, spreadsheet text, numeric stability and input regressions passed')
    finally:
        worker.stdin.close()
        worker.wait(timeout=10)
        assert worker.returncode == 0
