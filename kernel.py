"""Private persistent interpreter; JSON-lines protocol compatible with 2.0."""
import ast
import contextlib
import copy
import io
import json
import keyword
import math
import os
import sys
import traceback
import types
import warnings
import time
import hashlib
import queue
import signal
import threading
import _thread
import advanced
from workspace_features import Features, valid_name

scope = {'__name__': '__main__', '__builtins__': __builtins__}
history = []
version = 0
executions = []


class BoundedOutput(io.TextIOBase):
    """Keep the most recent console text without retaining unlimited output."""

    def __init__(self, limit=100_000):
        super().__init__()
        self.limit = limit
        self.text = ''
        self.live = '--serial-worker' in sys.argv

    @property
    def encoding(self):
        return "utf-8"

    def writable(self):
        return True

    def write(self, text):
        # Slice the incoming chunk first so a large print never creates a second
        # unbounded copy inside the capture buffer.
        self.text = (self.text + text[-self.limit:])[-self.limit:]
        return len(text)

    def flush(self):
        # Explicit user flushes expose progress even before the request completes.
        if self.live and self.text and sys.stderr is not None:
            sys.stderr.write(self.text); sys.stderr.flush(); self.text = ''

    def getvalue(self):
        return self.text


def kind(v):
    """Identify supported types without importing optional scientific libraries."""
    np, pd = sys.modules.get('numpy'), sys.modules.get('pandas')
    if np and isinstance(v, np.ndarray): return 'array'
    if pd and isinstance(v, pd.DataFrame): return 'frame'
    if type(v) in (str, int, float, bool, complex): return 'scalar'
    if type(v) in (list, tuple, dict): return type(v).__name__
    torch = sys.modules.get('torch')
    if torch and isinstance(v, torch.Tensor): return 'torch'
    tf = sys.modules.get('tensorflow')
    if tf and isinstance(v, (tf.Tensor, tf.Variable)): return 'tensorflow'
    pl = sys.modules.get('polars')
    if pl and isinstance(v, pl.DataFrame): return 'polars'
    return 'other'


def stats(v):
    """Compute finite numeric summaries; complex numbers are summarized by magnitude."""
    import numpy as np
    t = kind(v)
    if t == 'frame':
        v = v.select_dtypes(include='number')
        if not v.shape[1]: return {}
        v = v.to_numpy(dtype=complex if any(getattr(d, 'kind', '') == 'c' for d in v.dtypes) else float, na_value=np.nan)
    elif t == 'polars': v = v.select([c for c, d in v.schema.items() if d.is_numeric()]).to_numpy()
    elif t == 'torch': v = v.detach().cpu().numpy()
    elif t == 'tensorflow': v = v.numpy()
    a = np.asarray(v)
    if a.dtype.kind not in 'biufc' or not a.size:
        return {}
    if a.size <= 100000:
        with np.errstate(all='ignore'):
            finite = np.abs(a.astype(np.result_type(a.dtype, np.complex128), copy=False)) if a.dtype.kind == 'c' else a
            finite = finite[np.isfinite(finite)]
            if not finite.size:
                return {}
            # Accumulate narrow floats in at least float64 to avoid spurious variance.
            work = np.result_type(finite.dtype, np.float64)
            mean, std = np.mean(finite, dtype=work), np.std(finite, dtype=work)
            if np.isfinite(mean) and np.isfinite(std):
                return dict(min=str(np.min(finite)), max=str(np.max(finite)), mean=str(mean), std=str(std))
    # Use bounded, storage-order chunks for large/strided arrays. Rescale the
    # running moments whenever a larger magnitude arrives, avoiding a second pass.
    work = np.result_type(a.real.dtype, np.float64)
    lo = hi = None
    count, scale, mean, m2 = 0, work.type(0), work.type(0), work.type(0)
    with np.errstate(all='ignore'):
        for part in np.nditer(a, flags=['external_loop', 'buffered', 'zerosize_ok'],
                              op_flags=['readonly'], order='K', buffersize=100000):
            if np.iscomplexobj(part):
                part = np.abs(part.astype(np.result_type(part.dtype, np.complex128), copy=False))
            part = part[np.isfinite(part)]
            if not part.size:
                continue
            lower, upper = part.min(), part.max()
            lo = lower if lo is None else min(lo, lower)
            hi = upper if hi is None else max(hi, upper)
            next_scale = max(abs(work.type(lo)), abs(work.type(hi)))
            if next_scale > scale:
                ratio = scale / next_scale
                mean *= ratio
                m2 *= ratio * ratio
                scale = next_scale
            n = part.size
            total = count + n
            if scale:
                x = part.astype(work, copy=False) / scale
                center = x.mean()
                delta = center - mean
                m2 += x.var() * n + delta * delta * (count / total) * n
                mean += delta * (n / total)
            count = total
    if lo is None:
        return {}
    if scale == 0:
        return dict(min=str(lo), max=str(hi), mean='0.0', std='0.0')
    # The normalized values are in [-1, 1]; clamp only rounding overshoot.
    mean = np.clip(mean, -1, 1) * scale
    std = min(work.type(1), np.sqrt(max(work.type(0), m2 / count))) * scale
    return dict(min=str(lo), max=str(hi), mean=str(mean), std=str(std))


def info(k, v, details=True):
    """Build lightweight sidebar metadata and a bounded change fingerprint."""
    t = kind(v)
    shape, dtype, sample, size = '', type(v).__name__, '', 0
    if t == 'array':
        shape, dtype, size = str(v.shape), str(v.dtype), int(v.nbytes)
        sample = ', '.join(str(x)[:35] for x in v.flat[:4]) + (' …' if v.size > 4 else '')
    elif t in ('frame', 'polars'):
        shape = str(v.shape)
        size = int(v.memory_usage().sum()) if t == 'frame' else int(v.estimated_size())
        sample = ', '.join(str(x)[:24] for x in v.columns[:4])
    elif t == 'scalar':
        size, sample = sys.getsizeof(v), str(v)[:90]
    elif t in ('list', 'tuple', 'dict'):
        shape, size = str(len(v)), sys.getsizeof(v)
        sample = ', '.join(str(x)[:24] for x in __import__('itertools').islice(v, 4))
    elif type(v) in (set, bytes):
        shape = str(len(v))
    elif t in ('torch', 'tensorflow'):
        shape, dtype = str(tuple(v.shape)), str(v.dtype)
        try: size = int(v.numel() * v.element_size()) if t == 'torch' else math.prod(v.shape) * v.dtype.size
        except (TypeError, ValueError): pass
    entry = dict(name=k, kind=t, shape=shape, dtype=dtype, preview=sample, size=int(size))
    # Best-effort bounded change fingerprint, not a full scan for large arrays.
    if details and t == 'array' and v.dtype.kind in 'biufcUS':
        with contextlib.suppress(Exception):
            # A single fixed-width string may occupy megabytes. Bound the total sample bytes.
            count = max(1, min(4096, 262144 // max(1, v.dtype.itemsize)))
            stride = max(1, (v.size + count - 1) // count)
            if v.dtype.itemsize <= 262144:
                part = v.flat[::stride]
                entry['fingerprint'] = hashlib.blake2b(part.tobytes(), digest_size=12).hexdigest()
    elif details and t == 'frame':
        with contextlib.suppress(Exception):
            import pandas as pd
            part=v.iloc[::max(1,(len(v)+255)//256),:16]; entry['fingerprint']=hashlib.blake2b(pd.util.hash_pandas_object(part,index=True).values.tobytes(),digest_size=12).hexdigest()
    if details and ((t == 'array' and v.size <= 50000) or (t == 'scalar' and type(v) != str and 'numpy' in sys.modules)):
        with contextlib.suppress(Exception): entry.update(stats(v))
    return entry


def listing():
    """Return user variables only, skipping modules, callables and internal names."""
    out = []
    for k, v in list(scope.items()):
        if not valid_name(k) or callable(v) or isinstance(v, types.ModuleType): continue
        try: out.append(info(k, v))
        except Exception: pass
    return sorted(out, key=lambda a: a['name'].lower())


def execute(source, path=None, offset=0, interactive=None):
    """Execute source in the persistent namespace and preserve traceback line numbers."""
    history.clear()
    if path:
        scope['__file__'] = path
        folder = os.path.dirname(path)
        if folder and folder not in sys.path: sys.path.insert(0, folder)
    filename = path or '<Workspace>'
    tree = ast.parse('\n' * offset + source, filename)
    expr = tree.body.pop() if (not path if interactive is None else interactive) and tree.body and isinstance(tree.body[-1], ast.Expr) else None
    exec(compile(tree, filename, 'exec'), scope)
    if expr:
        value = eval(compile(ast.Expression(expr.value), filename, 'eval'), scope)
        if value is not None: print(repr(value))


def dimensions(a, t):
    """Map scalars, collections and N-D arrays to rows, columns and flattened layers."""
    if t == 'scalar': return 1, 1, 1
    if t in ('frame', 'polars'): return a.shape[0], a.shape[1], 1
    if t in ('list', 'tuple', 'dict'): return len(a), 1, 1
    if t not in ('array', 'torch', 'tensorflow'): raise ValueError('This type has no grid preview.')
    shape = tuple(a.shape)
    return (shape[-2] if len(shape) >= 2 else math.prod(shape), shape[-1] if len(shape) >= 2 else 1, math.prod(shape[:-2]))


def index(a, t, r, c, l):
    """Translate absolute grid coordinates back to the original Python indexing scheme."""
    if t in ('frame', 'polars'): return r, c
    if t == 'dict': return next(__import__('itertools').islice(a, r, None))
    if t in ('list', 'tuple'): return r
    if t == 'scalar' or len(a.shape) == 0: return ()
    if len(a.shape) == 1: return (r,)
    if len(a.shape) == 2: return r, c
    import numpy as np
    return tuple(map(int, np.unravel_index(l, a.shape[:-2]))) + (r, c)


def read(a, t, i):
    """Read one element using the appropriate library indexing API."""
    if t == 'scalar': return a
    if t == 'frame': return a.iat[i]
    if t == 'polars': return a.item(*i)
    v = a[i]
    if t in ('torch', 'tensorflow'): return v.item() if t == 'torch' else v.numpy().item()
    return v


def dtype_at(a, t, c):
    """Return an editable dtype code or a read-only marker."""
    if t == 'scalar': return {int:'i', float:'f', complex:'c', str:'U', bool:'b'}[type(a)]
    if t == 'frame':
        d = getattr(a.dtypes.iloc[c], 'kind', '')
        return d if d in ('b', 'i', 'u', 'f', 'c') else '-'
    if t in ('list', 'dict'): return 'literal'
    if t == 'array' and a.flags.writeable and a.dtype.kind in 'biufcU': return a.dtype.kind
    return '-'


def convert(a, t, c, s):
    """Validate typed cell text before changing any Python value."""
    k = dtype_at(a, t, c)
    if k == '-': raise ValueError('This column is read-only')
    if k == 'literal':
        if len(s) > 65536: raise ValueError('Literal too long')
        return ast.literal_eval(s)
    if k == 'b':
        v = {'true':True, 'false':False, '1':True, '0':False}.get(s.strip().lower())
        if v is None: raise ValueError('Use True, False, 1 or 0')
    elif k == 'U': v = s
    elif k in 'iu': v = int(s)
    else: v = s.strip()
    if t == 'scalar': return type(a)(v)
    import numpy as np
    d = a.dtypes.iloc[c] if t == 'frame' else a.dtype
    d = np.dtype(getattr(d, 'numpy_dtype', d))
    if k in 'iu' and not np.iinfo(d).min <= v <= np.iinfo(d).max: raise ValueError('Outside integer range')
    if k == 'U' and len(v) > d.itemsize // 4: raise ValueError('String too long')
    with warnings.catch_warnings():
        warnings.simplefilter('error')
        result = d.type(v)
    if k in 'fc' and not np.isfinite(result) and 'inf' not in s.lower() and 'nan' not in s.lower(): raise ValueError('Outside floating point range')
    return result


def put(name, a, t, i, v):
    """Write through to the original object so aliases see the change."""
    if t == 'scalar': scope[name] = v
    elif t == 'frame': a.iat[i] = v
    else: a[i] = v


def display(v, t):
    """Keep literal syntax for editable Python collections."""
    return repr(v) if t in ('list', 'tuple', 'dict') else str(v)


def page(q):
    """Construct a bounded grid window; appearance and formatting belong to the browser."""
    name = q['name']; a = scope[name]; t = kind(a)
    nr, nc, nl = dimensions(a, t)
    r, c, l = [min(max(0, int(q.get(key, 0))), max(n - 1, 0)) for key, n in zip(('r','c','l'), (nr,nc,nl))]
    cols = list(range(c, min(c + 16, nc)))
    rows = list(range(r, min(r + 100, nr))) if nl else []
    if t == 'dict':
        keys = list(__import__('itertools').islice(a, r, r + 100))
        data = [[repr(a[key])[:512]] for key in keys]
        labels = [repr(key)[:100] for key in keys]
    else:
        data = [[display(read(a,t,index(a,t,x,y,l)),t)[:512] for y in cols] for x in rows]
        labels = [str(a.index[x])[:100] if t == 'frame' else str(x) for x in rows]
    headers = [str(a.columns[y])[:100] if t in ('frame','polars') else str(y) for y in cols]
    def numeric_column(y):
        if t == 'frame': return getattr(a.dtypes.iloc[y], 'kind', '') in ('i', 'u', 'f')
        if t == 'array': return a.dtype.kind in 'iuf'
        if t == 'scalar': return type(a) in (int, float)
        if t == 'polars': return a.schema[a.columns[y]].is_numeric()
        if t in ('torch', 'tensorflow'): return any(k in str(a.dtype) for k in ('int', 'float', 'double', 'half'))
        return False
    return dict(**info(name,a,details=q.get('details', True)), r=r,c=c,l=l,nr=nr,nc=nc,nl=nl,headers=headers,labels=labels,numeric=[numeric_column(y) for y in cols],editable=[dtype_at(a,t,y) != '-' for y in cols],data=data,version=version,undo=bool(history))


def paste(q):
    """Validate the entire rectangle first, then apply edits with rollback and one undo record."""
    name = q['name']; a = scope[name]; t = kind(a); cells = q['cells']
    if (not isinstance(cells, list) or not cells or not isinstance(cells[0], list) or not cells[0]
            or len(cells) * len(cells[0]) > 10000
            or any(not isinstance(row, list) or len(row) != len(cells[0]) for row in cells)
            or any(not isinstance(text, str) for row in cells for text in row)):
        raise ValueError('Paste a rectangle of up to 10,000 text cells')
    if sum(len(text) for row in cells for text in row) > 4 * 1024**2:
        raise ValueError('Paste text exceeds the 4 Mi-character limit')
    nr,nc,nl = dimensions(a,t); r,c,l = q['row'],q['col'],q['l']
    if any(type(x) is not int for x in (r,c,l)): raise ValueError('Cell coordinates must be integers')
    if not (0 <= r <= nr-len(cells) and 0 <= c <= nc-len(cells[0]) and 0 <= l < nl): raise ValueError('Paste exceeds array bounds')
    edits = []
    keys = list(__import__('itertools').islice(a, r, r + len(cells))) if t == 'dict' else None
    for y,row in enumerate(cells):
        for x,s in enumerate(row):
            i = keys[y] if keys is not None else index(a,t,r+y,c+x,l)
            edits.append((i,read(a,t,i),convert(a,t,c+x,s)))
    applied = []
    try:
        for i,old,value in edits:
            put(name,a,t,i,value); applied.append((name,t,i,old))
    except Exception:
        for change in reversed(applied): put(change[0],scope[change[0]],*change[1:])
        raise
    history.append(applied); del history[:-50]


features = Features(scope, kind, stats, listing)


def handle(q):
    """Dispatch the JSON protocol and maintain the mutation version used by grid edits."""
    global version
    op = q['op']
    if op == 'profile': return dict(report=advanced.profile(features,q['name']))
    if op == 'correlation': return dict(report=advanced.correlation(features,q['name']))
    if op == 'diff': return dict(report=advanced.diff(features,q))
    if op == 'object': return dict(report=advanced.tree(features.get(q['name'])))
    if op == 'diagnostics': return dict(report=dict(advanced.diagnostics(), executions=executions, variables=listing()))
    if op == 'page': return dict(page=page(q))
    if op == 'stats': return dict(stats=stats(scope[q['name']]),name=q['name'])
    if op == 'run':
        version += 1
        started=time.monotonic(); ok=False
        try:
            execute(q['code'], q.get('path'), q.get('offset',0), q.get('interactive')); ok=True
        finally:
            executions.append(dict(path=q.get('path') or '<console>', line=q.get('offset',0)+1, seconds=round(time.monotonic()-started,4), ok=ok, time=time.strftime('%Y-%m-%d %H:%M:%S')))
            del executions[:-100]
    elif op in ('set','undo','paste'):
        if version != q['version']: raise ValueError('The data has changed. Refresh and retry.')
        if op == 'paste': paste(q)
        elif op == 'set':
            name = q['name']; a = scope[name]; t = kind(a); r,c,l = q['row'],q['col'],q['l']
            if not all(type(x) is int and 0 <= x < n for x,n in zip((r,c,l),dimensions(a,t))): raise IndexError('Invalid cell')
            i = index(a,t,r,c,l); old = read(a,t,i)
            if len(display(old,t)) >= 512 or display(old,t) != q['old']: raise ValueError('Stale or truncated cell')
            put(name,a,t,i,convert(a,t,c,q['value']))
            history.append([(name,t,i,old)]); del history[:-50]
        else:
            if not history: raise ValueError('Nothing to undo')
            for change in reversed(history[-1]): put(change[0],scope[change[0]],*change[1:])
            history.pop()
        version += 1
    elif op == 'operation' and q.get('action') in ('fft','moving_average','detrend','correlation'):
        advanced.transform(features,q); history.clear(); version += 1
    elif op != 'list':
        reply, changed = features.handle(q)
        if changed:
            history.clear(); version += 1
            reply['items'] = listing()
        return reply
    return dict(items=listing())


if __name__ == '__main__':
    # The reader stays available during execution, so Windows can request a
    # cooperative KeyboardInterrupt without terminating the Python process.
    # Reserve a private descriptor for protocol replies. Native libraries and
    # child processes writing to fd 1 are routed to stderr, not JSON stdout.
    # This is protocol isolation, not a sandbox for untrusted Python code.
    incoming = sys.stdin
    wire = os.fdopen(os.dup(sys.stdout.fileno()), 'w', encoding='utf-8', newline='\n')
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())
    sys.stdin = open(os.devnull)
    sys.stdout = sys.stderr
    requests = queue.Queue()
    active = threading.Event()
    def sigint(_signum, _frame):
        if active.is_set(): raise KeyboardInterrupt('Interrupted by PyData Studio')
    signal.signal(signal.SIGINT, sigint)
    def reader():
        """Read requests concurrently so interruption does not wait behind running Python code."""
        try:
            for line in incoming:
                try: q = json.loads(line)
                except ValueError: requests.put(line); continue
                if isinstance(q,dict) and q.get('op')=='interrupt':
                    if active.is_set(): _thread.interrupt_main()
                else: requests.put(line)
        finally: requests.put(None)
    # The extension uses a single-threaded request loop. This avoids concurrent
    # pipe reads during native DLL initialization on Windows. Cancellation is
    # process-level in this mode, so partially imported modules cannot be reused.
    serial = '--serial-worker' in sys.argv
    if not serial:
        threading.Thread(target=reader,daemon=True,name='pydatastudio-input').start()
    while True:
        line = incoming.readline() or None if serial else requests.get()
        if line is None: break
        output=BoundedOutput()
        with contextlib.redirect_stdout(output):
            try:
                q=json.loads(line)
                if q.get('op') in ('run','profile','correlation','diff','plot','operation'): active.set()
                try: reply=handle(q)
                finally: active.clear()
            except BaseException:
                active.clear()
                reply=dict(error=traceback.format_exc(limit=-5),items=listing())
        output.live = False  # Never emit stale output during object finalization.
        reply['output']=output.getvalue()[-100000:]
        # Always deliver a valid response, even if an unexpected library result
        # cannot be represented in strict JSON. Keep the worker alive for retry.
        try:
            encoded = json.dumps(reply, ensure_ascii=True, allow_nan=False)
        except (ValueError, TypeError, OverflowError):
            encoded = json.dumps({'error': 'Result could not be serialized as JSON.',
                                  'output': output.getvalue(), 'items': listing()},
                                 ensure_ascii=True, allow_nan=False)
        wire.write(encoded + '\n')
        wire.flush()
