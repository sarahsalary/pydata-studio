"""Chromium tests and optional real-Webview tutorial captures.
Run CHROMIUM=/usr/bin/chromium python tests/styling_test.py --capture.
The host bridge is mocked; all fixture values are from a real Python worker.
"""
import io, json, os, sys, subprocess, re
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parents[1]
CAPTURE='--capture' in sys.argv
OUT=ROOT/'docs'/'media';OUT.mkdir(parents=True,exist_ok=True)
worker=subprocess.Popen([sys.executable,'-u',str(ROOT/'kernel.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
def ask(op,**kw):
    worker.stdin.write(json.dumps(dict(op=op,**kw))+'\n');worker.stdin.flush()
    r=json.loads(worker.stdout.readline());assert not r.get('error'),r.get('error');return r
try:
    data=ask('run',code="import numpy as np\nimport pandas as pd\nA=np.arange(1,65,dtype=float).reshape(8,8)/3\nt=np.linspace(0,4*np.pi,240)\nsignal=np.sin(t)\nreference=.7*np.cos(t)\nmeasurements=pd.DataFrame({'time':t,'signal':signal,'reference':reference})")['items']
    grid=ask('page',name='A')['page'];line=ask('plot',name='signal',mode='line')['plot'];second=ask('plot',name='reference',mode='line')['plot'];line['traces'][0]['name']='Signal';line['traces'].append(dict(second['traces'][0],name='Reference'));heat=ask('plot',name='A',mode='heatmap')['plot'];corr=ask('correlation',name='measurements')['report']
finally:
    worker.stdin.close();worker.wait(timeout=10)

def load(page,name):
    page.goto('about:blank');text=(ROOT/name).read_text().replace('NONCE_TOKEN','testnonce').replace('CSP_SOURCE',"'self'")
    css=(ROOT/'media/ui.css').read_text()+'''\n:root {--vscode-editor-background:#1e1e1e;--vscode-foreground:#d4d4d4;--vscode-sideBar-background:#252526;--vscode-button-background:#0078d4;--vscode-button-foreground:#fff;--vscode-button-secondaryBackground:#363636;--vscode-button-secondaryForeground:#eee;--vscode-input-background:#303030;--vscode-input-foreground:#eee;--vscode-input-border:#505050;--vscode-panel-border:#424242;--vscode-focusBorder:#0078d4;--vscode-list-activeSelectionBackground:#094771;--vscode-list-activeSelectionForeground:#fff;--vscode-list-hoverBackground:#303030;--vscode-editor-font-family:monospace;--vscode-font-family:system-ui;--vscode-descriptionForeground:#aaa;--vscode-menu-background:#252526;--vscode-menu-foreground:#eee;}'''
    text=text.replace('<link rel="stylesheet" href="MEDIA_ui.css">','<style nonce="testnonce">'+css+'</style>')
    text=re.sub(r'<script nonce="testnonce" src="MEDIA_([^"]+)"></script>',lambda m:'<script nonce="testnonce">'+(ROOT/'media'/m.group(1)).read_text().replace('</script','<\\/script')+'</script>',text)
    text=text.replace('<body','<script nonce="testnonce">window.messages=[];window.saved={};window.acquireVsCodeApi=()=>({postMessage:m=>messages.push(m),getState:()=>saved,setState:s=>window.saved=s});</script><body',1);page.set_content(text)

def post(page,data):page.evaluate("m=>window.postMessage(m,'*')",data)
def theme(page,name):post(page,{'appearance':{'scope':'global','value':{'theme':name}}});page.wait_for_function("n=>document.body.dataset.pwTheme===n",arg=name)
def frame(page,frames,label,ms=1400):
    if not CAPTURE:return
    page.wait_for_timeout(220)
    im=Image.open(io.BytesIO(page.screenshot())).convert('RGB');canvas=Image.new('RGB',(im.width,im.height+48),'#101827');canvas.paste(im,(0,48));draw=ImageDraw.Draw(canvas)
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18) if Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf').exists() else ImageFont.load_default();draw.text((18,13),label,font=font,fill='#e8f0fc');frames.append((canvas,ms))
def gif(frames,name):
    if CAPTURE and frames:
        ims=[i.quantize(colors=256) for i,_ in frames];ims[0].save(OUT/name,save_all=True,append_images=ims[1:],duration=[ms for _,ms in frames],loop=0,disposal=2,optimize=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);page=browser.new_page(viewport={'width':1100,'height':740});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'Content Security Policy' in m.text else None)
    frames=[];load(page,'sidebar.html');assert page.locator('#welcome').is_visible();frame(page,frames,'1 / Open the bundled Python sample');page.locator('[data-op=sample]').click();assert page.evaluate("messages.some(m=>m.op==='sample')");post(page,{'items':data,'running':True});page.locator('tbody tr').first.wait_for();frame(page,frames,'2 / Run the sample: inspect live variables');theme(page,'ocean');page.locator('tbody tr').filter(has_text='measurements').first.click();frame(page,frames,'3 / Choose a palette and inspect a variable');page.locator('tbody tr').filter(has_text='measurements').first.dblclick();assert page.evaluate("messages.some(m=>m.op==='open'&&m.name==='measurements')");gif(frames,'quick-start.gif');
    # Bound table DOM while maintaining full search access.
    many=[dict(name=f'var{i:04}',kind='scalar',preview=str(i),shape='',dtype='int',size=28) for i in range(1200)];post(page,{'items':many,'running':True});page.wait_for_function("()=>document.querySelectorAll('tbody tr').length===250");page.locator('#nextVars').click();assert '251' in page.locator('#varRange').inner_text();page.locator('#find').fill('var1199');page.wait_for_function("()=>document.querySelectorAll('tbody tr').length===1");assert 'var1199' in page.locator('tbody').inner_text();post(page,{'items':[],'sessionName':'Other','running':False});page.wait_for_function("()=>document.querySelectorAll('tbody tr').length===0")
    frames=[];load(page,'grid.html');post(page,grid);theme(page,'paper');page.locator('tbody td').first.wait_for();frame(page,frames,'1 / Matrix preview (original values)');page.locator('#gridStylePanel summary').click();page.locator('tbody td').nth(1).click();page.locator('#gridColor').fill('#f5cd73');page.locator('#applyFill').click();assert page.locator('tbody tr').nth(1).locator('td').nth(1).evaluate("el=>getComputedStyle(el).backgroundColor")=='rgb(245, 205, 115)';frame(page,frames,'2 / Select a cell, then color its entire column');page.locator('#colorTarget').select_option('row');page.locator('tbody tr').nth(4).locator('td').first.click();page.locator('#gridColor').fill('#8bd9be');page.locator('#applyFill').click();frame(page,frames,'3 / Give important rows a different fill');page.locator('#heatMode').select_option('column');page.locator('#numberFormat').select_option('fixed');page.locator('#numberDigits').fill('2');page.locator('#numberDigits').dispatch_event('change');assert page.locator('tbody td').first.inner_text()=='0.33';page.locator('#copy').click();assert page.evaluate("messages.findLast(m=>m.op==='copy').text.startsWith('0.3333333333333333')");frame(page,frames,'4 / Heat coloring and display precision; raw values stay intact');page.locator('#gridStylePanel summary').click();frame(page,frames,'5 / A styled matrix ready for analysis',2300);if_capture=CAPTURE
    if CAPTURE:page.screenshot(path=str(OUT/'matrix-paper.png'))
    gif(frames,'matrix-styling.gif');saved=page.evaluate("messages.findLast(m=>m.op==='appearanceSet'&&m.scope==='grid').value");load(page,'grid.html');post(page,grid);post(page,{'appearance':{'scope':'grid','value':saved}});page.wait_for_function("()=>document.querySelector('tbody td').textContent==='0.33'");assert page.locator('tbody td').nth(1).evaluate("el=>getComputedStyle(el).backgroundColor")=='rgb(245, 205, 115)';page.locator('tbody td').first.dblclick();assert page.locator('tbody td input').input_value().startswith('0.3333333333333333');page.keyboard.press('Escape')
    frames=[];load(page,'plot.html');theme(page,'midnight');post(page,line);page.wait_for_function("()=>document.querySelector('#chart')._fullData?.length===2");frame(page,frames,'1 / Two live scientific signals');page.locator('#plotStylePanel summary').click();page.locator('#seriesColor0').fill('#ffab63');page.locator('#seriesColor1').fill('#50dfb9');page.locator('#plot_width').fill('3');page.locator('#plot_width').dispatch_event('change');page.wait_for_function("()=>document.querySelector('#chart')._fullData?.[0].line.color==='#ffab63'&&document.querySelector('#chart')._fullData?.[1].line.color==='#50dfb9'");frame(page,frames,'2 / Pick individual series colors and line width');page.locator('#plot_customBg').check();page.locator('#plot_paper').fill('#15263c');page.locator('#plot_plotBg').fill('#0c1727');page.locator('#plotStylePanel summary').click();page.locator('#customTitle').fill('Signal vs reference');page.locator('#applyStyle').click();page.wait_for_function("()=>document.querySelector('#chart')._fullLayout?.title.text==='Signal vs reference'");frame(page,frames,'3 / Change the chart canvas and title, then export',2300)
    if CAPTURE:page.screenshot(path=str(OUT/'plot-midnight.png'))
    page.locator('#svg').click();page.wait_for_function("()=>messages.some(m=>m.op==='saveImage'&&m.format==='svg')");gif(frames,'plot-studio.gif');post(page,heat);page.wait_for_function("()=>document.querySelector('#chart')._fullData?.[0].type==='heatmap'");page.locator('#plotStylePanel summary').click();page.locator('#plot_customScale').check();page.locator('#plot_scale').select_option('Plasma');page.wait_for_function("()=>document.querySelector('#chart').data[0].colorscale==='Plasma'");page.locator('#copy').click();assert page.evaluate("messages.findLast(m=>m.op==='copy').text.includes('plasma')")
    load(page,'report.html');post(page,{'kind':'correlation','report':corr});page.locator('.report-chart').wait_for();page.locator('#reportStylePanel summary').click();page.locator('#report_scale').select_option('Cividis');page.wait_for_function("()=>document.querySelector('.report-chart').data?.[0].colorscale==='Cividis'");assert not errors,errors
    browser.close();print('Styling, raw copy/edit, bounded sidebar and chart tests passed')
