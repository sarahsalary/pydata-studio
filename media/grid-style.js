'use strict';
// Page-local heat normalization; coordinates are absolute, independent of pagination.
const PWGridStyle = (() => {
    // Manual fills are keyed by absolute coordinates and apply independently of numeric formatting.
    const defaults = { columns: {}, rows: {}, cells: {}, heat: 'none', format: 'raw', digits: 3, low: '#e3efff', high: '#2357b7', bars: false };
    function install(api, getPage, getSelection, redraw) {
        let settings = { ...defaults, columns: {}, rows: {}, cells: {} };
        const panel = document.createElement('details');
        panel.id = 'gridStylePanel';
        panel.className = 'style-panel';
        const summary = document.createElement('summary');
        summary.textContent = 'Matrix styling & number format';
        panel.append(summary);
        const controls = document.createElement('div');
        controls.className = 'style-controls';
        panel.append(controls);
        document.getElementById('appearancePanel').after(panel);
        const { control, button } = PWAppearance;
        const target = control(controls, 'Apply color to', 'select', 'column', { id: 'colorTarget', options: { column: 'Selected column', row: 'Selected row', cell: 'Selected cell' } }), color = control(controls, 'Fill', 'color', '#376d9b', { id: 'gridColor' });
        const key = () => { const sel = getSelection(); if (!sel)
            return; return target.value === 'column' ? String(sel.col) : target.value === 'row' ? String(sel.row) : `${sel.row},${sel.col}`; };
        const status = document.createElement('span');
        status.className = 'muted';
        status.id = 'styleStatus';
        function save() { redraw(); api.postMessage({ op: 'appearanceSet', scope: 'grid', value: settings }); }
        function paint(clear) { const k = key(); if (k === undefined) {
            status.textContent = 'Select a cell first.';
            return;
        } const map = settings[target.value + 's']; if (clear)
            delete map[k];
        else if (Object.keys(map).length < 512 || Object.hasOwn(map, k))
            map[k] = color.value;
        else {
            status.textContent = '512 colors per target type; clear one first.';
            return;
        } status.textContent = `${clear ? 'Cleared' : 'Colored'} ${target.value} ${k}`; save(); }
        button(controls, 'Apply fill', () => paint(false), 'applyFill');
        button(controls, 'Clear fill', () => paint(true), 'clearFill');
        const heat = control(controls, 'Heat coloring', 'select', settings.heat, { id: 'heatMode', options: { none: 'Off', column: 'Per visible column', page: 'Visible page' } }), low = control(controls, 'Low', 'color', settings.low, { id: 'heatLow' }), high = control(controls, 'High', 'color', settings.high, { id: 'heatHigh' }), bars = control(controls, 'Data bars', 'checkbox', settings.bars, { id: 'dataBars' }), format = control(controls, 'Display format', 'select', settings.format, { id: 'numberFormat', options: { raw: 'Original', fixed: 'Fixed decimals', scientific: 'Scientific', significant: 'Significant digits' } }), digits = control(controls, 'Digits', 'number', settings.digits, { id: 'numberDigits', min: 0, max: 12 });
        for (const [k, c] of Object.entries({ heat, low, high, bars, format, digits }))
            c.onchange = () => { settings[k] = k === 'digits' ? Math.max(0, Math.min(12, Number(c.value) || 0)) : k === 'bars' ? c.checked : c.value; save(); };
        function sync() { heat.value = settings.heat; low.value = settings.low; high.value = settings.high; bars.checked = settings.bars; format.value = settings.format; digits.value = settings.digits; }
        button(controls, 'Reset matrix styling', () => { settings = { ...defaults, columns: {}, rows: {}, cells: {} }; sync(); redraw(); api.postMessage({ op: 'appearanceSet', scope: 'grid', value: null }); });
        controls.append(status);
        window.addEventListener('message', e => { if (e.data.appearance?.scope === 'grid') {
            settings = { ...defaults, ...e.data.appearance.value };
            sync();
            redraw();
        } });
        function numeric(v) { if (typeof v !== 'string' || !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(v.trim()))
            return NaN; const n = Number(v); return Number.isFinite(n) ? n : NaN; }
        function fmt(raw, editableNumeric) { const n = numeric(raw); if (!editableNumeric || !Number.isFinite(n) || settings.format === 'raw')
            return raw; const d = settings.digits; if (/^[+-]?\d+$/.test(raw) && !Number.isSafeInteger(n) && settings.format === 'fixed')
            return raw + (d ? '.' + '0'.repeat(d) : ''); return settings.format === 'fixed' ? n.toFixed(d) : settings.format === 'scientific' ? n.toExponential(d) : n.toPrecision(Math.max(1, d)); }
        // Calculate visible-page ranges once, then apply colors, formatted text and data bars.
        function decorate(table, p) {
            if (!p || !table.tBodies.length)
                return;
            const ranges = Array.from({ length: p.headers.length }, () => [Infinity, -Infinity]), all = [Infinity, -Infinity];
            const isNumeric = j => p.numeric?.[j] ?? (/^(?:[<>|=])?(?:float|int|uint|complex|bool|double|long|short)/i.test(p.dtype) && p.kind !== 'frame');
            for (const row of p.data)
                row.forEach((v, j) => { if (!isNumeric(j))
                    return; const n = numeric(v); if (Number.isFinite(n)) {
                    ranges[j][0] = Math.min(ranges[j][0], n);
                    ranges[j][1] = Math.max(ranges[j][1], n);
                    all[0] = Math.min(all[0], n);
                    all[1] = Math.max(all[1], n);
                } });
            function colorize(el, c) { el.classList.toggle('colored', !!c); if (c) {
                el.style.setProperty('--cell-bg', c);
                el.style.setProperty('--cell-fg', PWAppearance.contrast(c));
            }
            else {
                el.style.removeProperty('--cell-bg');
                el.style.removeProperty('--cell-fg');
            } }
            Array.from(table.tHead.rows[0].cells).slice(1).forEach((el, j) => colorize(el, settings.columns[p.c + j]));
            Array.from(table.tBodies[0].rows).forEach((tr, i) => { colorize(tr.cells[0], settings.rows[p.r + i]); Array.from(tr.cells).slice(1).forEach((el, j) => { const raw = p.data[i][j], n = isNumeric(j) ? numeric(raw) : NaN; const r = settings.heat === 'page' ? all : ranges[j]; const scale = Math.max(Math.abs(r[0]), Math.abs(r[1]), 1); const fraction = Number.isFinite(n) && Number.isFinite(r[0]) ? (r[1] === r[0] ? .5 : Number.isFinite(r[1] - r[0]) ? (n - r[0]) / (r[1] - r[0]) : (n / scale - r[0] / scale) / (r[1] / scale - r[0] / scale)) : null; let c = settings.cells[`${p.r + i},${p.c + j}`] || settings.rows[p.r + i] || settings.columns[p.c + j]; if (!c && settings.heat !== 'none' && fraction !== null)
                c = PWAppearance.mix(settings.low, settings.high, fraction); colorize(el, c); if (!el.firstElementChild)
                el.textContent = fmt(raw, isNumeric(j)); el.title = raw; el.classList.toggle('bar-cell', settings.bars && fraction !== null); if (fraction !== null)
                el.style.setProperty('--bar-width', Math.round(fraction * 100) + '%'); }); });
        }
        return { decorate, format: fmt };
    }
    return { install };
})();
