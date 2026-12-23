'use strict';
// Store only bounded cosmetic preferences, never variable contents.
const colors = new Set(['Viridis', 'Cividis', 'Plasma', 'Inferno', 'Magma', 'Turbo', 'Blues', 'RdBu', 'Greys', 'YlGnBu', 'Jet', 'Hot']);
const hex = x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : undefined;
const pick = (x, values) => values.includes(x) ? x : undefined;
// Allowlist preference keys and validate colors and numeric ranges before persistence.
function sanitize(scope, input) {
    const x = input && typeof input === 'object' && !Array.isArray(input) ? input : {}, out = {};
    const assign = (k, v) => { if (v !== undefined)
        out[k] = v; };
    const color = k => assign(k, hex(x[k]));
    const flag = k => assign(k, typeof x[k] === 'boolean' ? x[k] : undefined);
    const num = (k, min, max) => assign(k, typeof x[k] === 'number' && Number.isFinite(x[k]) ? Math.min(max, Math.max(min, x[k])) : undefined);
    if (scope === 'global') {
        for (const k of ['accent', 'surface', 'text', 'header', 'gridline', 'positive', 'negative'])
            color(k);
        assign('theme', pick(x.theme, ['system', 'midnight', 'paper', 'ocean', 'forest', 'custom']));
        assign('density', pick(x.density, ['compact', 'comfortable', 'spacious']));
        num('fontSize', 11, 20);
        flag('customAccent');
        flag('stripe');
    }
    else if (scope === 'grid') {
        for (const k of ['columns', 'rows', 'cells']) {
            const map = {};
            for (const [id, v] of Object.entries(x[k] || {}).slice(0, 512)) {
                if (/^(?:0|[1-9]\d{0,14})(?:,(?:0|[1-9]\d{0,14}))?$/.test(id) && hex(v))
                    map[id] = hex(v);
            }
            out[k] = map;
        }
        assign('heat', pick(x.heat, ['none', 'column', 'page']));
        assign('format', pick(x.format, ['raw', 'fixed', 'scientific', 'significant']));
        num('digits', 0, 12);
        color('low');
        color('high');
        flag('bars');
    }
    else if (scope === 'plot' || scope === 'report') {
        for (const k of ['paper', 'plotBg', 'font', 'gridColor', 'axisColor', 'color'])
            color(k);
        for (const k of ['logx', 'logy', 'legend', 'grid', 'reverse', 'customBg', 'customFont', 'customGrid', 'customAxes', 'customScale', 'customSeries'])
            flag(k);
        for (const k of ['title', 'x', 'y', 'z'])
            if (typeof x[k] === 'string')
                assign(k, x[k].slice(0, 200));
        assign('scale', colors.has(x.scale) ? x.scale : undefined);
        assign('dash', pick(x.dash, ['solid', 'dot', 'dash', 'longdash', 'dashdot']));
        assign('marker', pick(x.marker, ['circle', 'square', 'diamond', 'cross', 'x', 'triangle-up']));
        num('width', 1, 12);
        num('markerSize', 2, 24);
        num('opacity', 0.15, 1);
        num('fontSize', 10, 24);
        num('bins', 5, 100);
        if (Array.isArray(x.series))
            out.series = x.series.slice(0, 16).map(v => hex(v) || null);
    }
    return out;
}
// Bound stored profiles and scope them to a session, variable and view type.
function createAppearance(state) {
    const storageKey = 'pydatastudio.appearance.v1', saved = state?.get(storageKey), prefs = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    const key = (scope, session, name) => scope === 'global' ? 'global' : JSON.stringify([scope, session, name]);
    return { get(scope, session, name) { return sanitize(scope, prefs[key(scope, session, name)]); }, async set(scope, session, name, value) { const id = key(scope, session, name); delete prefs[id]; if (value !== null)
            prefs[id] = sanitize(scope, value); const keys = Object.keys(prefs).filter(k => k !== 'global'); while (keys.length > 100)
            delete prefs[keys.shift()]; await state?.update(storageKey, prefs); } };
}
module.exports = { sanitize, createAppearance };
