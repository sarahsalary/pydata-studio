import importlib.util,json,pathlib,subprocess,sys,tempfile,zipfile
import numpy as np
ROOT=pathlib.Path(__file__).resolve().parents[1]
p=subprocess.Popen([sys.executable,'-u',str(ROOT/'kernel.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
def ask(op,**kwargs):
    p.stdin.write(json.dumps(dict(op=op,**kwargs))+'\n');p.stdin.flush()
    return json.loads(p.stdout.readline())
def ok(op,**kwargs):
    r=ask(op,**kwargs);assert 'error' not in r,r;return r
try:
    ok('run',code='import numpy as np, pandas as pd\nA=np.array([[1.,2.],[3.,5.]])\nv=np.arange(4.)\ncube=np.arange(24.).reshape(2,3,4)\ndf=pd.DataFrame({"x":[1.,2.,np.nan],"y":[3,4,5]})\nL=[1,"two"]\nD={"x":1}\nT=(1,2)')
    for mode,name,extra in [('heatmap','A',{}),('line','v',{}),('scatter','df',{'index':1,'axis':'column'}),('hist','A',{}),('surface','cube',{'layer':1}),('surface','v',{'other':'v'})]:
        plot=ok('plot',name=name,mode=mode,**extra)['plot']; assert plot['traces'];compile(plot['code'],'<generated>','exec')
    for action,arg in [('slice',':, 1'),('reshape','(4,)'),('flatten',''),('transpose',''),('inverse',''),('eigenvalues',''),('norm',''),('determinant',''),('matmul','A'),('replace','{"old":1,"new":7}')]:
        ok('operation',name='A',action=action,arg=arg,target='A_'+action)
    assert 'error' in ask('operation',name='A',action='slice',arg='__import__("os").getcwd()',target='bad')
    for action,arg in [('filter','{"column":0,"operator":">","value":1}'),('sort','{"column":1,"ascending":false}'),('dropna',''),('fillna','0'),('describe','')]:
        ok('operation',name='df',action=action,arg=arg,target='df_'+action)
    for name in ['D','L','T']: assert ok('page',name=name)['page']['data']
    page=ok('page',name='L')['page'];ok('set',name='L',row=0,col=0,l=0,version=page['version'],value='5',old='1');assert ok('page',name='L')['page']['data'][0]==['5']
    page=ok('page',name='A')['page']; cp=ok('checkpoint',name='A')['checkpoint'];ok('set',name='A',row=0,col=0,l=0,version=page['version'],value='99',old='1.0');ok('restore',id=cp['id'],target='A',replace=True);assert ok('page',name='A')['page']['data'][0][0]=='1.0'
    assert ok('quick',name='v',action='sum')['output'].strip()=='6.0'
    assert ok('columns',name='df')['columns']==['x','y']
    ok('run',code='cell_result = 23',path=str(ROOT/'example.py'),offset=10,interactive=True);assert ok('page',name='cell_result')['page']['data']==[['23']]
    with tempfile.TemporaryDirectory() as tmp:
        for ext,dep in [('csv',None),('xlsx','openpyxl'),('json',None),('tex','jinja2'),('md','tabulate'),('mat','scipy')]:
            if dep and not importlib.util.find_spec(dep): print('SKIP',dep);continue
            f=str(pathlib.Path(tmp)/('data.'+ext));ok('export',name='A',path=f);assert pathlib.Path(f).stat().st_size>0
            if ext in ('csv','xlsx'):ok('import',path=f,target='import_'+ext,asArray=True,header=True);assert ok('page',name='import_'+ext)['page']['data'][1][1]=='5.0' or ok('page',name='import_'+ext)['page']['data'][1][1]=='5'
            if ext=='mat':ok('import',path=f);assert ok('page',name='A_1')['page']['data'][0][0]=='1.0'
        bad=pathlib.Path(tmp)/'unsafe.npz';np.savez(bad,a=np.array([{'unsafe':1}],dtype=object));assert 'error' in ask('load',path=str(bad))
        with zipfile.ZipFile(bad,'w') as z:z.writestr('x.npy',b'not an array')
        assert 'error' in ask('load',path=str(bad))
    print('Feature tests passed')
finally:
    p.terminate();p.wait(timeout=10)
