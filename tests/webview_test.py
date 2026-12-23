"""Optional Chromium smoke test. Install playwright and set CHROMIUM if needed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]

def load(page,name):
    import re
    page.goto('about:blank')
    text=(ROOT/name).read_text().replace('NONCE_TOKEN','testnonce').replace('CSP_SOURCE',"'nonce-testnonce'" if name=='grid.html' else "'self'")
    text=re.sub(r'<link rel="stylesheet" href="MEDIA_ui.css">',lambda _: '<style nonce="testnonce">'+(ROOT/'media/ui.css').read_text()+'</style>',text)
    text=re.sub(r'<script nonce="testnonce" src="MEDIA_([^"]+)"></script>',lambda m:'<script nonce="testnonce">'+(ROOT/'media'/m.group(1)).read_text().replace('</script','<\\/script')+'</script>',text)
    text=text.replace('<body','<script nonce="testnonce">window.messages=[];window.acquireVsCodeApi=()=>({postMessage:m=>messages.push(m),getState:()=>null,setState:()=>{}});</script><body',1)
    page.set_content(text)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1000,'height':650});errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'Content Security Policy' in m.text else None)
    load(page,'sidebar.html')
    page.evaluate("window.postMessage({items:[{name:'A',kind:'array',dtype:'float64',shape:'(2, 2)',size:32,preview:'1, 2'}],running:true},'*')")
    page.locator('tbody tr').dblclick();assert page.evaluate("messages.some(m=>m.op==='open'&&m.name==='A')")
    page.locator('tbody tr').click(button='right');assert page.locator('#context').is_visible()
    # At narrow heights, the data viewport remains usable and page scrolling works.
    page.set_viewport_size({'width':350,'height':350})
    page.locator('#appearancePanel summary').click()
    assert page.locator('main').evaluate('el=>el.clientHeight') >= 175
    page.locator('.scroll-controls select').select_option('page')
    page.locator('button[aria-label="Scroll down"]').click()
    assert page.evaluate('document.body.scrollTop') > 0
    page.set_viewport_size({'width':1000,'height':650})
    load(page,'grid.html')
    page.evaluate("window.postMessage({name:'A',dtype:'float64',shape:'(2, 2)',size:32,r:0,c:0,l:0,nr:2,nc:2,nl:1,headers:['0','1'],labels:['0','1'],editable:[true,true],data:[['1','2'],['3','4']],version:1,undo:false},'*')")
    page.locator('tbody td').first.click();page.evaluate("()=>{const d=new DataTransfer();d.setData('text/plain','7\\t8\\r\\n9\\t10');document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));}")
    assert page.evaluate("messages.find(m=>m.op==='paste').cells")==[['7','8'],['9','10']]
    # Preserve a final quoted empty cell, reject malformed quoted fields and stop oversized pastes early.
    assert page.evaluate('parseTSV(\'a\\n""\')') == [['a'], ['']]
    assert page.evaluate("()=>{try{parseTSV('\"a\"x');return false}catch{return true}}")
    assert page.evaluate("()=>{try{parseTSV('x\\t'.repeat(10001));return false}catch{return true}}")
    # A failed page request must release the grid's busy state for retries.
    page.evaluate("window.postMessage({gridError:'Test page error'}, '*')")
    page.wait_for_function("()=>document.querySelector('#hint').textContent==='Test page error'")
    page.locator('#go').click()
    assert page.evaluate("messages.some(m=>m.op==='page')")
    # An extreme but finite range must still produce valid CSS colors.
    page.evaluate("window.postMessage({name:'extreme',kind:'array',dtype:'float64',shape:'(2, 1)',size:16,r:0,c:0,l:0,nr:2,nc:1,nl:1,headers:['0'],labels:['0','1'],editable:[true],numeric:[true],data:[['-1e308'],['1e308']],version:2,undo:false},'*')")
    page.locator('#gridStylePanel summary').click()
    page.locator('#heatMode').select_option('column')
    page.wait_for_function("()=>Array.from(document.querySelectorAll('tbody td')).every(el=>/^#[0-9a-f]{6}$/i.test(el.style.getPropertyValue('--cell-bg')))")
    # Select a DataFrame cell and use its actual row/column coordinates for plotting.
    page.evaluate("window.postMessage({name:'df',kind:'frame',dtype:'DataFrame',shape:'(2, 2)',size:32,r:0,c:0,l:0,nr:2,nc:2,nl:1,headers:['x','y'],labels:['0','1'],editable:[true,true],data:[['1','2'],['3','4']],version:2,undo:true},'*')")
    page.locator('tbody td').nth(3).click()
    page.locator('#plotCol').click()
    page.locator('#plotRow').click()
    assert page.evaluate("messages.some(m=>m.op==='plot'&&m.name==='df'&&m.axis==='column'&&m.index===1)")
    assert page.evaluate("messages.some(m=>m.op==='plot'&&m.name==='df'&&m.axis==='row'&&m.index===1)")
    load(page,'plot.html')
    for mode,trace in [('heatmap',{'type':'heatmap','z':[[1,2],[3,4]]}),('line',{'type':'scatter','mode':'lines','y':[1,2]}),('scatter',{'type':'scatter','mode':'markers','y':[1,2]}),('hist',{'type':'bar','x':[1,2],'y':[2,3]}),('surface',{'type':'surface','z':[[1,2],[3,4]]})]:
        page.evaluate("p=>window.postMessage(p,'*')",{'title':mode,'mode':mode,'traces':[trace],'code':'print(1)'})
        page.wait_for_function("mode=>document.getElementById('chart')._fullData?.[0]?.type===(mode==='line'?'scatter':mode==='hist'?'bar':mode)",arg=mode)
    page.wait_for_timeout(700)
    assert page.locator('canvas').count()>0
    page.locator('#copy').click();assert page.evaluate("messages.some(m=>m.op==='copy'&&m.text==='print(1)')")
    # Plot Studio style controls and local SVG export request.
    page.evaluate("window.postMessage({title:'wave',mode:'line',traces:[{type:'scatter',mode:'lines',x:[0,1],y:[1,2]}],code:'plt.show()'},'*')")
    page.wait_for_function("()=>document.getElementById('chart')._fullData?.[0]?.type==='scatter'")
    page.locator('#customTitle').fill('My signal');page.locator('#applyStyle').click()
    page.wait_for_function("()=>document.getElementById('chart')._fullLayout?.title?.text==='My signal'")
    page.locator('#svg').click();page.wait_for_function("()=>messages.some(m=>m.op==='saveImage'&&m.format==='svg'&&m.data.startsWith('data:image/svg+xml'))")
    load(page,'report.html')
    page.evaluate("window.postMessage({kind:'diff',report:{name:'A',other:'B',changed:1,total:2,maxFiniteDelta:2,col:0,row:0,rows:[[{a:'1',b:'3',changed:true,delta:2},{a:'2',b:'2',changed:false,delta:0}]]}},'*')")
    assert page.locator('.changed-cell').inner_text()=='1 → 3'
    page.locator('#tolerance').fill('2');page.locator('#apply').click();assert page.evaluate("messages.some(m=>m.op==='refresh'&&m.tolerance===2)")
    page.evaluate("window.postMessage({kind:'object',report:{type:'dict',children:[{name:'key',type:'int',value:'7'}]}},'*')")
    page.locator('#content summary').click();assert 'key' in page.locator('.tree-leaf').inner_text()
    load(page,'sidebar.html')
    page.evaluate("window.postMessage({items:[{name:'A',kind:'array',dtype:'float64',shape:'(2, 2)',size:32,preview:'1, 2'},{name:'B',kind:'scalar',dtype:'int',shape:'',size:28,preview:'7'}],running:true,sessionName:'Default'},'*')")
    page.locator('tbody tr').first.click();page.locator('[data-op=favorite]').click();page.locator('#favoritesOnly').click();assert page.locator('tbody tr').count()==1
    page.locator('[data-op=profile]').click();assert page.evaluate("messages.some(m=>m.op==='profile'&&m.name==='A')")
    load(page,'grid.html')
    page.evaluate("window.postMessage({name:'large',kind:'array',dtype:'float64',shape:'(1000000,)',size:8000000,r:0,c:0,l:0,nr:1000000,nc:1,nl:1,headers:['0'],labels:['0'],editable:[true],data:[['1']],version:1,undo:false},'*')")
    assert page.locator('#virtualRail').is_visible();page.locator('#virtualRail').focus();page.keyboard.press('End');assert page.evaluate("messages.some(m=>m.op==='page'&&m.r===999900)")
    assert not errors,errors
    browser.close();print('Webview smoke passed')
