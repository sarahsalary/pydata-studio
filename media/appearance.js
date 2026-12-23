/* Shared theme controls. Color choices never alter Python values. */
'use strict';
// Shared controls derive CSS custom properties from the selected preset or custom palette.
const PWAppearance = (() => {
    const presets = { system: {}, midnight: { surface: '#101827', text: '#e6edf7', header: '#1c2a40', gridline: '#34445e', accent: '#70a5ff', positive: '#48c9a0', negative: '#ff8c9b' }, paper: { surface: '#f8fafc', text: '#192c43', header: '#e5edf7', gridline: '#c7d4e4', accent: '#315fbe', positive: '#087a60', negative: '#b42345' }, ocean: { surface: '#092c3c', text: '#e1f4f8', header: '#123e50', gridline: '#305968', accent: '#42d5dc', positive: '#72e0ab', negative: '#ffad9e' }, forest: { surface: '#142820', text: '#e9f4e9', header: '#233c30', gridline: '#3c5648', accent: '#8bce80', positive: '#a0e3ab', negative: '#ffa8a8' } };
    const defaults = { theme: 'system', density: 'comfortable', fontSize: 13, stripe: true, customAccent: false, accent: '#397cce', surface: '#172335', text: '#edf3fb', header: '#27384f', gridline: '#43536b', positive: '#4bc5a2', negative: '#ff8796' };
    const css = (k) => getComputedStyle(document.body).getPropertyValue('--pw-' + k).trim() || getComputedStyle(document.body).getPropertyValue('--vscode-' + ({ surface: 'editor-background', text: 'foreground', header: 'sideBar-background', gridline: 'panel-border', accent: 'button-background' }[k] || k)).trim();
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    function contrast(h) { const l = rgb(h).map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4).reduce((a, n, i) => a + n * [.2126, .7152, .0722][i], 0); return l > .179 ? '#111827' : '#ffffff'; }
    function mix(a, b, t) { return '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join(''); }
    function control(parent, label, type, value, opts = {}) { const l = document.createElement('label'); l.className = 'style-field'; const s = document.createElement('span'); s.textContent = label; l.append(s); const input = document.createElement(type === 'select' ? 'select' : 'input'); if (type === 'select') {
        for (const [v, title] of Object.entries(opts.options)) {
            const o = document.createElement('option');
            o.value = v;
            o.textContent = title;
            input.append(o);
        }
    }
    else {
        input.type = type;
        if (opts.min !== undefined)
            input.min = opts.min;
        if (opts.max !== undefined)
            input.max = opts.max;
        if (opts.step !== undefined)
            input.step = opts.step;
    } if (opts.id)
        input.id = opts.id; if (type === 'checkbox')
        input.checked = !!value;
    else
        input.value = value; input.setAttribute('aria-label', label); l.append(input); parent.append(l); return input; }
    function button(parent, title, fn, id) { const b = document.createElement('button'); b.type = 'button'; b.textContent = title; if (id)
        b.id = id; b.onclick = fn; parent.append(b); return b; }
    function install(api, onChange = () => { }) {
        let settings = { ...defaults };
        const panel = document.createElement('details');
        panel.className = 'appearance-panel';
        panel.id = 'appearancePanel';
        const summary = document.createElement('summary');
        summary.textContent = 'Appearance';
        panel.append(summary);
        const controls = document.createElement('div');
        controls.className = 'style-controls';
        panel.append(controls);
        document.querySelector('header').after(panel);
        function apply() { const theme = settings.theme; const p = theme === 'custom' ? settings : (presets[theme] || {}); const root = document.documentElement; for (const k of ['surface', 'text', 'header', 'gridline', 'accent', 'positive', 'negative']) {
            root.style.removeProperty('--pw-' + k);
            if (p[k])
                root.style.setProperty('--pw-' + k, p[k]);
        } if (settings.customAccent)
            root.style.setProperty('--pw-accent', settings.accent); root.style.setProperty('--pw-font-size', settings.fontSize + 'px'); root.style.setProperty('--pw-pad', ({ compact: '4px', comfortable: '7px', spacious: '11px' })[settings.density] || '7px'); document.body.classList.toggle('no-stripe', !settings.stripe); document.body.dataset.pwTheme = theme; const accent = css('accent'); if (/^#[0-9a-f]{6}$/i.test(accent))
            root.style.setProperty('--pw-accent-text', contrast(accent));
        else
            root.style.removeProperty('--pw-accent-text'); onChange(settings); }
        function save() { apply(); api.postMessage({ op: 'appearanceSet', scope: 'global', value: settings }); }
        function build() {
            controls.replaceChildren();
            const theme = control(controls, 'Palette', 'select', settings.theme, { id: 'themeChoice', options: { system: 'Follow VS Code', midnight: 'Midnight', paper: 'Paper', ocean: 'Ocean', forest: 'Forest', custom: 'Custom' } });
            theme.onchange = () => { settings.theme = theme.value; build(); save(); };
            const accent = control(controls, 'Override accent', 'checkbox', settings.customAccent);
            accent.onchange = () => { settings.customAccent = accent.checked; build(); save(); };
            if (settings.customAccent || settings.theme === 'custom') {
                const c = control(controls, 'Accent', 'color', settings.accent, { id: 'themeAccent' });
                c.onchange = () => { settings.accent = c.value; save(); };
            }
            if (settings.theme === 'custom') {
                for (const [k, l] of Object.entries({ surface: 'Background', text: 'Text', header: 'Headers', gridline: 'Borders', positive: 'Positive', negative: 'Negative' })) {
                    const c = control(controls, l, 'color', settings[k]);
                    c.onchange = () => { settings[k] = c.value; save(); };
                }
            }
            const density = control(controls, 'Density', 'select', settings.density, { options: { compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious' } });
            density.onchange = () => { settings.density = density.value; save(); };
            const size = control(controls, 'Font size', 'number', settings.fontSize, { min: 11, max: 20 });
            size.onchange = () => { settings.fontSize = Math.min(20, Math.max(11, Number(size.value) || 13)); save(); };
            const stripe = control(controls, 'Alternating rows', 'checkbox', settings.stripe);
            stripe.onchange = () => { settings.stripe = stripe.checked; save(); };
            button(controls, 'Reset appearance', () => { settings = { ...defaults }; build(); apply(); api.postMessage({ op: 'appearanceSet', scope: 'global', value: null }); });
        }
        window.addEventListener('message', e => { if (e.data.appearance?.scope === 'global') {
            settings = { ...defaults, ...e.data.appearance.value };
            build();
            apply();
        } });
        build();
        apply();
        return { get: () => settings };
    }
    return { install, control, button, css, contrast, mix };
})();
