"""Bounded scientific inspection and transforms. No eval or network access."""
import itertools
import math
import sys
import time
import importlib.util

MAX_SAMPLE = 100_000


def finite_number(v):
    """Convert numeric values to strict JSON-compatible numbers or null."""
    n = float(v)
    return n if math.isfinite(n) else None


def sample(a, limit=MAX_SAMPLE):
    """Take a bounded, evenly strided sample from a NumPy array."""
    import numpy as np
    # flat slicing avoids copying a full non-contiguous array.
    return np.asarray(a.flat[::max(1, (a.size + limit - 1) // limit)])


def numeric(a):
    """Require a numeric or boolean NumPy representation for scientific analysis."""
    import numpy as np
    a = np.asarray(a)
    if a.dtype.kind not in 'biufc':
        raise ValueError('Select numeric data')
    return a


def profile(features, name):
    """Summarize bounded samples and report how many rows and columns were inspected."""
    import numpy as np
    v = features.get(name)
    t = features.kind(v)
    columns = []
    if t in ('frame', 'polars'):
        count = v.shape[0]
        step = max(1, (count + MAX_SAMPLE - 1) // MAX_SAMPLE)
        frame = features.frame(v if t == 'frame' else v.slice(0, min(count, MAX_SAMPLE))) if t != 'frame' else v
        if t == 'polars':
            count = v.shape[0]
            step = 1
        f = frame.iloc[::step, :32]
        for i in range(f.shape[1]):
            col = f.iloc[:, i]
            missing = int(col.isna().sum())
            d = dict(name=str(col.name), dtype=str(col.dtype), sampled=len(col), missing=missing)
            if getattr(col.dtype,'kind','O') in 'biufc':
                d.update(summary(col.to_numpy(dtype=complex if col.dtype.kind=='c' else float, na_value=np.nan)))
                d['missing'] = missing
            columns.append(d)
        return dict(kind=t, name=name, totalRows=count, sampledRows=len(f), totalColumns=v.shape[1], columns=columns)
    a = numeric(features.array(v)); s = sample(a)
    return dict(kind=t, name=name, totalRows=int(a.size), sampledRows=int(s.size), totalColumns=1,
                columns=[dict(name=name, dtype=str(a.dtype), sampled=int(s.size), **summary(s))])


def summary(a):
    """Compute finite statistics, missing counts, IQR outliers and histogram bins."""
    import numpy as np
    a = np.abs(a.astype(np.result_type(a.dtype, np.complex128), copy=False)) if np.iscomplexobj(a) else a
    a = a.astype(float, copy=False)
    missing = int(np.isnan(a).sum()); infinite = int(np.isinf(a).sum()); f = a[np.isfinite(a)]
    result = dict(missing=missing, infinite=infinite, finite=int(f.size))
    if not f.size: return result
    with np.errstate(all='ignore'):
        # Work in a normalized range so interpolation, variance and IQR fences
        # remain meaningful even when the data spans nearly the full float range.
        scale = max(abs(f.min()), abs(f.max()))
        normalized = f / scale if scale else f
        q1, median, q3 = np.percentile(normalized, [25, 50, 75])
        iqr = q3 - q1
        result.update(min=finite_number(f.min()), max=finite_number(f.max()),
                      mean=finite_number(np.clip(normalized.mean(), -1, 1) * scale),
                      std=finite_number(min(1., normalized.std()) * scale),
                      median=finite_number(median * scale), q1=finite_number(q1 * scale),
                      q3=finite_number(q3 * scale),
                      outliers=int(((normalized < q1 - 1.5 * iqr) | (normalized > q3 + 1.5 * iqr)).sum()))
        try:
            h, edges = np.histogram(f, bins=20)
            if np.isfinite(edges).all() and (np.diff(edges) > 0).all():
                result['histogram'] = dict(counts=h.tolist(), edges=edges.tolist())
        except (ValueError, OverflowError, IndexError):
            pass
    return result


def correlation(features, name):
    """Calculate pairwise Pearson correlations for up to 32 numeric columns."""
    import numpy as np
    import pandas as pd
    v = features.get(name); t = features.kind(v)
    if t == 'frame':
        f = v.iloc[::max(1, (len(v)+MAX_SAMPLE-1)//MAX_SAMPLE), :32].select_dtypes(include=['number','bool'])
    elif t == 'polars':
        f = features.frame(v.slice(0, MAX_SAMPLE)).iloc[:, :32].select_dtypes(include=['number','bool'])
    else:
        a = numeric(features.array(v))
        if a.ndim != 2: raise ValueError('Correlation requires a 2D array or DataFrame (columns are variables)')
        f = pd.DataFrame(a[::max(1,(a.shape[0]+MAX_SAMPLE-1)//MAX_SAMPLE), :32])
    if f.shape[1] < 2: raise ValueError('Select at least two numeric columns among the first 32')
    # Complex correlations are intentionally magnitude-based, like the plot preview.
    f = f.apply(lambda c: c.abs() if c.dtype.kind=='c' else c)
    c = f.replace([np.inf,-np.inf],np.nan).corr(min_periods=2).to_numpy()
    return dict(labels=[str(x) for x in f.columns], values=[[finite_number(x) for x in row] for row in c], sampledRows=len(f))


def diff(features,q):
    """Compare equal-shaped arrays in bounded chunks and return a small visual preview."""
    import numpy as np
    a=numeric(features.array(features.get(q['name'])))
    other=q.get('other'); checkpoint=q.get('checkpointId')
    if checkpoint is not None:
        for meta,v in features.checkpoints:
            if meta['id']==checkpoint:
                other=meta['name']+' · checkpoint #'+str(checkpoint); b=numeric(features.array(v)); break
        else: raise ValueError('Checkpoint expired')
    else: b=numeric(features.array(features.get(other)))
    if a.shape != b.shape: raise ValueError('Diff requires identical shapes; got %s and %s' % (a.shape,b.shape))
    # Index-wise comparison, bounded chunks; preview is a slice of the last two axes.
    tol=float(q.get('tolerance',0));
    if not math.isfinite(tol) or tol<0: raise ValueError('Tolerance must be finite and nonnegative')
    changed=0; max_delta=None
    def compare(x,y):
        with np.errstate(all='ignore'):
            if x.dtype.kind in 'biu' and y.dtype.kind in 'biu':
                exact=np.abs(x.astype(object)-y.astype(object)); same=(exact==0)
                if tol: same |= exact<=tol
                delta=np.asarray(exact,dtype=float)
            else:
                same=(x==y)|(np.isnan(x)&np.isnan(y)); dtype=np.result_type(x.dtype,y.dtype,np.float64); delta=np.abs(x.astype(dtype)-y.astype(dtype))
                if tol: same |= delta<=tol
        return same,delta
    for start in range(0,a.size,MAX_SAMPLE):
        x=a.flat[start:start+MAX_SAMPLE]; y=b.flat[start:start+MAX_SAMPLE]
        same,delta=compare(x,y); changed+=int((~same).sum()); f=delta[np.isfinite(delta)]
        if f.size:
            m=finite_number(f.max())
            if m is not None: max_delta=m if max_delta is None else max(max_delta,m)
    layer=int(q.get('layer',0)); r=max(0,int(q.get('row',0))); c=max(0,int(q.get('col',0)))
    def matrix(x):
        if x.ndim>2:
            if not 0<=layer<math.prod(x.shape[:-2]): raise ValueError('Layer out of range')
            x=x[np.unravel_index(layer,x.shape[:-2])]
        return x.reshape(-1,1) if x.ndim<2 else x
    x,y=matrix(a),matrix(b); x=x[r:r+40,c:c+20]; y=y[r:r+40,c:c+20]
    same,delta=compare(x,y)
    return dict(name=q['name'],other=other,shape=list(a.shape),total=int(a.size),changed=changed,maxFiniteDelta=max_delta,row=r,col=c,layer=layer,rows=[[dict(a=str(x[i,j]),b=str(y[i,j]),changed=bool(not same[i,j]),delta=finite_number(delta[i,j])) for j in range(x.shape[1])] for i in range(x.shape[0])])


def tree(value, depth=4, budget=None, seen=None):
    """Build a depth- and node-limited object tree with cycle detection."""
    if budget is None: budget=[500]
    if seen is None: seen=set()
    budget[0]-=1
    t=type(value); result={'type':t.__name__}
    if t in (str,int,float,bool,complex,type(None)):
        result['value']=repr(value)[:300]; return result
    if id(value) in seen: return dict(result,value='<cycle>')
    if not depth or budget[0]<=0: return dict(result,value='<expand limit>')
    if t is dict: pairs=value.items()
    elif t in (list,tuple): pairs=enumerate(value)
    else:
        # Never evaluate properties or arbitrary __repr__ methods.
        try: d=object.__getattribute__(value,'__dict__')
        except (AttributeError,TypeError): return result
        if type(d) is not dict: return result
        pairs=d.items()
    seen.add(id(value)); children=[]
    for key,v in itertools.islice(pairs,50):
        if budget[0]<=0: break
        label=str(key)[:100] if type(key) in (str,int,float,bool) else '<'+type(key).__name__+'>'
        children.append(dict(name=label,**tree(v,depth-1,budget,seen)))
    seen.remove(id(value)); result['children']=children
    return result


def transform(features,q):
    """Create a new result from a supported signal or correlation operation."""
    import numpy as np
    op=q['action']; arg=q.get('arg','')
    if op=='correlation':
        result=np.asarray(correlation(features,q['name'])['values'],dtype=float)
    else:
        a=numeric(features.array(features.get(q['name'])))
        if a.ndim!=1 or not a.size: raise ValueError('Select a nonempty 1D signal')
        if not np.isfinite(a).all(): raise ValueError('Signal contains NaN or infinity')
        if op=='fft':
            rate=float(arg)
            if not math.isfinite(rate) or rate<=0: raise ValueError('Sampling rate must be positive')
            if np.iscomplexobj(a):
                f=np.fft.fftshift(np.fft.fftfreq(a.size,1/rate)); amp=np.abs(np.fft.fftshift(np.fft.fft(a)))/a.size
            else:
                f=np.fft.rfftfreq(a.size,1/rate); amp=np.abs(np.fft.rfft(a))/a.size; amp[1:]*=2
                if a.size%2==0 and a.size>1: amp[-1]/=2
            import pandas as pd
            result=pd.DataFrame({'frequency_hz':f,'amplitude':amp})
        elif op=='moving_average':
            window=int(arg)
            if not 1<=window<=a.size: raise ValueError('Window must be between 1 and signal length')
            c=np.concatenate(([0],np.cumsum(a,dtype=complex if np.iscomplexobj(a) else float))); result=(c[window:]-c[:-window])/window
        elif op=='detrend':
            from scipy.signal import detrend
            result=detrend(a)
        else: raise ValueError('Unknown signal action')
    features.target(q['target'],result,q.get('replace',False))


def diagnostics():
    """Report interpreter metadata and optional package availability without installing anything."""
    import os
    packages={}
    for name in ('numpy','pandas','scipy','openpyxl','matplotlib','torch','tensorflow','polars','psutil','jupyter_client'):
        try: packages[name]=importlib.util.find_spec(name) is not None
        except (ValueError,ImportError): packages[name]=False
    rss=None
    if packages['psutil']:
        try:
            import psutil
            rss=psutil.Process().memory_info().rss
        except Exception: pass
    return dict(executable=sys.executable,python=sys.version.split()[0],pid=os.getpid(),rss=rss,packages=packages)
