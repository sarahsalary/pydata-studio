'use strict';
// Render bounded read-only reports with the same shared appearance controls as plots.
const api = acquireVsCodeApi(), $ = x => document.getElementById(x);
let report, kind;
const content = $('content');
PWAppearance.install(api, () => { if (report)
    render(); });
const rd = { color: '#397cce', customSeries: false, scale: 'RdBu', customScale: false, reverse: true, customBg: false, paper: '#101827', plotBg: '#101827', customFont: false, font: '#e6edf7', customGrid: false, gridColor: '#40516c', grid: true };
let appearance = { ...rd };
const stylePanel = document.createElement('details');
stylePanel.className = 'style-panel';
stylePanel.id = 'reportStylePanel';
const styleTitle = document.createElement('summary');
styleTitle.textContent = 'Report chart styling';
stylePanel.append(styleTitle);
const fields = document.createElement('div');
fields.className = 'style-controls';
stylePanel.append(fields);
document.getElementById('appearancePanel').after(stylePanel);
const rf = {};
function field(k, title, type, opts = {}) { const c = PWAppearance.control(fields, title, type, appearance[k], { id: 'report_' + k, ...opts }); rf[k] = c; c.onchange = () => { appearance[k] = c.type === 'checkbox' ? c.checked : c.value; if (k === 'color') {
    appearance.customSeries = true;
    rf.customSeries.checked = true;
} if (k === 'scale') {
    appearance.customScale = true;
    rf.customScale.checked = true;
} if (report)
    render(); api.postMessage({ op: 'appearanceSet', scope: 'report', value: appearance }); }; }
field('customSeries', 'Override histogram color', 'checkbox');
field('color', 'Histogram color', 'color');
field('customScale', 'Override correlation palette', 'checkbox');
field('scale', 'Correlation palette', 'select', { options: Object.fromEntries(['RdBu', 'Viridis', 'Cividis', 'Plasma', 'Inferno', 'Magma', 'Turbo', 'Blues', 'Greys', 'YlGnBu', 'Jet', 'Hot'].map(x => [x, x])) });
field('reverse', 'Reverse palette', 'checkbox');
field('customBg', 'Custom backgrounds', 'checkbox');
field('paper', 'Canvas', 'color');
field('plotBg', 'Plot area', 'color');
field('customFont', 'Custom text', 'checkbox');
field('font', 'Text color', 'color');
field('customGrid', 'Custom grid color', 'checkbox');
field('gridColor', 'Grid lines', 'color');
field('grid', 'Show grid', 'checkbox');
function syncReportStyle() { for (const [k, c] of Object.entries(rf)) {
    if (c.type === 'checkbox')
        c.checked = appearance[k];
    else
        c.value = appearance[k];
} }
PWAppearance.button(fields, 'Reset report styling', () => { appearance = { ...rd }; syncReportStyle(); if (report)
    render(); api.postMessage({ op: 'appearanceSet', scope: 'report', value: null }); });
window.addEventListener('message', e => { if (e.data.appearance?.scope === 'report') {
    appearance = { ...rd, ...e.data.appearance.value };
    syncReportStyle();
    if (report)
        render();
} });
function el(tag, text, parent = content) { const e = document.createElement(tag); if (text !== undefined)
    e.textContent = String(text); parent.append(e); return e; }
function table(rows) { if (!rows.length) {
    el('p', 'No data');
    return;
} const keys = [...new Set(rows.flatMap(r => Object.keys(r)))]; const t = el('table'), h = el('thead', undefined, t), tr = el('tr', undefined, h), b = el('tbody', undefined, t); keys.forEach(k => el('th', k, tr)); for (const row of rows) {
    const r = el('tr', undefined, b);
    keys.forEach(k => { const td = el('td', row[k] ?? '—', r); td.title = td.textContent; });
} }
function chart(traces, layout = {}) { const target = el('div'); target.className = 'report-chart'; const css = PWAppearance.css; const fg = appearance.customFont ? appearance.font : css('text'), bg = appearance.customBg ? appearance.paper : css('surface'), plotbg = appearance.customBg ? appearance.plotBg : bg, axis = { showgrid: appearance.grid, gridcolor: appearance.customGrid ? appearance.gridColor : css('gridline') }; const styled = traces.map(t => t.type === 'bar' && appearance.customSeries ? { ...t, marker: { ...t.marker, color: appearance.color } } : t.type === 'heatmap' ? { ...t, ...(appearance.customScale ? { colorscale: appearance.scale } : {}), reversescale: appearance.reverse } : t); Plotly.newPlot(target, styled, { paper_bgcolor: bg, plot_bgcolor: plotbg, font: { color: fg }, colorway: [css('accent'), css('positive'), css('negative')], margin: { t: 25, l: 55, r: 20, b: 55 }, ...layout, xaxis: { ...axis, ...layout.xaxis }, yaxis: { ...axis, ...layout.yaxis } }, { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['sendDataToCloud'] }); }
function branch(node, parent) { const title = [node.name, node.type, node.value].filter(x => x !== undefined).join(' · '); if (node.children?.length) {
    const d = el('details', undefined, parent);
    el('summary', title, d);
    for (const n of node.children)
        branch(n, d);
}
else
    el('div', title, parent).className = 'tree-leaf'; }
function render() {
    for (const old of content.querySelectorAll('.report-chart'))
        Plotly.purge(old);
    content.replaceChildren();
    if (!report)
        return;
    $('diffControls').hidden = kind !== 'diff';
    stylePanel.hidden = !['profile', 'correlation'].includes(kind);
    $('title').textContent = ({ profile: 'Data inspector', correlation: 'Pearson correlation', diff: 'Variable diff', object: 'Object explorer', diagnostics: 'Kernel diagnostics', jupyter: 'Jupyter variables (read-only)', debug: 'Debugger variables (read-only)' })[kind] || kind;
    if (kind === 'profile') {
        el('h3', report.name);
        el('p', `Sample: ${report.sampledRows.toLocaleString()} of ${report.totalRows.toLocaleString()} entries · up to 32 columns · outliers: 1.5 × IQR`);
        table(report.columns.map(({ histogram, ...x }) => x));
        for (const x of report.columns.filter(x => x.histogram).slice(0, 8)) {
            el('h3', x.name);
            const { edges, counts } = x.histogram;
            chart([{ type: 'bar', x: counts.map((_, i) => (edges[i] + edges[i + 1]) / 2), y: counts }]);
        }
    }
    else if (kind === 'correlation') {
        el('p', `Sampled ${report.sampledRows} rows; pairwise finite values, Pearson r. Complex values use magnitude.`);
        chart([{ type: 'heatmap', x: report.labels, y: report.labels, z: report.values, zmin: -1, zmax: 1, colorscale: 'RdBu', reversescale: true }], { yaxis: { autorange: 'reversed' } });
    }
    else if (kind === 'diff') {
        el('h3', `${report.name} ↔ ${report.other}`);
        el('p', `${report.changed.toLocaleString()} / ${report.total.toLocaleString()} changed · maximum finite absolute delta ${report.maxFiniteDelta} · index-based`);
        const t = el('table'), h = el('tr', undefined, el('thead', undefined, t));
        el('th', '#', h);
        (report.rows[0] || []).forEach((_, i) => el('th', report.col + i, h));
        const b = el('tbody', undefined, t);
        report.rows.forEach((row, i) => { const tr = el('tr', undefined, b); el('th', report.row + i, tr); row.forEach(c => { const td = el('td', c.changed ? `${c.a} → ${c.b}` : c.a, tr); td.title = `A: ${c.a}\nB: ${c.b}\nΔ: ${c.delta ?? 'nonfinite'}`; td.classList.toggle('changed-cell', c.changed); }); });
    }
    else if (kind === 'object')
        branch(report, content);
    else if (kind === 'diagnostics') {
        el('h3', `Python ${report.python}`);
        el('p', report.executable);
        el('p', `PID ${report.pid} · RSS ${report.rss == null ? 'Install psutil for process RSS' : (report.rss / 1048576).toFixed(1) + ' MiB'}`);
        el('h3', 'Dependency availability');
        table(Object.entries(report.packages).map(([name, available]) => ({ name, available: available ? 'Detected' : 'Not installed' })));
        el('h3', 'Largest variables (estimated bytes)');
        table(report.variables.slice().sort((a, b) => b.size - a.size).slice(0, 30).map(({ name, dtype, shape, size }) => ({ name, dtype, shape, size })));
        el('h3', 'Execution history (last 100, source code not retained)');
        table(report.executions.slice().reverse());
    }
    else {
        el('p', report.source);
        table(report.rows || []);
    }
}
window.addEventListener('message', e => { if (e.data.error) {
    $('note').textContent = e.data.error;
    return;
} if (e.data.report) {
    report = e.data.report;
    kind = e.data.kind;
    $('note').textContent = 'Local inspection · refresh for latest data';
    render();
} });
$('refresh').onclick = () => api.postMessage({ op: 'refresh' });
$('copy').onclick = () => { if (report)
    api.postMessage({ op: 'copy', text: JSON.stringify(report, null, 2) }); };
$('apply').onclick = () => api.postMessage({ op: 'refresh', row: Number($('row').value), col: Number($('col').value), layer: Number($('layer').value), tolerance: Number($('tolerance').value) });
api.postMessage({ op: 'ready' });
