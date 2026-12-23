"""Data operations, plotting payloads, checkpoints and safe file interchange."""
import ast
import copy
import datetime
import importlib
import keyword
import itertools
import math
import os
import pathlib
import struct
import tempfile
import zipfile
import zlib

LIMIT = 1024 ** 3


def valid_name(name):
    """Accept Python identifiers other than keywords and internal double-underscore names."""
    return isinstance(name,str) and name.isidentifier() and not keyword.iskeyword(name) and not name.startswith('__')


def optional(name):
    """Load an optional dependency only when its feature is requested."""
    try: return importlib.import_module(name)
    except ImportError as e: raise ValueError(f'Install {name} in the selected Python environment.') from e


def checked_zip(path):
    """Enforce limits using the archive directory before decompressing members."""
    with zipfile.ZipFile(path) as z:
        if sum(f.file_size for f in z.infolist()) > LIMIT: raise ValueError('Limit is 1 GiB uncompressed')
        if len(z.infolist()) > 100000: raise ValueError('Too many archive entries')


def check_mat(path):
    """Validate supported MAT v5 records from a path or an already-open file."""
    if hasattr(path, 'read'):
        _check_mat_stream(path)
        path.seek(0)
    else:
        with open(path, 'rb') as stream:
            _check_mat_stream(stream)


def _check_mat_stream(f):
    # MAT v5 compressed records have an 8-byte tag and no alignment padding.
    # Stream decompression before scipy sees them, rejecting oversized streams.
    size = os.fstat(f.fileno()).st_size
    if size > LIMIT: raise ValueError('MAT file exceeds 1 GiB')
    f.seek(0)
    header = f.read(128)
    if header.startswith(b'MATLAB 7.3'): raise ValueError('MATLAB v7.3/HDF5 is not supported by scipy.io')
    if not header.startswith(b'MATLAB 5.0 MAT-file'): raise ValueError('Only MATLAB v5 through v7.2 files are supported')
    endian = {b'IM':'<',b'MI':'>'}.get(header[126:128])
    if not endian: raise ValueError('Invalid MAT header')
    total = 128
    while True:
        tag = f.read(8)
        if not tag: break
        if len(tag) != 8: raise ValueError('Truncated MAT tag')
        typ,n = struct.unpack(endian+'II',tag)
        if typ not in (14,15): raise ValueError('Unsupported MAT record')
        remaining = n
        if typ == 15:
            d = zlib.decompressobj()
            while remaining:
                chunk = f.read(min(remaining,65536))
                if not chunk: raise ValueError('Truncated MAT file')
                remaining -= len(chunk)
                while chunk:
                    data = d.decompress(chunk, min(1024**2, LIMIT-total+1))
                    total += len(data)
                    if total > LIMIT: raise ValueError('Limit is 1 GiB uncompressed')
                    chunk = d.unconsumed_tail
            if not d.eof or d.unused_data: raise ValueError('Invalid compressed MAT data')
        else:
            total += n
            if total > LIMIT: raise ValueError('Limit is 1 GiB uncompressed')
            f.seek(n + (-n % 8),1)
            if f.tell() > size: raise ValueError('Truncated MAT data')

def slice_spec(text):
    """Parse indexing syntax structurally; never evaluate user-supplied expressions."""
    node = ast.parse('x['+text+']',mode='eval').body
    if not isinstance(node,ast.Subscript) or not isinstance(node.value,ast.Name): raise ValueError('Use slice syntax such as :, 1:4')
    def parse(n):
        if isinstance(n,ast.Slice): return slice(*(parse(x) if x is not None else None for x in (n.lower,n.upper,n.step)))
        if isinstance(n,ast.Tuple): return tuple(parse(x) for x in n.elts)
        v = ast.literal_eval(n)
        if v is None or v is Ellipsis or type(v) is int: return v
        raise ValueError('Slice indices must be integers, slices, None or Ellipsis')
    return parse(node.slice)


class Features:
    """Scientific operations share the kernel namespace but do not own process lifetime."""
    def __init__(self, scope, kind, stats, listing):
        self.scope, self.kind, self.stats, self.listing = scope,kind,stats,listing
        self.checkpoints = []
        self.serial = 0

    def get(self,name):
        """Resolve a live variable and fail clearly if it has been removed."""
        if not valid_name(name) or name not in self.scope: raise ValueError('Refresh and select an existing variable')
        return self.scope[name]

    def target(self,name,value,replace=False):
        """Assign a result only when its name and replacement policy are valid."""
        if not valid_name(name) or (name in self.scope and not replace): raise ValueError('Choose an unused Python variable name')
        self.scope[name] = value

    def unique(self,name,pending):
        """Generate a collision-free name for data imported from disk."""
        if not valid_name(name): raise ValueError('Invalid variable name: '+str(name))
        k,i = name,1
        while k in self.scope or k in pending: k=f'{name}_{i}'; i+=1
        return k

    def save(self,path):
        """Write supported arrays and scalars atomically to a pickle-free NPZ file."""
        import numpy as np
        saved,skipped,scalars = {},[],[]
        # Saving does not need sidebar statistics or change fingerprints.
        for n, value in list(self.scope.items()):
            if not valid_name(n) or callable(value) or isinstance(value, __import__('types').ModuleType):
                continue
            t = self.kind(value)
            if t in ('array','scalar'):
                a = np.asarray(self.scope[n])
                if a.dtype.kind in 'biufcU':
                    saved[n] = a
                    if t == 'scalar': scalars.append(n)
                    continue
            skipped.append(n)
        if not saved: raise ValueError('No supported arrays or scalars to save')
        # Reject oversized raw data before opening a temporary output archive.
        if sum(a.nbytes for a in saved.values()) > LIMIT:
            raise ValueError('Limit is 1 GiB uncompressed')
        fd,tmp = tempfile.mkstemp(dir=str(pathlib.Path(path).resolve().parent)); os.close(fd)
        try:
            with zipfile.ZipFile(tmp,'w',compression=zipfile.ZIP_DEFLATED) as z:
                for k,v in list(saved.items())+[('__pyws_scalars__',np.asarray(scalars,dtype='U'))]:
                    with z.open(k+'.npy','w',force_zip64=True) as part: np.save(part,v,allow_pickle=False)
            checked_zip(tmp); os.replace(tmp,path)
        finally:
            if os.path.exists(tmp): os.unlink(tmp)
        return 'Saved '+str(len(saved))+' variables.'+(' Skipped '+', '.join(skipped) if skipped else '')

    def load(self,path):
        """Validate array headers and stage all imported variables before updating the namespace."""
        import numpy as np
        data = {}
        # Validate and read from one open archive; do not reopen a replaceable path.
        with zipfile.ZipFile(path) as archive:
            entries = archive.infolist()
            if len(entries) > 100000 or sum(f.file_size for f in entries) > LIMIT:
                raise ValueError('NPZ archive exceeds size or entry limit')
            if len({f.filename for f in entries}) != len(entries):
                raise ValueError('Duplicate archive members')
            for f in entries:
                name = f.filename[:-4]
                if not f.filename.endswith('.npy') or not (valid_name(name) or name == '__pyws_scalars__'):
                    raise ValueError('Invalid NPZ member name')
                with archive.open(f) as stream:
                    ver = np.lib.format.read_magic(stream)
                    if ver == (1, 0):
                        shape, _, dtype = np.lib.format.read_array_header_1_0(stream)
                    elif ver == (2, 0):
                        shape, _, dtype = np.lib.format.read_array_header_2_0(stream)
                    else:
                        raise ValueError('Unsupported NPY format')
                    # Reject impossible dimensions even for zero-byte dtypes or empty arrays.
                    count = math.prod(shape)
                    if (dtype.kind not in 'biufcU' or (dtype.itemsize == 0 and count != 0) or
                            any(n < 0 or n > LIMIT for n in shape) or count > LIMIT or
                            count * dtype.itemsize != f.file_size - stream.tell()):
                        raise ValueError('Invalid or unsupported NPY payload')
                    if name == '__pyws_scalars__' and (dtype.kind != 'U' or len(shape) != 1 or count > 100000):
                        raise ValueError('Invalid NPZ scalar metadata')
            def read(name):
                with archive.open(name + '.npy') as stream:
                    return np.lib.format.read_array(stream, allow_pickle=False)
            names = [f.filename[:-4] for f in entries]
            scalar_names = read('__pyws_scalars__').tolist() if '__pyws_scalars__' in names else []
            scalars = set(scalar_names)
            if len(scalars) != len(scalar_names) or not scalars.issubset(set(names) - {'__pyws_scalars__'}):
                raise ValueError('Invalid NPZ scalar references')
            for name in names:
                if name == '__pyws_scalars__':
                    continue
                a = read(name)
                if name in scalars and a.ndim != 0:
                    raise ValueError('NPZ scalar metadata references a non-scalar array')
                target = self.unique(name, data)
                data[target] = a.item() if name in scalars and a.ndim == 0 else a
        self.scope.update(data)
        return 'Loaded '+', '.join(data)

    def array(self,v):
        """Convert supported scientific containers to a NumPy representation."""
        import numpy as np
        t=self.kind(v)
        if t=='torch': v=v.detach().cpu().numpy()
        elif t=='tensorflow': v=v.numpy()
        elif t in ('frame','polars'): v=v.to_numpy()
        return np.asarray(v)

    def frame(self,v,layer=0):
        """Create a tabular export view, selecting one layer of an N-D array if needed."""
        import pandas as pd
        import numpy as np
        t=self.kind(v)
        if t=='frame': return v
        if t=='polars': return pd.DataFrame(v.to_dict(as_series=False))
        if t=='dict': return pd.DataFrame({'key':list(v),'value':list(v.values())})
        a=self.array(v)
        if a.ndim > 2:
            if not 0 <= layer < math.prod(a.shape[:-2]):
                raise ValueError('Layer out of range')
            a = a[np.unravel_index(layer, a.shape[:-2])]
        return pd.DataFrame(np.atleast_1d(a))

    def transfer(self,q):
        """Route explicit file import and export requests by extension."""
        import pandas as pd
        path=q['path']; ext=pathlib.Path(path).suffix.lower()
        if q['op']=='import':
            # Preflight and decode from the same open handle. A path replacement
            # between the size/ZIP check and decoding cannot swap the input file.
            with open(path, 'rb') as stream:
                if os.fstat(stream.fileno()).st_size > LIMIT: raise ValueError('File exceeds 1 GiB')
                if ext=='.mat':
                    check_mat(stream); sio=optional('scipy.io'); data={}
                    for k,v in sio.loadmat(stream, appendmat=False, verify_compressed_data_integrity=True).items():
                        if k.startswith('__'): continue
                        data[self.unique(k,data)]=v
                    self.scope.update(data); return 'Loaded '+', '.join(data)
                header=0 if q.get('header',True) else None
                if ext=='.csv': result=pd.read_csv(stream,header=header,compression=None)
                elif ext=='.xlsx':
                    checked_zip(stream); stream.seek(0)
                    optional('openpyxl'); result=pd.read_excel(stream,header=header,sheet_name=q.get('sheet',0),engine='openpyxl')
                else: raise ValueError('Use CSV, XLSX or MAT')
            if q.get('asArray'): result=result.to_numpy()
            self.target(q['target'],result,q.get('replace',False)); return 'Imported '+q['target']
        # Write into the destination directory and replace only after a complete export.
        # A failed encoder must not truncate an existing user's file.
        if ext not in ('.mat', '.json', '.csv', '.xlsx', '.tex', '.md'):
            raise ValueError('Unsupported export format')
        fd, tmp = tempfile.mkstemp(suffix=ext, dir=str(pathlib.Path(path).resolve().parent))
        os.close(fd)
        try:
            self.export_file(q, tmp, ext)
            if ext == '.xlsx':
                checked_zip(tmp)
            elif ext == '.mat':
                check_mat(tmp)
            os.replace(tmp, path)
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)
        return 'Exported ' + q['name']

    def export_file(self, q, path, ext):
        """Encode data to a temporary file; the caller owns the atomic replacement."""
        import pandas as pd
        v = self.get(q['name'])
        layer = int(q.get('layer', 0))
        if ext=='.mat':
            sio=optional('scipy.io'); a=self.array(v)
            if a.dtype.kind=='O': raise ValueError('MAT export requires homogeneous non-object data')
            sio.savemat(path,{q['name']:a},appendmat=False,do_compression=True)
        elif ext=='.json':
            if self.kind(v)=='frame': v.to_json(path,orient='split',force_ascii=False)
            else:
                import json, math
                def convert(x):
                    if hasattr(x,'tolist'): return convert(x.tolist())
                    if isinstance(x,complex): return {'real':convert(x.real),'imag':convert(x.imag)}
                    if isinstance(x,float): return x if math.isfinite(x) else None
                    if isinstance(x,(list,tuple)): return [convert(y) for y in x]
                    if isinstance(x,dict):
                        if not all(isinstance(k,str) for k in x): return {'entries':[[convert(k),convert(y)] for k,y in x.items()]}
                        return {k:convert(y) for k,y in x.items()}
                    if x is None or isinstance(x,(str,int,bool)): return x
                    raise TypeError('Unsupported JSON type: '+type(x).__name__)
                value=convert(v if self.kind(v) in ('dict','list','tuple','scalar') else self.array(v))
                with open(path,'w',encoding='utf-8') as f: json.dump(value,f,ensure_ascii=False,allow_nan=False)
        else:
            df=self.frame(v,layer)
            if ext=='.csv': df.to_csv(path,index=False)
            elif ext == '.xlsx':
                optional('openpyxl')
                with pd.ExcelWriter(path, engine='openpyxl') as writer:
                    df.to_excel(writer, index=False)
                    # The explorer exports values, not executable spreadsheet formulas.
                    # Preserve the exact string (including a leading '=') as text.
                    for sheet in writer.sheets.values():
                        for row in sheet.iter_rows():
                            for cell in row:
                                if cell.data_type in ('f', 'e') and isinstance(cell.value, str):
                                    cell.data_type = 's'
            elif ext=='.tex': optional('jinja2'); df.to_latex(path,index=False,escape=True)
            elif ext=='.md': optional('tabulate'); df.to_markdown(path,index=False)
            else: raise ValueError('Unsupported export format')
        return 'Exported '+q['name']

    def operation(self,q):
        """Perform a structured scientific transform and assign its result to a variable."""
        import numpy as np
        v=self.get(q['name']); op=q['action']; arg=q.get('arg',''); target=q['target']; t=self.kind(v)
        if op=='transpose': result=v.T.copy() if t=='frame' else self.array(v).T.copy()
        elif op in ('filter','sort','dropna','fillna','describe'):
            if t!='frame': raise ValueError('Select a pandas DataFrame')
            if op=='filter':
                # Structured comparison, no pandas query/eval of untrusted text.
                import json,operator
                spec=json.loads(arg); col=v.iloc[:,int(spec['column'])]
                fn={'==':operator.eq,'!=':operator.ne,'>':operator.gt,'>=':operator.ge,'<':operator.lt,'<=':operator.le}[spec['operator']]
                result=v.loc[fn(col,spec['value']).fillna(False)].copy()
            elif op=='sort':
                import json
                spec=json.loads(arg)
                # Sort by positional column even when labels or row indices repeat.
                column = v.iloc[:, int(spec['column'])].reset_index(drop=True)
                order = column.sort_values(ascending=bool(spec['ascending']), kind='stable').index.to_numpy()
                result = v.iloc[order].copy()
            elif op=='dropna': result=v.dropna()
            elif op=='fillna': result=v.fillna(ast.literal_eval(arg))
            else: result=v.describe(include='all')
        elif op=='slice' and t=='frame': result=v.iloc[slice_spec(arg)].copy()
        else:
            a=self.array(v)
            if op=='slice': result=np.array(a[slice_spec(arg)],copy=True)
            elif op=='reshape':
                shape=ast.literal_eval(arg); result=a.reshape(shape).copy()
            elif op=='flatten': result=a.flatten()
            elif op=='replace':
                import json
                pair=json.loads(arg); old,new=pair['old'],pair['new']; result=a.copy()
                if a.dtype.kind not in 'biufcU': raise ValueError('Find/replace requires a numeric, boolean or Unicode array')
                if a.dtype.kind=='U':
                    if len(str(new))>a.dtype.itemsize//4: raise ValueError('Replacement string too long')
                    result[a==str(old)]=str(new)
                else:
                    if a.dtype.kind in 'iu' and (type(new) is not int or not np.iinfo(a.dtype).min<=new<=np.iinfo(a.dtype).max): raise ValueError('Replacement outside integer range')
                    if a.dtype.kind=='b' and type(new) is not bool: raise ValueError('Replacement must be boolean')
                    result[a==old]=new
            else:
                if a.ndim!=2 or a.dtype.kind not in 'biufc': raise ValueError('Select a numeric matrix (2D)')
                if op=='matmul': result=a @ self.array(self.get(arg))
                elif op=='inverse': result=np.linalg.inv(a)
                elif op=='eigenvalues': result=np.linalg.eigvals(a)
                elif op=='norm': result=np.linalg.norm(a).item()
                elif op=='determinant': result=np.linalg.det(a).item()
                else: raise ValueError('Unknown action')
        self.target(target,result,q.get('replace',False))

    def plot(self,q):
        """Build a bounded Plotly payload and corresponding Matplotlib source."""
        import numpy as np
        name=q['name']; v=self.get(name); t=self.kind(v); mode=q.get('mode','line'); layer=int(q.get('layer',0)); axis=q.get('axis','column'); ix=q.get('index')
        expr=name
        if t=='frame' and ix is not None:
            ix=int(ix); expr+=f'.iloc[:, {ix}]' if axis=='column' else f'.iloc[{ix}, :]'; v=v.iloc[:,ix] if axis=='column' else v.iloc[ix,:]
        elif t=='polars' and ix is not None:
            ix=int(ix); expr+=f'.to_numpy()[:, {ix}]' if axis=='column' else f'.to_numpy()[{ix}, :]'; v=v.to_numpy()[:,ix] if axis=='column' else v.to_numpy()[ix,:]
        elif t=='torch': expr+='.detach().cpu().numpy()'
        elif t=='tensorflow': expr+='.numpy()'
        a=self.array(v)
        if a.dtype.kind=='O' and t=='frame':
            import pandas as pd
            if isinstance(v,pd.Series) and pd.api.types.is_numeric_dtype(v.dtype):
                a=v.to_numpy(dtype=complex if v.dtype.kind=='c' else float,na_value=np.nan)
                expr+=f'.to_numpy(dtype={"complex" if v.dtype.kind=="c" else "float"}, na_value=np.nan)'
        if a.dtype.kind not in 'biufc': raise ValueError('Plot requires numeric data; select a numeric column or row')
        code=['import numpy as np','import matplotlib.pyplot as plt',f'a = np.asarray({expr})']
        # Sample before magnitude conversion or flattening; a strided or complex
        # array can be much larger than the bounded plot payload.
        def magnitude(x):
            return np.abs(x) if np.iscomplexobj(x) else x
        # Convert only the bounded plot payload to float and replace nonfinite values.
        def safe(x):
            x=np.asarray(x,dtype=float); return np.where(np.isfinite(x),x,None).tolist()
        title=f'{name} · {mode}'
        if not a.size:
            raise ValueError('No data to plot')
        if mode in ('heatmap','surface'):
            if q.get('other') and mode=='surface':
                other=q['other']; b=self.array(self.get(other))
                if a.ndim!=1 or b.ndim!=1 or not b.size or b.dtype.kind not in 'biufc': raise ValueError('Outer-product surface needs two numeric vectors')
                a = magnitude(a[::max(1,(a.size+199)//200)])
                b = magnitude(b[::max(1,(b.size+199)//200)])
                # Promote before multiplication to prevent narrow-integer wraparound.
                z = np.outer(a.astype(float), b.astype(float))
                x=np.arange(len(b)); y=np.arange(len(a))
                ot=self.kind(self.get(other)); oe=other+('.detach().cpu().numpy()' if ot=='torch' else '.numpy()' if ot=='tensorflow' else '')
                code += [f'b = np.asarray({oe})','a = a[::max(1, (a.size+199)//200)]','b = b[::max(1, (b.size+199)//200)]','if np.iscomplexobj(a): a = np.abs(a)','if np.iscomplexobj(b): b = np.abs(b)','z = np.outer(a.astype(float), b.astype(float))']
            else:
                if a.ndim>2:
                    if not 0 <= layer < math.prod(a.shape[:-2]): raise ValueError('Layer out of range')
                    a = a[np.unravel_index(layer, a.shape[:-2])]
                    code += [f'a = a[np.unravel_index({layer}, a.shape[:-2])]']
                if a.ndim!=2 or not a.size: raise ValueError('Select a nonempty 2D array or a layer of a higher-dimensional array')
                sr=max(1,(a.shape[0]+199)//200); sc=max(1,(a.shape[1]+199)//200)
                z=magnitude(a[::sr,::sc]); x=np.arange(0,a.shape[1],sc); y=np.arange(0,a.shape[0],sr)
                code += [f'z = a[::{sr}, ::{sc}]','if np.iscomplexobj(z): z = np.abs(z)',f'x = np.arange(0, a.shape[1], {sc})',f'y = np.arange(0, a.shape[0], {sr})']
            trace=dict(type=mode,z=safe(z),x=x.tolist(),y=y.tolist(),colorscale='Viridis')
            if q.get('other') and mode=='surface': code+=['x = np.arange(z.shape[1])','y = np.arange(z.shape[0])']
            if mode=='surface': code += ['X, Y = np.meshgrid(x, y)',"ax = plt.figure().add_subplot(projection='3d')","ax.plot_surface(X, Y, z, cmap='viridis')"]
            else: code += ["plt.pcolormesh(x, y, z, cmap='viridis', shading='auto')",'plt.colorbar()','plt.gca().invert_yaxis()']
        elif mode in ('line','scatter','hist'):
            if mode!='hist' and a.ndim>1 and 1 not in a.shape: raise ValueError('Select a vector or DataFrame column/row')
            step=max(1,(a.size+9999)//10000); x=np.arange(0,a.size,step); a=magnitude(a.flat[::step])
            if not a.size: raise ValueError('No data to plot')
            code += [f'x = np.arange(0, a.size, {step})',f'a = a.flat[::{step}]','if np.iscomplexobj(a): a = np.abs(a)']
            if mode=='hist':
                finite=a[np.isfinite(a)]
                if not finite.size: raise ValueError('No finite values')
                # Extreme finite values can still overflow bin arithmetic. Return
                # an actionable error instead of invalid JSON or a dead worker.
                with np.errstate(over='ignore', invalid='ignore', divide='ignore'):
                    try:
                        counts, edges = np.histogram(finite, bins=30)
                        centers = edges[:-1] / 2 + edges[1:] / 2
                        widths = np.diff(edges)
                    except (ValueError, OverflowError, IndexError) as exc:
                        raise ValueError('Histogram range is too large; rescale the data first.') from exc
                if not np.isfinite(centers).all() or not np.isfinite(widths).all() or (widths <= 0).any():
                    raise ValueError('Histogram range is too large or too narrow; rescale the data first.')
                trace=dict(type='bar',x=centers.tolist(),y=counts.tolist(),width=widths.tolist())
                code+=['plt.hist(a[np.isfinite(a)], bins=30)']
            else:
                trace=dict(type='scatter',mode='lines' if mode=='line' else 'markers',x=x.tolist(),y=safe(a))
                code += ['plt.plot(x, a)' if mode=='line' else 'plt.scatter(x, a)']
        else: raise ValueError('Unknown plot type')
        code += [f'plt.title({title!r})','plt.show()']
        return dict(traces=[trace],title=title,mode=mode,code='\n'.join(code)+'\n')

    def clone(self,v):
        """Create independent checkpoint values using library-specific copy semantics."""
        t=self.kind(v)
        if t=='torch': return v.detach().clone()
        if t=='tensorflow': return optional('tensorflow').identity(v)
        if t=='frame':
            result=v.copy(deep=True)
            for i,d in enumerate(v.dtypes):
                if getattr(d,'kind','')=='O':
                    for j in range(len(v)): result.iat[j,i]=copy.deepcopy(v.iat[j,i])
            return result
        return copy.deepcopy(v)

    def checkpoint(self,q):
        """Measure supported objects, clone them and evict old snapshots within memory limits."""
        name=q['name']; v=self.get(name); t=self.kind(v)
        if t not in ('array','frame','scalar','list','tuple','dict','polars','torch','tensorflow'): raise ValueError('Unsupported checkpoint type')
        # Avoid unbounded copies; object containers use a bounded traversal.
        import sys
        def weight(x,seen):
            if id(x) in seen: return 0
            seen.add(id(x)); k=self.kind(x)
            if k=='array':
                if x.dtype.hasobject: raise ValueError('Object arrays are not supported by checkpoints')
                return x.nbytes
            if k=='frame':
                total=int(x.memory_usage(deep=True).sum())
                for i,d in enumerate(x.dtypes):
                    if getattr(d,'kind','')=='O':
                        for value in x.iloc[:,i]:
                            total+=weight(value,seen)
                            if total>64*1024**2: return total
                return total
            if k=='polars': return x.estimated_size()
            if k in ('torch','tensorflow'): return int(x.numel()*x.element_size()) if k=='torch' else __import__('math').prod(x.shape)*x.dtype.size
            if k in ('list','tuple','dict'):
                elements=itertools.chain(x.keys(), x.values()) if k=='dict' else x
                total=sys.getsizeof(x)
                for elem in elements:
                    total+=weight(elem,seen)
                    if total>64*1024**2: break
                return total
            if k=='scalar' or x is None: return sys.getsizeof(x)
            raise ValueError('Unsupported nested checkpoint object')
        size=weight(v,set())
        if size>64*1024**2: raise ValueError('Checkpoint limit is 64 MiB per variable')
        snapshot=self.clone(v)
        self.serial+=1
        meta=dict(id=self.serial,name=name,time=datetime.datetime.now().isoformat(timespec='seconds'),size=int(size))
        self.checkpoints.append((meta,snapshot))
        while len(self.checkpoints)>10 or sum(m['size'] for m,_ in self.checkpoints)>128*1024**2: self.checkpoints.pop(0)
        return meta

    def handle(self,q):
        """Dispatch feature requests and indicate whether the namespace changed."""
        op=q['op']; name=q.get('name'); note=None
        if op=='save': return {'note':self.save(q['path']),'items':self.listing()},False
        if op=='load': note=self.load(q['path'])
        elif op in ('import','export'):
            note=self.transfer(q)
            if op=='export': return {'note':note},False
        elif op=='plot': return {'plot':self.plot(q)},False
        elif op=='columns':
            v=self.get(name)
            if self.kind(v) not in ('frame','polars'): raise ValueError('Select a DataFrame')
            return {'columns':[str(c) for c in v.columns]},False
        elif op=='checkpoint': return {'checkpoint':self.checkpoint(q)},False
        elif op=='checkpoints': return {'checkpoints':[m for m,_ in self.checkpoints]},False
        elif op=='restore':
            for m,v in self.checkpoints:
                if m['id']==q['id']:
                    value=self.clone(v)
                    self.target(q.get('target',m['name']),value,q.get('replace',False)); break
            else: raise ValueError('Checkpoint expired')
        elif op=='operation': self.operation(q)
        elif op in ('delete','rename','duplicate','transpose'):
            v=self.get(name)
            if op=='delete': del self.scope[name]
            elif op=='rename': self.target(q['target'],v); del self.scope[name]
            elif op=='duplicate': self.target(q['target'],copy.deepcopy(v))
            else: self.operation(dict(q,action='transpose'))
        elif op=='quick':
            v=self.get(name); action=q['action']
            if action=='sum':
                import numpy as np
                print(np.sum(self.array(v)))
            elif action=='head': print(self.frame(v).head().to_string())
            else: raise ValueError('Unknown quick command')
            return {},False
        else: raise ValueError('Unknown operation: '+op)
        return {'note':note},True
