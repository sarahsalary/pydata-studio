"""Run isolated environment and worker checks without modifying user sessions."""
import json
import pathlib
import subprocess
import sys
import time
import queue
import threading
import tempfile
import argparse
import platform
import os

ROOT = pathlib.Path(__file__).resolve().parent
FAILED = 0
RESULTS = []


def record(label, status, started, detail=""):
    RESULTS.append(dict(name=label, status=status, seconds=round(time.perf_counter()-started, 4), detail=detail))


def check(label, args, data=None, verify=None, timeout=20, optional=False):
    """Bound every child process and report actual elapsed wall-clock time."""
    global FAILED
    started = time.perf_counter()
    print(f'RUN  {label}', flush=True)
    try:
        result = subprocess.run([sys.executable, '-u', '-X', 'utf8', *args],
                                input=data, capture_output=True, text=True,
                                encoding='utf-8', errors='replace', timeout=timeout)
        if result.returncode:
            raise RuntimeError((result.stderr or result.stdout)[-1500:])
        if verify:
            verify(result.stdout)
        record(label, 'PASS', started)
        print(f'PASS {label}: {time.perf_counter()-started:.3f}s', flush=True)
        return True
    except Exception as exc:
        print(f'{"WARN" if optional else "FAIL"} {label}: {exc}', flush=True)
        record(label, "WARN" if optional else "FAIL", started, str(exc))
        FAILED += not optional
        return False


def worker(label, requests, verify, timeout=20, optional=False):
    global FAILED
    started = time.perf_counter()
    print(f'RUN  {label}', flush=True)
    deadline = started + timeout
    p = subprocess.Popen([sys.executable, '-u', '-X', 'utf8', str(ROOT/'kernel.py'), '--serial-worker'],
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf-8')
    responses = queue.Queue()
    def read():
        for line in p.stdout:
            responses.put(line)
        responses.put(None)
    threading.Thread(target=read, daemon=True).start()
    try:
        replies = []
        for request in requests:
            if callable(request): request = request(replies)
            p.stdin.write(json.dumps(request)+'\n'); p.stdin.flush()
            line = responses.get(timeout=max(0, deadline-time.perf_counter()))
            if line is None: raise RuntimeError('Worker exited before replying')
            reply = json.loads(line)
            if reply.get('error'): raise RuntimeError(reply['error'])
            replies.append(reply)
        verify(replies)
        record(label, 'PASS', started)
        print(f'PASS {label}: {time.perf_counter()-started:.3f}s', flush=True)
        return True
    except Exception as exc:
        FAILED += not optional
        record(label, "WARN" if optional else "FAIL", started, str(exc))
        print(f'{"WARN" if optional else "FAIL"} {label}: {type(exc).__name__}: {exc}', flush=True)
        return False
    finally:
        if p.poll() is None: p.kill()
        p.wait(); p.stdin.close(); p.stdout.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=pathlib.Path)
    parser.add_argument('--mode', choices=('full', 'health', 'benchmark'), default='full')
    args = parser.parse_args()
    print(f'Python: {sys.executable} ({sys.version.split()[0]})', flush=True)
    if args.mode == 'benchmark':
        from release_benchmark import benchmark
        result = benchmark()
        print(json.dumps(result, indent=2), flush=True)
        if args.report:
            args.report.write_text(json.dumps(result, indent=2), encoding='utf-8')
        return 0
    for name in ('numpy', 'pandas', 'scipy', 'matplotlib', 'openpyxl'):
        check('Independent import '+name, ['-c', f'import {name}; print({name}.__version__)'], optional=name not in ('numpy','pandas'))
    if args.mode == 'health':
        return finish(args)
    worker('Scalar execution', [{'op':'run','code':'a=10; b=20; c=a+b'}],
           lambda r: require(any(x['name']=='c' and x['preview']=='30' for x in r[0]['items'])))
    worker('Scientific execution and matrix page', [
        {'op':'run','code':'import numpy as np\nimport pandas as pd\nA=np.arange(100).reshape(10,10)\ndf=pd.DataFrame(A)\ns=np.sin(np.arange(1000))\nf=np.fft.rfft(s)'},
        {'op':'page','name':'A'}], lambda r: require(r[1]['page']['data'][0][0]=='0' and r[1]['page']['data'][9][9]=='99'))
    # A separate fresh process checks clean initialization; interruption is tested separately.
    worker('Fresh worker after scientific test', [{'op':'run','code':'import numpy as np\na=np.arange(3)'}], lambda r: require(any(x['name']=='a' for x in r[0]['items'])))
    # Exercise the same protocol as the editor, with disposable data and files.
    setup = {'op':'run','code':'import numpy as np, pandas as pd\nA=np.arange(6).reshape(2,3)\nD=pd.DataFrame({"x":[1,2],"y":[3,4]})\ns=np.sin(2*np.pi*50*np.arange(1000)/1000)'}
    def edit(name, old, value):
        return lambda r: dict(op='set',name=name,row=0,col=0,l=0,version=r[-1]['page']['version'],old=old,value=value)
    worker('Matrix edit and undo', [setup,dict(op='page',name='A'),edit('A','0','99'),dict(op='page',name='A'),lambda r:dict(op='undo',version=r[-1]['page']['version']),dict(op='page',name='A')],lambda r:require(r[3]['page']['data'][0][0]=='99' and r[5]['page']['data'][0][0]=='0'))
    worker('DataFrame edit', [setup,dict(op='page',name='D'),edit('D','1','42'),dict(op='page',name='D')],lambda r:require(r[-1]['page']['data'][0][0]=='42'))
    worker('Plot payload and FFT frequency', [setup,dict(op='plot',name='A',mode='heatmap'),dict(op='operation',name='s',action='fft',arg='1000',target='f'),dict(op='run',code="peak=float(f.loc[f.amplitude.idxmax(),'frequency_hz'])"),dict(op='page',name='peak')],lambda r:require(bool(r[1]['plot']['traces']) and float(r[-1]['page']['data'][0][0])==50))
    worker('Checkpoint restore', [setup,dict(op='checkpoint',name='A'),dict(op='page',name='A'),edit('A','0','99'),lambda r:dict(op='restore',id=r[1]['checkpoint']['id'],target='A',replace=True),dict(op='page',name='A')],lambda r:require(r[-1]['page']['data'][0][0]=='0'))
    with tempfile.TemporaryDirectory(prefix='pydatastudio-test-') as tmp:
        file=str(pathlib.Path(tmp)/'data.npz')
        worker('NPZ round trip', [setup,dict(op='save',path=file),dict(op='delete',name='A'),dict(op='load',path=file),dict(op='page',name='A')],lambda r:require(r[-1]['page']['data'][1][2]=='5'))
        for ext in ('csv','xlsx','mat'):
            file=str(pathlib.Path(tmp)/('data.'+ext))
            target='A_1' if ext=='mat' else 'imported'
            worker(ext.upper()+' round trip', [setup,dict(op='export',name='A',path=file),dict(op='import',path=file,target=target,asArray=True,header=True),dict(op='page',name=target)],lambda r:require(float(r[-1]['page']['data'][1][2])==5),optional=ext!='csv')
    return finish(args)


def finish(args):
    if args.report:
        args.report.write_text(json.dumps(dict(schema=1,mode=args.mode,python=sys.version.split()[0],platform=platform.system(),requiredFailures=FAILED,results=RESULTS),indent=2),encoding='utf-8')
    print(f'SELF-TEST: {"FAIL" if FAILED else "PASS"} ({FAILED} required failures; optional warnings above)', flush=True)
    return int(bool(FAILED))


def require(condition):
    if not condition:
        raise AssertionError('Unexpected scientific result')


if __name__ == '__main__':
    sys.exit(main())
