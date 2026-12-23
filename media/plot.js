'use strict';
// The chart owns rendering preferences while Python supplies bounded scientific traces.
const api = acquireVsCodeApi(), chart = document.getElementById('chart');
let current, style = {}, frame;
const $ = id => document.getElementById(id);
// Keep defaults separate from saved per-plot overrides so reset is deterministic.
const defaults = { title: '', x: '', y: '', z: '', color: '#397cce', series: [], logx: false, logy: false, legend: true, grid: true, customBg: false, paper: '#101827', plotBg: '#101827', customFont: false, font: '#e6edf7', customGrid: false, gridColor: '#40516c', customAxes: false, axisColor: '#cbd5e1', customScale: false, scale: 'Viridis', reverse: false, customSeries: false, dash: 'solid', marker: 'circle', width: 2, markerSize: 7, opacity: 1, fontSize: 13 };
style = { ...defaults };
const { control, button, css } = PWAppearance;
PWAppearance.install(api, () => schedule());
const panel = document.createElement('details');
panel.id = 'plotStylePanel';
panel.className = 'style-panel';
const summary = document.createElement('summary');
summary.textContent = 'Advanced chart styling';
panel.append(summary);
const controls = document.createElement('div');
controls.className = 'style-controls';
panel.append(controls);
$('plotControls').after(panel);
const fields = {};
function add(k, label, type, opts = {}) { const input = control(controls, label, type, style[k], { id: 'plot_' + k, ...opts }); fields[k] = input; input.onchange = () => apply(); return input; }
add('customSeries', 'Override series', 'checkbox');
add('width', 'Line width', 'number', { min: 1, max: 12 });
add('dash', 'Line pattern', 'select', { options: { solid: 'Solid', dot: 'Dotted', dash: 'Dashed', longdash: 'Long dash', dashdot: 'Dash dot' } });
add('marker', 'Marker shape', 'select', { options: { circle: 'Circle', square: 'Square', diamond: 'Diamond', cross: 'Cross', x: 'X', 'triangle-up': 'Triangle' } });
add('markerSize', 'Marker size', 'number', { min: 2, max: 24 });
add('opacity', 'Opacity', 'number', { min: .15, max: 1, step: .05 });
add('customScale', 'Override color scale', 'checkbox');
add('scale', 'Heatmap / surface palette', 'select', { options: Object.fromEntries(['Viridis', 'Cividis', 'Plasma', 'Inferno', 'Magma', 'Turbo', 'Blues', 'RdBu', 'Greys', 'YlGnBu', 'Jet', 'Hot'].map(x => [x, x])) });
add('reverse', 'Reverse palette', 'checkbox');
add('customBg', 'Custom backgrounds', 'checkbox');
add('paper', 'Canvas', 'color');
add('plotBg', 'Plot area', 'color');
add('customFont', 'Custom text', 'checkbox');
add('font', 'Text color', 'color');
add('fontSize', 'Font size', 'number', { min: 10, max: 24 });
add('customGrid', 'Custom grid color', 'checkbox');
add('gridColor', 'Grid lines', 'color');
add('customAxes', 'Custom axes', 'checkbox');
add('axisColor', 'Axes', 'color');
add('grid', 'Show grid', 'checkbox');
add('z', 'Z label', 'text');
const seriesControls = document.createElement('div');
seriesControls.className = 'style-controls';
seriesControls.id = 'seriesColors';
panel.append(seriesControls);
button(controls, 'Reset chart styling', () => { style = { ...defaults, series: [] }; syncControls(); seriesFields(); schedule(); api.postMessage({ op: 'appearanceSet', scope: 'plot', value: null }); }, 'resetPlotStyle');
const simple = { title: 'customTitle', x: 'xlabel', y: 'ylabel', color: 'color', logx: 'logx', logy: 'logy', legend: 'legend' };
function syncControls() { for (const [k, id] of Object.entries(simple)) {
    const c = $(id);
    if (c.type === 'checkbox')
        c.checked = style[k];
    else
        c.value = style[k];
} for (const [k, c] of Object.entries(fields)) {
    if (c.type === 'checkbox')
        c.checked = style[k];
    else
        c.value = style[k];
} }
function seriesFields() { seriesControls.replaceChildren(); if (!current)
    return; current.traces.forEach((t, i) => { if (!['scatter', 'bar'].includes(t.type))
    return; const c = control(seriesControls, t.name || `Series ${i + 1}`, 'color', style.series[i] || (i === 0 ? style.color : ['#eb9354', '#49bfa6', '#bc91ed'][((i - 1) % 3)]), { id: 'seriesColor' + i }); c.onchange = () => { style.series[i] = c.value; style.customSeries = true; fields.customSeries.checked = true; save(); }; }); }
function save() { schedule(); api.postMessage({ op: 'appearanceSet', scope: 'plot', value: style }); }
function apply() { const old = style.color; for (const [k, id] of Object.entries(simple)) {
    const c = $(id);
    style[k] = c.type === 'checkbox' ? c.checked : c.value;
} for (const [k, c] of Object.entries(fields)) {
    style[k] = c.type === 'checkbox' ? c.checked : c.type === 'number' ? Math.max(Number(c.min), Math.min(Number(c.max), Number(c.value) || Number(c.min))) : c.value;
} if (old !== style.color) {
    style.customSeries = true;
    style.series[0] = style.color;
    fields.customSeries.checked = true;
} seriesFields(); save(); }
function schedule() { if (frame !== undefined)
    cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = undefined; draw(); }); }
function draw() { if (!current)
    return; const bg = style.customBg ? style.paper : css('surface'), plotBg = style.customBg ? style.plotBg : bg, fg = style.customFont ? style.font : css('text'), grid = style.customGrid ? style.gridColor : css('gridline'), axisColor = style.customAxes ? style.axisColor : fg; const axis = { gridcolor: grid, zerolinecolor: grid, color: axisColor, showgrid: style.grid, linecolor: axisColor, showline: true }; const layout = { colorway: [css('accent'), css('positive'), css('negative'), '#b28ad9', '#e4ad55'], paper_bgcolor: bg, plot_bgcolor: plotBg, font: { color: fg, size: style.fontSize }, margin: { t: 52, b: 52, l: 58, r: 30 }, title: { text: style.title || current.title }, showlegend: style.legend, xaxis: { ...axis, title: { text: style.x }, type: style.logx ? 'log' : 'linear' }, yaxis: { ...axis, title: { text: style.y }, type: style.logy ? 'log' : 'linear', autorange: current.mode === 'heatmap' ? 'reversed' : true }, scene: { xaxis: { ...axis, title: { text: style.x }, type: style.logx ? 'log' : 'linear' }, yaxis: { ...axis, title: { text: style.y }, type: style.logy ? 'log' : 'linear' }, zaxis: { ...axis, title: { text: style.z } }, bgcolor: plotBg }, uirevision: current.title, bargap: 0 }; const traces = current.traces.map((t, i) => { let r = { ...t, opacity: style.opacity }; if (['heatmap', 'surface'].includes(t.type)) {
    if (style.customScale)
        r.colorscale = style.scale;
    r.reversescale = style.reverse;
} if (['scatter', 'bar'].includes(t.type)) {
    const color = style.customSeries ? (style.series[i] || (i === 0 ? style.color : undefined)) : undefined;
    r.marker = { ...t.marker, ...(color ? { color } : {}), ...(t.type === 'scatter' ? { size: style.markerSize, symbol: style.marker } : {}) };
    if (t.type === 'scatter')
        r.line = { ...t.line, width: style.width, dash: style.dash, ...(color ? { color } : {}) };
} return r; }); Plotly.react(chart, traces, layout, { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['sendDataToCloud'], showLink: false }).catch(e => { $('title').textContent = String(e); }); }
function matplotlibCode() {
    let code = current.code;
    const py = v => JSON.stringify(v);
    let index = 0;
    if (style.customSeries) {
        code = code.replace(/plt\.(plot|scatter)\(x, a([^\n]*)\)/g, (_, fn, rest) => { const c = style.series[index] || (index === 0 ? style.color : undefined); index++; const opts = c ? `, color=${py(c)}` : ''; return `plt.${fn}(x, a${rest}${opts}${fn === 'plot' ? `, linewidth=${style.width}, linestyle=${py(({ solid: '-', dot: ':', dash: '--', longdash: '--', dashdot: '-.' })[style.dash])}` : ` , s=${style.markerSize ** 2}, marker=${py(({ circle: 'o', square: 's', diamond: 'D', cross: '+', x: 'x', 'triangle-up': '^' })[style.marker])}`}, alpha=${style.opacity})`; });
        if (current.mode === 'hist')
            code = code.replace('bins=30)', 'bins=30, color=' + py(style.series[0] || style.color) + `, alpha=${style.opacity})`);
    }
    if (style.customScale || style.reverse) {
        const maps = { Viridis: 'viridis', Cividis: 'cividis', Plasma: 'plasma', Inferno: 'inferno', Magma: 'magma', Turbo: 'turbo', Blues: 'Blues', RdBu: 'RdBu', Greys: 'Greys', YlGnBu: 'YlGnBu', Jet: 'jet', Hot: 'hot' };
        const cmap = (style.customScale ? maps[style.scale] : 'viridis') + (style.reverse ? '_r' : '');
        code = code.replace(/cmap='viridis'/g, `cmap=${py(cmap)}`);
    }
    let extra = '';
    if (style.title)
        extra += `plt.title(${py(style.title)})\n`;
    if (style.x)
        extra += `plt.xlabel(${py(style.x)})\n`;
    if (style.y)
        extra += `plt.ylabel(${py(style.y)})\n`;
    if (current.mode === 'surface' && style.z)
        extra += `ax.set_zlabel(${py(style.z)})\n`;
    if (style.logx)
        extra += "plt.xscale('log')\n";
    if (style.logy)
        extra += "plt.yscale('log')\n";
    if (!style.legend)
        extra += "if plt.gca().get_legend() is not None: plt.gca().get_legend().remove()\n";
    if (!style.grid)
        extra += 'plt.grid(False)\n';
    if (style.customBg)
        extra += `plt.gcf().set_facecolor(${py(style.paper)})\nplt.gca().set_facecolor(${py(style.plotBg)})\n`;
    if (style.customFont)
        extra += `plt.gca().tick_params(colors=${py(style.font)})\n`;
    return code.replace(/plt\.show\(\)\s*$/, extra + 'plt.show()\n');
}
window.addEventListener('message', e => { if (e.data.appearance?.scope === 'plot') {
    style = { ...defaults, ...e.data.appearance.value };
    syncControls();
    seriesFields();
    schedule();
} if (e.data.plotError) {
    current = null;
    Plotly.purge(chart);
    $('title').textContent = e.data.plotError;
    $('copy').disabled = true;
    return;
} if (e.data.traces) {
    current = e.data;
    $('copy').disabled = false;
    $('overlay').disabled = !['line', 'scatter'].includes(current.mode);
    $('title').textContent = current.title;
    seriesFields();
    schedule();
} });
$('copy').onclick = () => { if (current)
    api.postMessage({ op: 'copy', text: matplotlibCode() }); };
$('overlay').onclick = () => api.postMessage({ op: 'overlay' });
$('applyStyle').onclick = apply;
for (const fmt of ['png', 'svg'])
    $(fmt).onclick = () => { if (current)
        Plotly.toImage(chart, { format: fmt }).then(data => api.postMessage({ op: 'saveImage', format: fmt, data })).catch(e => { $('title').textContent = String(e); }); };
new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
syncControls();
api.postMessage({ op: 'ready' });
