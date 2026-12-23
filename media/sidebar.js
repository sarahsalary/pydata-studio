'use strict';
// The sidebar keeps presentation state locally; the worker owns the actual Python values.
const api = acquireVsCodeApi(), $ = x => document.getElementById(x), fields = { name: 'Name', preview: 'Value', shape: 'Size', dtype: 'Class', size: 'Bytes', min: 'Min', max: 'Max', mean: 'Mean', std: 'Std' };
let { cols = ['name', 'preview', 'shape', 'dtype', 'size'], sort = 'name', dir = 1, selected = '', favorites = {}, favoritesOnly = false, widths = {}, welcomeDismissed = false } = api.getState() || {}, items = [], running = false, sessionName = 'Default', changed = new Set(), fresh = new Set(), fingerprints = new Map(), variablePage = 0, searchTimer;
PWAppearance.install(api);
$('dismissWelcome').onclick = () => { welcomeDismissed = true; $('welcome').hidden = true; remember(); };
$('prevVars').onclick = () => { variablePage = Math.max(0, variablePage - 1); draw(); };
$('nextVars').onclick = () => { variablePage++; draw(); };
const icons = { array: '▦', frame: '▤', polars: '▤', scalar: '◇', list: '☷', tuple: '☷', dict: '⌘', torch: '▧', tensorflow: '▧', other: '◈' };
// Favorites are scoped to a named session, not a global variable name.
const pinned = () => favorites['session:' + sessionName] || [];
$('favoritesOnly').onclick = () => { favoritesOnly = !favoritesOnly; $('favoritesOnly').setAttribute('aria-pressed', String(favoritesOnly)); draw(); };
$('favoritesOnly').setAttribute('aria-pressed', String(favoritesOnly));
const post = (op, extra = {}) => { if (op === 'favorite') {
    if (selected) {
        favorites['session:' + sessionName] = pinned().includes(selected) ? pinned().filter(n => n !== selected) : [...pinned(), selected];
        draw();
    }
    return;
} api.postMessage({ op, name: selected, ...extra }); };
for (const btn of document.querySelectorAll('[data-op]'))
    btn.onclick = () => post(btn.dataset.op);
$('toggle').onclick = () => $('columns').hidden = !$('columns').hidden;
$('find').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { variablePage = 0; draw(); }, 90); };
$('quick').onsubmit = e => { e.preventDefault(); const text = $('quickText').value.trim(); if (text)
    post('quick', { text }); };
for (const key of Object.keys(fields)) {
    const label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = cols.includes(key);
    box.disabled = key === 'name';
    box.onchange = () => { if (box.checked && !cols.includes(key))
        cols.push(key);
    else if (!box.checked)
        cols = cols.filter(k => k !== key); draw(); };
    label.append(box, fields[key]);
    $('columns').append(label);
}
function details(x) {
    for (const b of $('actions').children) {
        const op = b.dataset.op;
        b.disabled = op !== 'restore' && (!x || (['open', 'stats', 'plot', 'compare', 'operation', 'export', 'checkpoint'].includes(op) && x.kind === 'other') || (op === 'transpose' && !['array', 'frame'].includes(x.kind)) || (['profile', 'correlation', 'diff'].includes(op) && !['array', 'frame', 'polars', 'torch', 'tensorflow', 'scalar', 'list', 'tuple'].includes(x.kind)));
    }
    $('summary').textContent = x ? [x.name, x.dtype, x.shape, x.size ? x.size.toLocaleString() + ' B' : ''].filter(Boolean).join('  ') + '\n' + ['min', 'max', 'mean', 'std'].filter(k => x[k] != null).map(k => fields[k] + ' ' + x[k]).join('   ') : '';
}
function remember() { api.setState({ cols, sort, dir, selected, favorites, favoritesOnly, widths, welcomeDismissed }); }
// Filter and sort the full list, then render only the current bounded page.
function draw() {
    const head = document.querySelector('thead'), body = document.querySelector('tbody');
    head.replaceChildren();
    body.replaceChildren();
    const h = document.createElement('tr'), table = head.closest('table');
    let cg = table.querySelector('colgroup');
    if (!cg) {
        cg = document.createElement('colgroup');
        table.prepend(cg);
    }
    cg.replaceChildren();
    let total = 0;
    for (const k of cols) {
        const c = document.createElement('col');
        const w = Number(widths[k]) || ({ name: 120, preview: 150, shape: 85, dtype: 100, size: 80 }[k] || 90);
        c.style.width = w + 'px';
        total += w;
        cg.append(c);
    }
    table.style.minWidth = total + 'px';
    for (const k of cols) {
        const th = document.createElement('th');
        th.textContent = fields[k] + (sort === k ? (dir === 1 ? ' ↑' : ' ↓') : '');
        th.title = 'Click to sort; drag header to reorder; drag right edge to resize';
        th.draggable = true;
        th.ondragstart = e => { e.dataTransfer.setData('application/x-pydatastudio-column', k); e.dataTransfer.effectAllowed = 'move'; };
        th.ondragover = e => { if (e.dataTransfer.types.includes('application/x-pydatastudio-column'))
            e.preventDefault(); };
        th.ondrop = e => { const from = e.dataTransfer.getData('application/x-pydatastudio-column'); if (!cols.includes(from) || from === k)
            return; e.preventDefault(); const ix = cols.indexOf(k); cols = cols.filter(v => v !== from); cols.splice(ix, 0, from); draw(); };
        th.onclick = () => { if (sort === k)
            dir = -dir;
        else {
            sort = k;
            dir = 1;
        } draw(); };
        const grip = document.createElement('span');
        grip.className = 'column-grip';
        grip.title = 'Resize column';
        grip.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const x = e.clientX, w = th.getBoundingClientRect().width; grip.setPointerCapture(e.pointerId); grip.onpointermove = ev => { widths[k] = Math.round(Math.max(55, Math.min(500, w + ev.clientX - x))); const c = cg.children[cols.indexOf(k)]; if (c)
            c.style.width = widths[k] + 'px'; table.style.minWidth = Array.from(cg.children).reduce((a, c) => a + parseFloat(c.style.width), 0) + 'px'; }; grip.onpointerup = () => { grip.onpointermove = null; remember(); }; };
        grip.onclick = e => e.stopPropagation();
        th.append(grip);
        h.append(th);
    }
    head.append(h);
    // Build the membership index once, rather than scanning favorites for each comparison.
    const pinnedNames = new Set(pinned());
    const query = $('find').value.toLowerCase(), visible = items.filter(x => (!favoritesOnly || pinnedNames.has(x.name)) && [x.name, x.dtype, x.shape, x.preview].some(v => String(v || '').toLowerCase().includes(query)));
    visible.sort((a, b) => { const numeric = ['size', 'min', 'max', 'mean', 'std'].includes(sort); const x = a[sort] ?? '', y = b[sort] ?? ''; return (Number(pinnedNames.has(b.name)) - Number(pinnedNames.has(a.name))) || dir * (numeric && Number.isFinite(Number(x)) && Number.isFinite(Number(y)) ? Number(x) - Number(y) : String(x).localeCompare(String(y), undefined, { numeric: true })); });
    const pinnedPageSize = 250;
    variablePage = Math.min(variablePage, Math.max(0, Math.ceil(visible.length / pinnedPageSize) - 1));
    const begin = variablePage * pinnedPageSize;
    const slice = visible.slice(begin, begin + pinnedPageSize);
    $('workspacePager').hidden = visible.length <= pinnedPageSize;
    $('prevVars').disabled = variablePage === 0;
    $('nextVars').disabled = begin + pinnedPageSize >= visible.length;
    $('varRange').textContent = `${visible.length ? begin + 1 : 0}–${begin + slice.length} of ${visible.length}`;
    for (const x of slice) {
        const tr = document.createElement('tr');
        tr.classList.toggle('selected', x.name === selected);
        tr.classList.toggle('changed-row', changed.has(x.name));
        tr.classList.toggle('new-row', fresh.has(x.name));
        tr.tabIndex = 0;
        tr.draggable = true;
        tr.ondragstart = e => { e.dataTransfer.setData('text/plain', x.name); e.dataTransfer.effectAllowed = 'copy'; };
        for (const k of cols) {
            const td = document.createElement('td');
            td.textContent = x[k] ?? '';
            td.title = td.textContent;
            if (k === 'name') {
                const icon = document.createElement('span');
                icon.className = 'kind-icon';
                icon.textContent = pinned().includes(x.name) ? '★' : icons[x.kind] || '◇';
                td.prepend(icon);
            }
            tr.append(td);
        }
        tr.onclick = () => { selected = x.name; for (const row of body.rows)
            row.classList.toggle('selected', row === tr); details(x); remember(); };
        tr.ondblclick = () => { selected = x.name; post('open'); };
        tr.onkeydown = e => { if (e.key === 'Enter') {
            selected = x.name;
            post('open');
        } if (e.key === ' ') {
            e.preventDefault();
            selected = x.name;
            post('favorite');
        } };
        tr.oncontextmenu = e => { e.preventDefault(); tr.onclick(); context(e.clientX, e.clientY); };
        body.append(tr);
    }
    $('welcome').hidden = welcomeDismissed || items.length > 0;
    $('actions').hidden = !items.length;
    $('empty').hidden = visible.length > 0 || !$('welcome').hidden;
    $('count').textContent = `${visible.length} / ${items.length} variables · ${running ? 'Python running' : 'Session stopped'}`;
    details(items.find(x => x.name === selected));
    remember();
}
function context(x, y) { const menu = $('context'); menu.replaceChildren(); for (const b of $('actions').children) {
    if (b.disabled)
        continue;
    const c = document.createElement('button');
    c.textContent = b.textContent;
    c.role = 'menuitem';
    c.onclick = () => { menu.hidden = true; post(b.dataset.op); };
    menu.append(c);
} menu.hidden = false; menu.style.left = Math.max(0, Math.min(x, innerWidth - menu.offsetWidth - 2)) + 'px'; menu.style.top = Math.max(0, Math.min(y, innerHeight - menu.offsetHeight - 2)) + 'px'; }
document.addEventListener('click', e => { if (!$('context').contains(e.target))
    $('context').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape')
    $('context').hidden = true; });
let busySince = 0, busyLabel = '';
setInterval(() => { if (busySince) $('sessionLabel').textContent = busyLabel + ' • Busy ' + Math.floor((Date.now()-busySince)/1000) + 's'; }, 1000);
window.addEventListener('message', e => { const m = e.data; if (typeof m.running === 'boolean') {
    running = m.running; busySince = m.busy ? (m.busySince || Date.now()) : 0; busyLabel = m.sessionName || sessionName;
    $('sessionLabel').textContent = (m.sessionName || sessionName) + (m.busy ? ' • Busy' : '');
    $('interrupt').disabled = !m.busy;
    $('count').textContent = $('count').textContent.replace(/ · (Python running|Session stopped)$/, ' · ' + (running ? 'Python running' : 'Session stopped'));
} if (m.items) {
    const n = m.sessionName || 'Default';
    const sessionChanged = n !== sessionName;
    if (sessionChanged) {
        fingerprints.clear();
        fresh.clear();
        changed.clear();
        selected = '';
        variablePage = 0;
        sessionName = n;
    }
    const next = new Map(m.items.map(x => [x.name, JSON.stringify(x)]));
    const changedPayload = sessionChanged || [...next].some(([k, v]) => fingerprints.get(k) !== v) || next.size !== fingerprints.size;
    if (changedPayload) {
        fresh = new Set([...next.keys()].filter(k => !fingerprints.has(k)));
        changed = new Set([...next.keys()].filter(k => fingerprints.has(k) && fingerprints.get(k) !== next.get(k)));
        fingerprints = next;
    }
    items = m.items;
    running = m.running; busySince = m.busy ? (m.busySince || Date.now()) : 0; busyLabel = m.sessionName || sessionName;
    $('sessionLabel').textContent = sessionName + (m.busy ? ' • Busy' : '');
    $('interrupt').disabled = !m.busy;
    if (!items.some(x => x.name === selected))
        selected = '';
    if (changedPayload || !document.querySelector('thead tr'))
        draw();
    else
        $('count').textContent = $('count').textContent.replace(/ · (Python running|Session stopped)$/, ' · ' + (running ? 'Python running' : 'Session stopped'));
} if (m.stats) {
    const item = items.find(x => x.name === m.name);
    if (item) {
        Object.assign(item, m.stats);
        fingerprints.set(item.name, JSON.stringify(item));
        draw();
    }
} if (m.focus)
    $('find').focus(); });
$('quickText').ondragover = e => e.preventDefault();
$('quickText').ondrop = e => { e.preventDefault(); const n = e.dataTransfer.getData('text/plain'); if (items.some(x => x.name === n))
    $('quickText').value = ($('quickText').value.trim() || ':plot') + ' ' + n; };
draw();
post('ready');
