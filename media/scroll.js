'use strict';
// Keep the document and its primary data region independently navigable.
(() => {
    const bar = document.createElement('nav');
    bar.className = 'scroll-controls';
    bar.setAttribute('aria-label', 'Scroll navigation');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Scroll target');
    for (const [value, label] of [['data','Data / chart'],['page','Entire panel'],['settings','Appearance'],['style','Matrix styling']]) {
        if (value === 'style' && !document.body.classList.contains('grid')) continue;
        const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option);
    }
    bar.append(select);
    const target = () => ({data:document.querySelector('main, #chart'), page:document.body, settings:document.querySelector('#appearancePanel'), style:document.querySelector('#gridStylePanel')})[select.value] || document.body;
    for (const [symbol, label, x, y] of [['↑','Scroll up',0,-1],['↓','Scroll down',0,1],['←','Scroll left',-1,0],['→','Scroll right',1,0]]) {
        const b = document.createElement('button'); b.type='button'; b.textContent=symbol; b.title=label; b.setAttribute('aria-label',label);
        b.onclick=()=>{ const el=target(); if(el.tagName==='DETAILS') el.open=true; el.scrollBy(x*Math.max(80,el.clientWidth*.7),y*Math.max(80,el.clientHeight*.7)); }; bar.append(b);
    }
    document.querySelector('header').after(bar);
})();
