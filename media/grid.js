'use strict';
// Grid state holds a bounded raw preview and absolute coordinates; styles never modify it.
const api = acquireVsCodeApi(), $ = id => document.getElementById(id);
let p, busy = false, selected;
PWAppearance.install(api);
const gridStyle = PWGridStyle.install(api, () => p, () => selected, () => { if (p)
    gridStyle.decorate(document.querySelector('table'), p); });
const defaultHint = 'Double-click to edit · Enter saves · Esc cancels · Paste Excel/TSV at selected cell';
function updateSelection() { for (const id of ['plotCol', 'plotRow']) {
    $(id).hidden = !['frame', 'polars'].includes(p?.kind);
    $(id).disabled = !selected || busy;
} }
// Serialize edits/navigation until a fresh page or an error arrives from the host.
function send(op, other = {}) { if (!p || busy)
    return; busy = true; updateSelection(); api.postMessage({ op, name: p.name, version: p.version, l: p.l, ...other }); }
function direct(op, other = {}) { if (p)
    api.postMessage({ op, name: p.name, layer: p.l, ...other }); }
function quote(s) { return /[\t\r\n"]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; }
$('copy').onclick = () => { if (p)
    direct('copy', { text: p.data.map(row => row.map(quote).join('\t')).join('\n') }); };
$('undo').onclick = () => send('undo');
$('plot').onclick = () => direct('plot');
$('plotCol').onclick = () => { if (selected)
    direct('plot', { axis: 'column', index: selected.col }); };
$('plotRow').onclick = () => { if (selected)
    direct('plot', { axis: 'row', index: selected.row }); };
$('export').onclick = () => direct('export');
$('checkpoint').onclick = () => direct('checkpoint');
// Translate the virtual scrollbar into a row offset without creating the whole matrix DOM.
const move = (r, c, l) => send('page', { r, c, l });
let lastScroll = 0, scrollTimer;
const main = document.querySelector('main');
const rail = $('virtualRail');
let railTimer, railTarget;
function syncRail() { rail.hidden = !p || p.nr <= 100; if (rail.hidden)
    return; const maxRow = Math.max(0, p.nr - 100); $('virtualTrack').style.height = Math.min(8000000, Math.max(rail.clientHeight + 1, p.nr * 25)) + 'px'; const span = Math.max(1, rail.scrollHeight - rail.clientHeight); railTarget = Math.round(Math.min(p.r, maxRow) / Math.max(1, maxRow) * span); rail.scrollTop = railTarget; rail.setAttribute('aria-valuemax', String(maxRow)); rail.setAttribute('aria-valuenow', String(p.r)); }
rail.addEventListener('scroll', () => { if (!p || rail.hidden || Math.abs(rail.scrollTop - railTarget) <= 1)
    return; clearTimeout(railTimer); railTimer = setTimeout(() => { if (!p || busy)
    return; const row = Math.round(rail.scrollTop / Math.max(1, rail.scrollHeight - rail.clientHeight) * Math.max(0, p.nr - 100)); if (row !== p.r)
    move(row, p.c, p.l); }, 120); });
rail.addEventListener('keydown', e => { if (!p || busy)
    return; const rows = { ArrowUp: p.r - 1, ArrowDown: p.r + 1, PageUp: p.r - 100, PageDown: p.r + 100, Home: 0, End: Math.max(0, p.nr - 100) }; if (Object.hasOwn(rows, e.key)) {
    e.preventDefault();
    move(Math.min(Math.max(0, p.nr - 100), Math.max(0, rows[e.key])), p.c, p.l);
} });
window.addEventListener('resize', () => { if (p)
    syncRail(); });
$('jump').oninput = () => { $('jumpLabel').textContent = $('jump').value; };
$('jump').onchange = () => { if (p)
    move(Number($('jump').value), p.c, p.l); };
main.addEventListener('scroll', () => { const top = main.scrollTop, previous = lastScroll; lastScroll = top; if (!$('lazy').checked || !p || busy)
    return; clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { if (!p || busy)
    return; if (top > previous && top + main.clientHeight >= main.scrollHeight - 4 && p.r + 100 < p.nr)
    move(p.r + 100, p.c, p.l);
else if (top < previous && top <= 2 && p.r > 0)
    move(Math.max(0, p.r - 100), p.c, p.l); }, 180); });
$('go').onclick = () => move(...['r', 'c', 'l'].map(id => parseInt($(id).value, 10) || 0));
for (const id of ['r', 'c', 'l'])
    $(id).onkeydown = e => { if (e.key === 'Enter')
        $('go').click(); };
$('up').onclick = () => p && move(p.r - 100, p.c, p.l);
$('down').onclick = () => p && move(p.r + 100, p.c, p.l);
$('left').onclick = () => p && move(p.r, p.c - 16, p.l);
$('right').onclick = () => p && move(p.r, p.c + 16, p.l);
function cell(tr, tag, text) { const el = document.createElement(tag); el.textContent = text; el.title = text; tr.append(el); return el; }
function select(el, i, j) { document.querySelector('td.selected')?.classList.remove('selected'); el.classList.add('selected'); selected = { row: p.r + i, col: p.c + j }; updateSelection(); }
// Edit the original preview text, not the formatted display value.
function edit(el, i, j, old) { if (el.firstElementChild || busy)
    return; if (!p.editable[j] || old.length >= 512) {
    $('hint').textContent = 'Read-only or truncated cell';
    return;
} const input = document.createElement('input'); input.value = old; el.replaceChildren(input); input.focus(); input.select(); input.onblur = () => { el.textContent = old; gridStyle.decorate(document.querySelector('table'), p); }; input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape')
    el.focus(); if (e.key === 'Enter') {
    const value = input.value;
    el.focus();
    if (value !== old)
        send('set', { row: p.r + i, col: p.c + j, value, old });
} }; }
// Parse Excel-style tab-delimited text, including quoted tabs, newlines and escaped quotes.
function parseTSV(text) {
    if (text.length > 4 * 1024 * 1024) throw Error('Paste text exceeds the 4 Mi-character limit');
    const rows = [];
    let row = [], value = '', quoted = false, endedQuote = false, count = 0;
    function push() {
        if (++count > 10000) throw Error('Paste at most 10,000 cells');
        row.push(value);
        value = '';
        endedQuote = false;
    }
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') { value += '"'; i++; }
            else if (ch === '"') { quoted = false; endedQuote = true; }
            else value += ch;
        } else if (ch === '\t') push();
        else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            push(); rows.push(row); row = [];
        } else if (endedQuote) throw Error('Expected a tab or newline after a closing quote');
        else if (ch === '"' && value === '') quoted = true;
        else value += ch;
    }
    if (quoted) throw Error('Unclosed quote');
    // Preserve a final quoted empty cell, even after a complete preceding row.
    if (row.length || value !== '' || endedQuote || !rows.length) { push(); rows.push(row); }
    return rows;
}
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && p && selected && e.target.tagName === 'TD') {
    e.preventDefault();
    const raw = p.data[selected.row - p.r]?.[selected.col - p.c];
    if (raw !== undefined)
        direct('copy', { text: raw });
} });
document.addEventListener('paste', e => { if (!p || !selected || busy || e.target.tagName === 'INPUT')
    return; const text = e.clipboardData?.getData('text/plain'); if (text === undefined)
    return; e.preventDefault(); try {
    const cells = parseTSV(text);
    if (!cells.length || cells.length * cells[0].length > 10000 || cells.some(r => r.length !== cells[0].length))
        throw Error('Paste a rectangular selection of up to 10,000 cells');
    $('hint').textContent = `Pasting ${cells.length} × ${cells[0].length} cells…`;
    send('paste', { ...selected, cells });
}
catch (err) {
    $('hint').textContent = err.message;
} });
// Replace the visible page and preserve selection only when the coordinates still match.
window.addEventListener('message', e => {
    const next = e.data;
    if (next.gridError) {
        busy = false;
        updateSelection();
        $('hint').textContent = next.gridError;
        return;
    }
    if (!next.data)
        return;
    const hadFocus = document.activeElement?.tagName === 'TD';
    const reset = !p || ['name', 'r', 'c', 'l'].some(k => p[k] !== next[k]);
    p = next;
    busy = false;
    if (reset || (selected && (selected.row < p.r || selected.row >= p.r + p.data.length ||
        selected.col < p.c || selected.col >= p.c + p.headers.length)))
        selected = undefined;
    updateSelection();
    $('hint').textContent = next.editError || defaultHint;
    $('name').textContent = p.name;
    $('meta').textContent = p.dtype + ' ' + p.shape + (p.size ? ' · ' + p.size.toLocaleString() + ' B' : '');
    for (const k of ['r', 'c', 'l'])
        $(k).value = p[k];
    $('layer').hidden = p.nl <= 1;
    $('undo').disabled = !p.undo;
    $('up').disabled = !p.r;
    $('down').disabled = p.r + 100 >= p.nr;
    $('left').disabled = !p.c;
    $('right').disabled = p.c + 16 >= p.nc;
    $('jump').max = Math.max(0, p.nr - 1);
    $('jump').value = p.r;
    $('jumpLabel').textContent = String(p.r);
    $('largeNav').hidden = p.nr <= 100;
    syncRail();
    $('span').textContent = `${p.nr} rows × ${p.nc} columns · layer ${p.nl ? p.l + 1 : 0}/${p.nl}`;
    const table = document.querySelector('table'), head = document.createElement('thead'), body = document.createElement('tbody'), h = document.createElement('tr');
    cell(h, 'th', '#');
    p.headers.forEach(x => cell(h, 'th', x));
    head.append(h);
    p.data.forEach((row, i) => { const tr = document.createElement('tr'); cell(tr, 'th', p.labels[i]); row.forEach((value, j) => { const el = cell(tr, 'td', value); el.tabIndex = 0; el.onfocus = () => select(el, i, j); el.onclick = () => select(el, i, j); el.ondblclick = () => edit(el, i, j, value); el.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === 'F2') {
        ev.preventDefault();
        edit(el, i, j, value);
    } const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }; if (moves[ev.key]) {
        ev.preventDefault();
        const [di, dj] = moves[ev.key];
        body.rows[i + di]?.cells[j + dj + 1]?.focus();
    } }; if (selected?.row === p.r + i && selected?.col === p.c + j)
        el.classList.add('selected'); }); body.append(tr); });
    table.replaceChildren(head, body);
    gridStyle.decorate(table, p);
    if (hadFocus && selected)
        body.rows[selected.row - p.r]?.cells[selected.col - p.c + 1]?.focus({ preventScroll: true });
    if (reset)
        document.querySelector('main').scrollTo(0, 0);
});
api.postMessage({ op: 'ready' });
