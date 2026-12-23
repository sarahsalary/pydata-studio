"""Protocol-level regression tests for 2.2.0."""
import json, subprocess, sys, pathlib, tempfile, math
root=pathlib.Path(__file__).resolve().parents[1]
p=subprocess.Popen([sys.executable,'-u',str(root/'kernel.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
def ask(op,**kw):
    p.stdin.write(json.dumps(dict(op=op,**kw))+'\n');p.stdin.flush()
    r=json.loads(p.stdout.readline());return r
def ok(op,**kw):
    r=ask(op,**kw);assert not r.get('error'),r.get('error');return r
try:
    ok('run',code="import numpy as np\nimport pandas as pd\nA=np.array([[1.,2.],[3.,np.nan]])\nB=A.copy();B[0,0]=4\nD=pd.DataFrame({'a':[1.,2.,3.,100.,np.nan], 'b':[2.,4.,6.,200.,1.], 'label':['a','b','c','d',None]})\nt=np.arange(1000)/1000\nsig=np.sin(2*np.pi*50*t)\nobj={'x':[1,2]};obj['cycle']=obj\nlarge=np.arange(1000001)\n")
    r=ok('profile',name='D')['report']; assert r['columns'][0]['missing']==1 and r['columns'][0]['outliers']==1 and len(r['columns'])==3
    r=ok('profile',name='large')['report']; assert r['sampledRows']<=100000 and r['totalRows']==1000001
    r=ok('correlation',name='D')['report']; assert abs(r['values'][0][1]-1)<1e-10
    r=ok('diff',name='A',other='B')['report'];assert r['changed']==1 and r['maxFiniteDelta']==3 and r['rows'][0][0]['changed']
    assert ok('diff',name='A',other='B',tolerance=3)['report']['changed']==0
    checkpoint=ok('checkpoint',name='A')['checkpoint']['id']; assert ok('diff',name='B',checkpointId=checkpoint)['report']['changed']==1
    ok('run',code='u=np.array([2**63+1],dtype=np.uint64); w=np.array([2**63+2],dtype=np.uint64)');r=ok('diff',name='u',other='w',tolerance=0.5)['report'];assert r['changed']==1 and r['maxFiniteDelta']==1
    assert ask('diff',name='A',other='sig').get('error')
    assert ask('diff',name='A',other='B',tolerance=-1).get('error')
    r=ok('object',name='obj')['report'];assert r['children'][1]['value']=='<cycle>'
    ok('operation',name='sig',action='fft',arg='1000',target='spectrum');ok('run',code="peak = float(spectrum.loc[spectrum.amplitude.idxmax(),'frequency_hz'])")
    assert float(ok('page',name='peak')['page']['data'][0][0])==50
    ok('operation',name='sig',action='moving_average',arg='5',target='smoothed');assert ok('page',name='smoothed')['page']['nr']==996
    assert ask('operation',name='sig',action='moving_average',arg='0',target='bad').get('error')
    ok('operation',name='D',action='correlation',target='corr');assert ok('page',name='corr')['page']['nr']==2
    assert ask('run',code='raise ValueError("failure")').get('error');r=ok('diagnostics')['report'];assert r['executions'][-1]['ok'] is False and r['packages']['numpy'] and r['pid']>0
    with tempfile.TemporaryDirectory() as d:
        f=str(pathlib.Path(d)/'recovery.npz');ok('save',path=f);ok('delete',name='A');ok('load',path=f);assert ok('page',name='A')['page']['data'][0][0]=='1.0'
    print('Advanced scientific tests passed')
finally:
    p.stdin.close();p.wait(timeout=10)
