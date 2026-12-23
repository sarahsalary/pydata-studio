'use strict';
const vs = require('vscode'), path = require('path'), cp = require('child_process'), fs = require('fs'), crypto = require('crypto');
const { advance, eligible } = require('./review-reminder');
const { cells } = require('./cells');
const { bindWorker } = require('./transport');
const { createAppearance } = require('./appearance');
const { jupyterReport, debugReport } = require('./integrations');
// Extension activation owns all VS Code resources and one active worker at a time.
function activate(ctx) {
    const win = vs.window, commands = vs.commands, store = ctx.subscriptions, out = win.createOutputChannel('PyData Studio');
    let items = [], session, side, tail = Promise.resolve(), generation = 0;
    const grids = new Map(), plots = new Map(), reports = new Map(), sessions = new Map();
    let sessionName = 'Default', busy = 0, busySince = 0;
    const appearances = createAppearance(ctx.workspaceState);
    // Cosmetic state is shared globally and scoped per session and variable for local overrides.
    function sendAppearance(w, scope, name) { w?.postMessage({ appearance: { scope, value: appearances.get(scope, sessionName, name) } }); }
    async function setAppearance(w, msg, scope, name) { if (msg.scope === 'global') {
        await appearances.set('global', sessionName, '', msg.value);
        for (const target of [side, ...grids.keys(), ...plots.keys(), ...reports.keys()])
            if (target?.webview !== w)
                sendAppearance(target?.webview, 'global', '');
    }
    else if (msg.scope === scope && scope !== 'global') {
        await appearances.set(scope, sessionName, name, msg.value);
    } }
    function readyAppearance(w, scope, name) { sendAppearance(w, 'global', ''); if (scope !== 'global')
        sendAppearance(w, scope, name); }
    async function sample() { const content = fs.readFileSync(ctx.asAbsolutePath('examples/advanced_workspace.py'), 'utf8'); const doc = await vs.workspace.openTextDocument({ language: 'python', content }); await win.showTextDocument(doc); }
    const sync = (statusOnly = false) => side?.webview.postMessage({ ...(statusOnly ? {} : { items }), running: !!session, sessionName, busy: busy > 0, busySince });
    const config = uri => vs.workspace.getConfiguration('pydatastudio', uri);
    // Substitute only known resource URIs and a fresh CSP nonce into bundled HTML.
    function html(file, w) {
        const nonce = crypto.randomBytes(18).toString('hex');
        let text = fs.readFileSync(ctx.asAbsolutePath(file), 'utf8').replaceAll('NONCE_TOKEN', nonce).replaceAll('CSP_SOURCE', w.cspSource || '');
        for (const f of ['ui.css', 'sidebar.js', 'grid.js', 'plot.js', 'plotly.min.js', 'report.js', 'appearance.js', 'grid-style.js', 'scroll.js'])
            if (text.includes('MEDIA_' + f))
                text = text.replaceAll('MEDIA_' + f, String(w.asWebviewUri?.(vs.Uri.file(ctx.asAbsolutePath('media/' + f))) || ''));
        return text;
    }
    const options = () => ({ enableScripts: true, retainContextWhenHidden: true, localResourceRoots: vs.Uri ? [vs.Uri.file(ctx.asAbsolutePath('media'))] : [] });
    const error = e => win.showErrorMessage(String(e.message || e));
    // Native dialogs yield to the event loop. A session switch while a dialog is
    // open invalidates its variable names, checkpoint IDs and replacement consent.
    function sessionGuard() {
        const epoch = generation, owner = sessionName;
        return () => {
            if (epoch !== generation || owner !== sessionName)
                throw Error('Python session changed. Retry the action in the current session.');
        };
    }
    store.push(out, win.registerWebviewViewProvider('pydatastudio.variables', { resolveWebviewView(view) { side = view; view.onDidDispose(() => { if (side === view)
            side = undefined; }); view.webview.options = options(); view.webview.onDidReceiveMessage(m => { if (m.op === 'appearanceSet')
            return setAppearance(view.webview, m, 'global', '').catch(error); if (m.op === 'ready')
            readyAppearance(view.webview, 'global', ''); return action(m).catch(error); }); view.webview.html = html('sidebar.html', view.webview); } }));
    // Dispose views on session changes so stale controls cannot edit a different namespace.
    function closePanels() { for (const p of [...grids.keys(), ...plots.keys(), ...reports.keys()])
        p.dispose(); grids.clear(); plots.clear(); reports.clear(); }
    function clear() { generation++; const s = session; session = undefined; if (s) {
        s.fail(Error('Session stopped'));
        s.child.kill();
    } items = []; sessions.delete(sessionName); closePanels(); sync(); }
    store.push({ dispose() { clear(); for (const entry of sessions.values()) {
            entry.session?.fail(Error('Extension stopped'));
            entry.session?.child.kill();
        } sessions.clear(); } });
    // Serialize session changes with pending work; inactive workers retain their namespaces.
    async function switchSession(create) {
        const guard = sessionGuard();
        let next;
        if (create) {
            next = await input('New session name', 'Session ' + (sessions.size + 2));
            if (!next)
                return;
            if (next === sessionName || sessions.has(next))
                throw Error('Choose a unique session name');
            if (sessions.size >= 7)
                throw Error('At most eight sessions per window; close an unused session.');
            if (next.length > 60)
                throw Error('Session name too long');
        }
        else {
            next = await choose('Switch Python session', [sessionName, ...sessions.keys()]);
            if (!next || next === sessionName)
                return;
        }
        guard();
        return queue(async () => { generation++; sessions.set(sessionName, { session, items }); const entry = sessions.get(next); sessions.delete(next); sessionName = next; session = entry?.session; items = entry?.items || []; closePanels(); sync(); if (session)
            await ask({ op: 'list' }); });
    }
    async function closeSession() { const guard = sessionGuard(); const name = await choose('Close a Python session', [sessionName, ...sessions.keys()]); if (!name || !await confirm('Close ' + name + ' and discard its live variables?'))
        return; guard(); return queue(async () => { if (name === sessionName) {
        clear();
        const next = sessions.keys().next().value;
        if (next !== undefined) {
            const entry = sessions.get(next);
            sessions.delete(next);
            sessionName = next;
            session = entry.session;
            items = entry.items;
            sync();
        }
    }
    else {
        const entry = sessions.get(name);
        sessions.delete(name);
        entry?.session?.fail(Error('Session closed'));
        entry?.session?.child.kill();
    } }); }
    // A native import interrupted in-place can leave extension modules unusable.
    // Terminate the owning worker instead; the next run starts a clean process.
    async function interrupt() {
        if (!session || !busy) return;
        out.appendLine('Execution cancelled. The Python process was stopped; live variables were discarded.');
        clear();
        win.showInformationMessage?.('Python stopped safely. Run again to start a clean session. Unsaved variables were discarded.');
    }
    // Resolve the interpreter lazily and use a private JSON-lines subprocess protocol.
    async function resolvePython(uri) {
        if (!vs.workspace.isTrusted)
            throw Error('Use a trusted workspace.');
        let exe = config(uri).get('pythonPath');
        const py = vs.extensions.getExtension('ms-python.python');
        if (!exe && py) {
            try {
                const env = (await py.activate()).environments;
                exe = (await env.resolveEnvironment(env.getActiveEnvironmentPath(uri)))?.executable?.uri?.fsPath;
            }
            catch { }
        }
        if (!exe) {
            const roots = [uri?.scheme === 'file' ? path.dirname(uri.fsPath) : undefined, vs.workspace.workspaceFolders?.[0]?.uri.fsPath].filter(Boolean);
            for (const root of roots) {
                for (const env of ['.venv', 'venv']) {
                    const candidate = path.join(root, env, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
                    if (fs.existsSync(candidate)) {
                        exe = candidate;
                        break;
                    }
                }
                if (exe)
                    break;
            }
        }
        exe = exe || (process.platform === 'win32' ? 'python' : 'python3');
        return exe;
    }
    async function start(uri) {
        if (session) return session;
        const epoch = generation;
        const exe = await resolvePython(uri);
        if (epoch !== generation) throw Error('Session stopped');
        if (!vs.workspace.isTrusted)
            throw Error('Use a trusted workspace.');
        const cwd = uri?.scheme === 'file' ? path.dirname(uri.fsPath) : vs.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const child = cp.spawn(exe, ['-u', '-X', 'utf8', ctx.asAbsolutePath('kernel.py'), '--serial-worker'], { cwd, windowsHide: true });
        const s = bindWorker(child, ended);
        session = s;
        out.appendLine('Python • ' + exe + ' ' + (cwd || ''));
        function ended(e) {
            if (session === s) {
                clear();
                out.appendLine(e.message);
                out.show(true);
            } else {
                // A failed inactive worker must not leave a stale namespace in its session.
                for (const entry of sessions.values()) {
                    if (entry.session === s) {
                        entry.session = undefined;
                        entry.items = [];
                    }
                }
                child.kill();
            }
        }
        child.stderr.setEncoding('utf8').on('data', t => out.append(t));
        return s;
    }
    // Apply replies only to their owning session and forward errors to the output channel.
    async function ask(q, uri) { if (!vs.workspace.isTrusted)
        throw Error('Use a trusted workspace.'); const s = await start(uri); if (!busy) busySince = Date.now(); busy++; sync(true); let m; try {
        // A bounded wait prevents a hung native import from blocking the UI forever.
        const configured = config(uri).get('requestTimeoutSeconds');
        const seconds = typeof configured === 'number' && configured >= 0 ? configured : 60;
        let timer;
        try {
            m = await Promise.race([s.send(q), new Promise((_, reject) => {
                if (seconds > 0) timer = setTimeout(() => {
                    const e = Error(`Python request exceeded ${seconds} seconds. Session stopped; unsaved variables were discarded.`);
                    out.appendLine(e.message); if (session === s) clear(); reject(e); error(e);
                }, seconds * 1000);
            })]);
        } finally { clearTimeout(timer); }
    }
    finally {
        busy--; if (!busy) busySince = 0;
        sync(true);
    } if (session !== s)
        return; if (m.items) {
        items = m.items;
        sync();
    } if (m.output || m.error) {
        out.append(m.output || '');
        if (m.error)
            out.appendLine(m.error);
        out.show(true);
    } if (m.error)
        error(m.error.trim().split('\n').pop()); return m; }
    // Capture the generation and session owner so stale queued jobs are skipped.
    function queue(job) { const epoch = generation, owner = sessionName; tail = tail.then(() => epoch === generation && owner === sessionName ? job() : undefined).catch(e => { if (epoch === generation)
        error(e); }); return tail; }
    // Refresh only the requested panel for navigation, or all live panels after mutations.
    async function render(editPanel, editError, onlyPanel) {
        for (const [p, g] of grids) {
            if (onlyPanel && p !== onlyPanel)
                continue;
            if (!items.some(x => x.name === g.name && x.kind !== 'other')) {
                p.dispose();
                continue;
            }
            const m = await ask({ ...g, op: 'page', details: false });
            if (grids.has(p) && m?.page)
                p.webview.postMessage(p === editPanel && editError ? { ...m.page, editError } : m.page);
            else if (grids.has(p) && m?.error)
                p.webview.postMessage({ gridError: m.error.trim().split('\n').pop() });
        }
        for (const [p, q] of plots) {
            if (onlyPanel && p !== onlyPanel)
                continue;
            if (!items.some(x => x.name === q.name)) {
                p.dispose();
                continue;
            }
            const m = await ask(q);
            if (plots.has(p) && m?.plot) {
                if (q.overlay) {
                    const second = await ask({ ...q, name: q.overlay, index: q.overlayIndex, axis: 'column', overlay: undefined });
                    if (second?.plot) {
                        m.plot.traces[0].name = q.name;
                        m.plot.traces.push(...second.plot.traces.map(t => ({ ...t, name: q.overlay })));
                        m.plot.code = m.plot.code.replace(/plt\.(plot|scatter)\(x, a\)/, (_, fn) => `plt.${fn}(x, a, label=${JSON.stringify(q.name)})`).replace(/plt\.show\(\)\s*$/, '') + '\n' + second.plot.code.replace(/plt\.(plot|scatter)\(x, a\)/, (_, fn) => `plt.${fn}(x, a, label=${JSON.stringify(q.overlay)})`).replace(/plt\.show\(\)\s*$/, '') + '\nplt.legend()\nplt.show()\n';
                    }
                }
                if (plots.has(p)) p.webview.postMessage(m.plot);
            }
            else if (plots.has(p) && m?.error)
                p.webview.postMessage({ plotError: m.error.trim().split('\n').pop() });
        }
    }
    // Reuse an existing grid per variable and validate incoming messages against its binding.
    function show(name, column = vs.ViewColumn.Beside) {
        if (!items.some(x => x.name === name && x.kind !== 'other'))
            return;
        for (const [p, g] of grids)
            if (g.name === name) {
                p.reveal?.(column, true);
                return p;
            }
        const p = win.createWebviewPanel('pydatastudio.matrix', name + ' • PyData Studio', { viewColumn: column, preserveFocus: true }, options());
        grids.set(p, { name, r: 0, c: 0, l: 0 });
        p.onDidDispose(() => grids.delete(p));
        p.webview.onDidReceiveMessage(m => { const g = grids.get(p); if (!g)
            return; if (m.op === 'appearanceSet')
            return setAppearance(p.webview, m, 'grid', g.name).catch(error); if (m.op === 'ready') {
            readyAppearance(p.webview, 'grid', g.name);
            return queue(() => render(undefined, undefined, p));
        } if (m.name !== g.name)
            return; if (m.op === 'page') {
            Object.assign(g, { r: m.r, c: m.c, l: m.l });
            return queue(() => render(undefined, undefined, p));
        } if (['set', 'undo', 'paste'].includes(m.op))
            return queue(async () => {
                if (!grids.has(p)) return;
                try {
                    const result = await ask(m);
                    await render(p, result?.error?.trim().split('\n').pop());
                } catch (e) {
                    if (grids.has(p)) p.webview.postMessage({ gridError: String(e.message || e) });
                    throw e;
                }
            }); if (m.op === 'copy')
            return vs.env.clipboard.writeText(m.text); return action(m).catch(error); });
        p.webview.html = html('grid.html', p.webview);
        return p;
    }
    async function choose(prompt, choices) { return win.showQuickPick(choices, { placeHolder: prompt }); }
    async function input(prompt, value = '') { return win.showInputBox({ prompt, value }); }
    async function confirm(text) { return await win.showWarningMessage(text, { modal: true }, 'Continue') === 'Continue'; }
    async function compare(name) { const guard = sessionGuard(); const names = items.filter(x => x.kind !== 'other').map(x => x.name); name = name || await choose('First variable', names); if (!name)
        return; const other = await choose('Second variable', names.filter(n => n !== name)); if (!other)
        return; guard(); const a = show(name, vs.ViewColumn.One); a?.reveal?.(vs.ViewColumn.One, true); const column = vs.ViewColumn.Two ?? vs.ViewColumn.Beside; const b = show(other, column); b?.reveal?.(column, true); }
    // Validate a bounded image payload before asking the user where to save it.
    async function savePlotImage(msg) { const format = msg.format; if (!['png', 'svg'].includes(format) || typeof msg.data !== 'string' || msg.data.length > 24000000)
        throw Error('Invalid plot image'); const match = /^data:image\/(png|svg\+xml)(;base64)?,(.*)$/s.exec(msg.data); if (!match || match[1] !== (format === 'png' ? 'png' : 'svg+xml'))
        throw Error('Invalid image format'); const bytes = match[2] ? Buffer.from(match[3], 'base64') : Buffer.from(decodeURIComponent(match[3]), 'utf8'); const target = await win.showSaveDialog({ filters: { [format.toUpperCase()]: [format] }, defaultUri: vs.Uri.file(path.join(vs.workspace.workspaceFolders?.[0]?.uri.fsPath || require('os').homedir(), 'pydatastudio-plot.' + format)) }); if (target)
        await vs.workspace.fs.writeFile(target, bytes); }
    // Collect plot parameters in native VS Code prompts; Python prepares the actual data.
    async function plot(name, mode, index, axis, layer) {
        const guard = sessionGuard();
        const item = items.find(x => x.name === name);
        if (!item)
            return;
        mode = mode || await choose('Plot type', index !== undefined ? ['line', 'scatter', 'hist'] : ['heatmap', 'line', 'scatter', 'hist', 'surface']);
        if (!mode)
            return;
        const q = { op: 'plot', name, mode, layer: layer || 0 };
        if (['frame', 'polars'].includes(item.kind) && ['line', 'scatter', 'hist'].includes(mode)) {
            if (index === undefined) {
                axis = await choose('Select data', ['column', 'row']);
                if (!axis)
                    return;
                const s = await input('Zero-based ' + axis + ' index', '0');
                if (s === undefined)
                    return;
                index = Number(s);
                if (!Number.isInteger(index) || index < 0)
                    throw Error('Invalid index');
            }
            q.index = index;
            q.axis = axis || 'column';
        }
        if (mode === 'surface') {
            const option = await choose('Surface source', ['Matrix / selected layer', 'Outer product of two vectors']);
            if (!option)
                return;
            if (option.startsWith('Outer')) {
                q.other = await choose('Second vector', items.map(x => x.name));
                if (!q.other)
                    return;
            }
        }
        if (['surface', 'heatmap'].includes(mode) && layer === undefined && !q.other) {
            const s = await input('Layer index (0 for a 2D matrix)', '0');
            if (s === undefined)
                return;
            q.layer = Number(s);
        }
        guard();
        return queue(async () => { const m = await ask(q); if (!m?.plot)
            return; const p = win.createWebviewPanel('pydatastudio.plot', name + ' • PyData Studio Plot', vs.ViewColumn.Beside, options()); plots.set(p, q); p.onDidDispose(() => plots.delete(p)); p.webview.onDidReceiveMessage(msg => { if (msg.op === 'appearanceSet')
            return setAppearance(p.webview, msg, 'plot', q.name + '|' + q.mode).catch(error); if (msg.op === 'ready') {
            readyAppearance(p.webview, 'plot', q.name + '|' + q.mode);
            return queue(() => render(undefined, undefined, p));
        } if (msg.op === 'copy')
            return vs.env.clipboard.writeText(String(msg.text)); if (msg.op === 'saveImage')
            return savePlotImage(msg).catch(error); if (msg.op === 'overlay')
            return (async () => { const guard = sessionGuard(); if (!plots.has(p)) return; if (!['line', 'scatter'].includes(q.mode))
                throw Error('Overlay is available for line and scatter plots'); const n = await choose('Add numeric vector or DataFrame column', ['Remove overlay', ...items.filter(x => x.name !== q.name && x.kind !== 'other').map(x => x.name)]); if (!n)
                return; guard(); if (!plots.has(p)) return; if (n === 'Remove overlay') {
                delete q.overlay;
                delete q.overlayIndex;
            }
            else {
                const item = items.find(x => x.name === n);
                let ix;
                if (['frame', 'polars'].includes(item.kind)) {
                    const m = await queue(() => ask({ op: 'columns', name: n }));
                    if (!m?.columns)
                        return;
                    const c = await choose('Column', m.columns.map((x, i) => `${i}: ${x}`));
                    if (c === undefined)
                        return;
                    ix = Number(c.split(':')[0]);
                }
                guard(); if (!plots.has(p)) return;
                q.overlay = n;
                q.overlayIndex = ix;
            } return queue(render); })().catch(error); }); p.webview.html = html('plot.html', p.webview); });
    }
    // Quick commands accept a small grammar rather than arbitrary Python evaluation.
    async function quick(text) {
        const guard = sessionGuard();
        const match = /^:(sum|plot|hist|head)\s+([^\s.]+)(?:\.(.+))?\s*$/.exec(text.trim());
        if (!match)
            throw Error('Use :sum A, :plot A, :hist df.value or :head df');
        let [, action, name, column] = match;
        if (!items.some(x => x.name === name))
            throw Error('Unknown variable');
        let ix;
        if (column !== undefined) {
            const m = await queue(() => ask({ op: 'columns', name }));
            if (!m?.columns)
                return;
            ix = m.columns.indexOf(column);
            if (ix < 0)
                throw Error('Column not found');
        }
        guard();
        if (action === 'plot' || action === 'hist') {
            const item = items.find(x => x.name === name);
            const dims = (item.shape.match(/\d+/g) || []).map(Number);
            const mode = action === 'hist' ? 'hist' : ix !== undefined ? 'line' : dims.length >= 2 && dims.slice(-2).every(n => n !== 1) ? 'heatmap' : 'line';
            return plot(name, mode, ix, 'column', 0);
        }
        if (column !== undefined)
            throw Error('Column syntax is available for plotting');
        return queue(() => ask({ op: 'quick', name, action }));
    }
    // Collect structured arguments and confirm replacement of an existing result variable.
    async function operation(name) {
        const guard = sessionGuard();
        const item = items.find(x => x.name === name);
        const frame = item?.kind === 'frame';
        const choices = frame ? ['slice', 'reshape', 'flatten', 'transpose', 'filter', 'sort', 'dropna', 'fillna', 'describe', 'replace', 'correlation'] : ['slice', 'reshape', 'flatten', 'transpose', 'matmul', 'inverse', 'eigenvalues', 'norm', 'determinant', 'replace', 'fft', 'moving_average', 'detrend', 'correlation'];
        const a = await choose('Variable operation', choices);
        if (!a)
            return;
        let arg = '';
        if (a === 'fft')
            arg = await input('Sampling frequency in Hz', '1000');
        if (a === 'moving_average')
            arg = await input('Moving average window (samples)', '5');
        if (a === 'slice')
            arg = await input('Slice (zero-based; e.g. :, 1:4)', ':');
        if (a === 'reshape')
            arg = await input('Shape tuple, e.g. (3, 4)', '(-1,)');
        if (a === 'matmul')
            arg = await choose('Right-hand matrix', items.map(x => x.name));
        if (a === 'fillna')
            arg = await input('Python literal for missing values', '0');
        if (['filter', 'sort'].includes(a)) {
            guard();
            const m = await queue(() => ask({ op: 'columns', name }));
            if (!m?.columns)
                return;
            const col = await choose('Column', m.columns.map((x, i) => `${i}: ${x}`));
            if (col === undefined)
                return;
            const column = Number(col.split(':')[0]);
            if (a === 'filter') {
                const operator = await choose('Operator', ['==', '!=', '>', '>=', '<', '<=']);
                if (!operator)
                    return;
                const value = await input('JSON value (e.g. 10 or "text")', '10');
                if (value === undefined)
                    return;
                arg = JSON.stringify({ column, operator, value: JSON.parse(value) });
            }
            else {
                const order = await choose('Order', ['Ascending', 'Descending']);
                if (!order)
                    return;
                arg = JSON.stringify({ column, ascending: order === 'Ascending' });
            }
        }
        if (a === 'replace') {
            const old = await input('Find exact value (JSON)', '0');
            if (old === undefined)
                return;
            const value = await input('Replacement (JSON)', '1');
            if (value === undefined)
                return;
            arg = JSON.stringify({ old: JSON.parse(old), new: JSON.parse(value) });
        }
        if (arg === undefined)
            return;
        const target = await input('Result variable name', name + '_' + a);
        if (!target)
            return;
        const replace = items.some(x => x.name === target);
        if (replace && !await confirm('Replace ' + target + '?'))
            return;
        guard();
        return mutate({ op: 'operation', name, action: a, arg, target, replace });
    }
    // Apply a namespace change, update renamed view bindings, then refresh live panels.
    async function mutate(q) { return queue(async () => { const m = await ask(q); if (m?.note)
        win.showInformationMessage(m.note); if (m && !m.error && q.op === 'rename') {
        for (const [p, g] of grids)
            if (g.name === q.name) {
                g.name = q.target;
                p.title = q.target + ' • PyData Studio';
            }
        for (const [p, g] of plots) {
            if (g.name === q.name) {
                g.name = q.target;
                p.title = q.target + ' • Plot';
            }
            if (g.other === q.name)
                g.other = q.target;
            if (g.overlay === q.name)
                g.overlay = q.target;
        }
    } await render(); }); }
    // Choose explicit import/export files and preserve user confirmation for replacement.
    async function transfer(op, name, layer) {
        const guard = sessionGuard();
        const filters = op === 'export' ? { 'CSV': ['csv'], 'Excel': ['xlsx'], 'JSON': ['json'], 'LaTeX': ['tex'], 'Markdown': ['md'], 'MATLAB': ['mat'] } : { 'Data files': ['csv', 'xlsx', 'mat'] };
        const uri = op === 'export' ? await win.showSaveDialog({ filters }) : (await win.showOpenDialog({ filters, canSelectMany: false }))?.[0];
        if (!uri)
            return;
        const q = { op, name, path: uri.fsPath, layer: layer || 0 };
        if (op === 'import' && path.extname(uri.fsPath).toLowerCase() !== '.mat') {
            q.target = await input('New or existing variable name', name || 'data');
            if (!q.target)
                return;
            q.replace = items.some(x => x.name === q.target);
            if (q.replace && !await confirm('Replace ' + q.target + '?'))
                return;
            const type = await choose('Import as', ['DataFrame', 'NumPy array']);
            if (!type)
                return;
            q.asArray = type === 'NumPy array';
            const header = await choose('First row', ['Column headers', 'Data']);
            if (!header)
                return;
            q.header = header === 'Column headers';
            if (path.extname(uri.fsPath).toLowerCase() === '.xlsx') {
                const sheet = await input('Sheet index (0-based) or name', '0');
                if (sheet === undefined)
                    return;
                q.sheet = /^\d+$/.test(sheet) ? Number(sheet) : sheet;
            }
        }
        guard();
        return mutate(q);
    }
    async function checkpointHistory() { const guard = sessionGuard(); const m = await queue(() => ask({ op: 'checkpoints' })); if (!m?.checkpoints?.length)
        return win.showInformationMessage('No checkpoints yet.'); const labels = m.checkpoints.map(x => `${x.id}: ${x.name} • ${x.time}`); const label = await choose('Restore checkpoint', labels); if (!label)
        return; const id = Number(label.split(':')[0]), entry = m.checkpoints.find(x => x.id === id); const target = await input('Restore into variable', entry.name); if (!target)
        return; const replace = items.some(x => x.name === target); if (replace && !await confirm('Replace ' + target + ' with checkpoint?'))
        return; guard(); return mutate({ op: 'restore', id, target, replace }); }
    // Generate local code by default; remote generation requires opt-in and confirmation.
    async function generate(name) {
        const item = items.find(x => x.name === name);
        if (!item)
            return;
        let code = `import numpy as np\nimport matplotlib.pyplot as plt\n\n# Inspect ${name}\nprint(${name})\n`;
        if (item.kind === 'polars')
            code += `print(${name}.describe())\nprint(${name}.head())\n`;
        else if (item.kind === 'frame')
            code += `print(${name}.describe(include='all'))\n${name}.select_dtypes(include='number').hist()\nplt.show()\n`;
        else if (['array', 'list', 'tuple', 'scalar', 'torch', 'tensorflow'].includes(item.kind)) {
            const expr = name + (item.kind === 'torch' ? '.detach().cpu().numpy()' : item.kind === 'tensorflow' ? '.numpy()' : '');
            code += `a = np.asarray(${expr})\nif np.iscomplexobj(a):\n    a = np.abs(a)\nif a.dtype.kind in 'biuf':\n    print(np.nanmean(a))\n    plt.hist(a[np.isfinite(a)].ravel(), bins=30)\n    plt.show()\n`;
        }
        if (config().get('ai.enabled') && ctx.secrets) {
            const key = await ctx.secrets.get('pydatastudio.aiKey');
            if (key && await confirm('Send only the variable name, type, shape and dtype to OpenAI to generate code? No values are sent.')) {
                const res = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: config().get('ai.model'), messages: [{ role: 'system', content: 'Return only Python code for plotting and analysis. Do not execute code.' }, { role: 'user', content: JSON.stringify({ name, kind: item.kind, shape: item.shape, dtype: item.dtype }) }] }), signal: AbortSignal.timeout(30000) });
                if (!res.ok)
                    throw Error('AI request failed: HTTP ' + res.status);
                code = (await res.json()).choices[0].message.content;
            }
        }
        const doc = await vs.workspace.openTextDocument({ language: 'python', content: code });
        await win.showTextDocument(doc, vs.ViewColumn.Beside);
    }
    // Read-only reports use either the active worker or an explicitly selected external session.
    async function reportPanel(kind, name) {
        const guard = sessionGuard();
        const q = { op: kind, name };
        if (kind === 'diff') {
            const cp = await queue(() => ask({ op: 'checkpoints' }));
            const choices = [...items.filter(x => x.name !== name && x.kind !== 'other').map(x => ({ label: x.name, variable: x.name })), ...(cp?.checkpoints || []).map(x => ({ label: `Checkpoint #${x.id}: ${x.name}`, description: x.time, checkpointId: x.id }))];
            const picked = await choose('Compare with another variable or checkpoint', choices);
            if (!picked)
                return;
            if (picked.checkpointId !== undefined)
                q.checkpointId = picked.checkpointId;
            else
                q.other = picked.variable;
        }
        const external = ['jupyter', 'debug'].includes(kind);
        async function read() { if (external) {
            const report = await (kind === 'jupyter' ? jupyterReport(vs, confirm) : debugReport(vs));
            return report ? { report } : undefined;
        } return ask(q); }
        guard();
        const first = await (external ? read() : queue(read));
        guard();
        if (!first?.report)
            return;
        const panel = win.createWebviewPanel('pydatastudio.report', `${kind} • ${name || sessionName} • PyData Studio`, vs.ViewColumn.Beside, options());
        reports.set(panel, q);
        panel.onDidDispose(() => reports.delete(panel));
        panel.webview.onDidReceiveMessage(m => { if (!reports.has(panel))
            return; if (m.op === 'appearanceSet')
            return setAppearance(panel.webview, m, 'report', kind + '|' + (name || '')).catch(error); if (m.op === 'copy')
            return vs.env.clipboard.writeText(String(m.text)); if (m.op === 'ready') {
            readyAppearance(panel.webview, 'report', kind + '|' + (name || ''));
            return panel.webview.postMessage({ kind, report: first.report });
        } if (m.op === 'refresh') {
            if (kind === 'diff')
                for (const k of ['row', 'col', 'layer', 'tolerance'])
                    if (typeof m[k] === 'number')
                        q[k] = m[k];
            const work = async () => { const r = await read(); if (reports.has(panel) && r?.report)
                panel.webview.postMessage({ kind, report: r.report });
            else if (r?.error)
                panel.webview.postMessage({ error: r.error.trim().split('\n').pop() }); };
            return (external ? work() : queue(work)).catch(error);
        } });
        panel.webview.html = html('report.html', panel.webview);
    }
    // Hash session names before constructing a local recovery filename.
    function recoveryFile() { if (!ctx.storageUri)
        throw Error('Open a workspace folder first.'); return path.join(ctx.storageUri.fsPath, 'pydatastudio-recovery-' + crypto.createHash('sha256').update(sessionName).digest('hex').slice(0, 20) + '.npz'); }
    async function recover(save) { const guard = sessionGuard(); const file = recoveryFile(); if (save) {
        if (!await confirm('Store supported numeric arrays and scalars unencrypted on local disk for this session?'))
            return;
        guard();
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        return mutate({ op: 'save', path: file });
    } if (!fs.existsSync(file))
        throw Error('No recovery snapshot for this session'); if (await confirm('Restore saved arrays and scalars? Existing names will not be overwritten.')) {
        guard();
        return mutate({ op: 'load', path: file });
    } }
    async function autoRecover() { if (!ctx.storageUri || !config().get('autoRecovery') || !items.some(x => ['array', 'scalar'].includes(x.kind)))
        return; try {
        const file = recoveryFile();
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        await ask({ op: 'save', path: file });
    }
    catch (e) {
        out.appendLine('Recovery save failed: ' + e.message);
    } }
    async function deleteRecovery() { const guard = sessionGuard(); if (!ctx.storageUri)
        return; const file = recoveryFile(); if (await confirm('Delete this session recovery file?')) {
        guard();
        fs.rmSync(file, { force: true });
        win.showInformationMessage('Recovery file deleted.');
    } }
    async function action(m) {
        const guard = sessionGuard();
        const { op, name } = m;
        if (op === 'ready')
            return sync();
        if (op === 'sample')
            return sample();
        if (op === 'userGuide')
            return commands.executeCommand('pydatastudio.userGuide');
        if (op === 'interpreter')
            return handlers.interpreter();
        if (['profile', 'correlation', 'diff', 'object'].includes(op))
            return reportPanel(op, name);
        if (['diagnostics', 'jupyter', 'debug'].includes(op))
            return reportPanel(op);
        if (op === 'newSession')
            return switchSession(true);
        if (op === 'closeSession')
            return closeSession();
        if (op === 'switchSession')
            return switchSession(false);
        if (op === 'interrupt')
            return interrupt();
        if (op === 'selfTest') return selfTest();
        if (op === 'restart') return handlers.reset();
        if (op === 'recoverySave' || op === 'recoveryLoad')
            return recover(op === 'recoverySave');
        if (op === 'recoveryDelete')
            return deleteRecovery();
        if (op === 'run' || op === 'console')
            return handlers[op]();
        if (op === 'open')
            return show(name);
        if (op === 'compare')
            return compare(name);
        if (op === 'quick')
            return quick(m.text);
        if (op === 'plot')
            return plot(name, m.mode, m.index, m.axis, m.layer);
        if (op === 'operation')
            return operation(name);
        if (op === 'import' || op === 'export')
            return transfer(op, name, m.layer);
        if (op === 'restore')
            return checkpointHistory();
        if (op === 'generate')
            return generate(name);
        if (op === 'checkpoint')
            return queue(async () => { const r = await ask({ op, name }); if (r?.checkpoint)
                win.showInformationMessage('Checkpoint #' + r.checkpoint.id + ' saved'); });
        const q = { op, name };
        if (op === 'save' || op === 'load') {
            const filters = { 'NumPy workspace': ['npz'] };
            const uri = op === 'save' ? await win.showSaveDialog({ filters }) : (await win.showOpenDialog({ filters, canSelectMany: false }))?.[0];
            if (!uri)
                return;
            q.path = uri.fsPath;
        }
        else {
            if (!items.some(x => x.name === name))
                return;
            if (op === 'delete') {
                if (!await confirm('Delete ' + name + '?'))
                    return;
            }
            else if (['rename', 'duplicate', 'transpose'].includes(op)) {
                q.target = await input('New variable name', name + ({ rename: '', duplicate: '_copy', transpose: '_T' })[op]);
                if (!q.target)
                    return;
            }
            else if (op === 'stats')
                return queue(async () => { const r = await ask(q); if (r?.stats)
                    side?.webview.postMessage({ stats: r.stats, name }); });
            else
                return;
        }
        guard();
        return mutate(q);
    }
    // The reminder is non-blocking and never conditions functionality on a rating.
    let reviewPending = false;
    async function rateReview() {
        await vs.env.openExternal(vs.Uri.parse('https://marketplace.visualstudio.com/items?itemName=sarah-salary.pydata-studio&ssr=false#review-details'));
    }
    async function noteSuccessfulRun() {
        if (!ctx.globalState || !config().get('reviewReminder.enabled') || reviewPending) return;
        reviewPending = true;
        try {
            const key = 'pydatastudio.reviewUsage', now = Date.now();
            const state = advance(ctx.globalState.get(key), now);
            if (!eligible(state, now)) { await ctx.globalState.update(key, state); return; }
            state.prompts++; state.next = now + 30*86400000;
            await ctx.globalState.update(key, state);
            const choice = await win.showInformationMessage('Finding PyData Studio useful? Consider leaving an honest review.', 'Rate & Review', 'Remind Me Later', "Don't Ask Again");
            if (choice === 'Rate & Review' || choice === "Don't Ask Again") {
                state.stopped = true; await ctx.globalState.update(key, state);
            }
            if (choice === 'Rate & Review') await rateReview();
        } finally { reviewPending = false; }
    }
    // Run code through the same serialized worker and expose cancellation in VS Code.
    function submit(q, uri) { const guard = sessionGuard(); return queue(async () => { out.appendLine('▶ ' + (q.path || q.code.slice(0, 100))); out.show(true); await commands.executeCommand('pydatastudio.variables.focus', { preserveFocus: true }); guard(); const result = await win.withProgress({ location: vs.ProgressLocation.Notification ?? vs.ProgressLocation.Window, title: 'PyData Studio • Python', cancellable: true }, async (_progress, token) => { const sub = token?.onCancellationRequested(() => interrupt().catch(error)); try {
        guard();
        return await ask(q, uri);
    }
    finally {
        sub?.dispose();
    } }); if (result && !result.error && session)
        await autoRecover(); if (session)
        await render(); if (result && !result.error && session) void noteSuccessfulRun().catch(e => out.appendLine(String(e))); }); }
    // Use editor source directly without rewriting or saving the user file.
    function run(part, doc = win.activeTextEditor?.document) { if (doc?.languageId !== 'python')
        return win.showInformationMessage('Select a Python editor first.'); let code = doc.getText(), offset = 0; if (part) {
        const ed = win.activeTextEditor;
        code = ed.selection.isEmpty ? doc.lineAt(ed.selection.active.line).text : doc.getText(ed.selection);
        const lines = code.split('\n');
        // Avoid spreading potentially hundreds of thousands of selected lines as arguments.
        let n = Infinity;
        for (const line of lines) if (line.trim()) n = Math.min(n, line.match(/^\s*/)[0].length);
        if (!Number.isFinite(n)) n = 0;
        code = lines.map(x => x.slice(n)).join('\n');
        offset = ed.selection.isEmpty ? ed.selection.active.line : ed.selection.start.line;
    } return submit({ op: 'run', code, path: doc.uri.scheme === 'file' ? doc.uri.fsPath : null, offset, interactive: part }, doc.uri); }
    // Use the parsed cell range and preserve the original source-line offset.
    function runCell(uri, line) { const doc = uri ? vs.workspace.textDocuments.find(d => d.uri.toString() === uri.toString()) : win.activeTextEditor?.document; if (!doc || doc.languageId !== 'python')
        return; line = line ?? win.activeTextEditor.selection.active.line; const cell = cells(doc.getText()).find(c => line >= c.marker && line < c.end); if (!cell)
        return; return submit({ op: 'run', code: cell.code, path: doc.uri.scheme === 'file' ? doc.uri.fsPath : null, offset: cell.start, interactive: true }, doc.uri); }
    if (vs.languages)
        store.push(vs.languages.registerCodeLensProvider([{ language: 'python', scheme: 'file' }, { language: 'python', scheme: 'untitled' }], { provideCodeLenses(doc) { return cells(doc.getText()).filter(c => c.code.trim()).map(c => new vs.CodeLens(new vs.Range(c.marker, 0, c.marker, 0), { title: 'Run Cell in PyData Studio', command: 'pydatastudio.runCell', arguments: [doc.uri, c.marker] })); } }));
    if (vs.workspace.onDidSaveTextDocument)
        store.push(vs.workspace.onDidSaveTextDocument(doc => { if (vs.workspace.isTrusted && doc.languageId === 'python' && config(doc.uri).get('autoRunOnSave'))
            run(false, doc); }));
    // Run isolated checks using the same interpreter and worker launch mode as normal execution.
    let validationRunning = false, lastValidation, validationChild;
    // Terminate an active diagnostic process when the extension is disposed.
    store.push({ dispose() { validationChild?.kill(); } });
    async function exportValidation() {
        if (!lastValidation) return win.showInformationMessage('Run Complete Validation first.');
        const uri = await win.showSaveDialog({ filters: { JSON: ['json'] }, saveLabel: 'Export validation report' });
        if (uri) await vs.workspace.fs.writeFile(uri, Buffer.from(lastValidation, 'utf8'));
    }
    async function selfTest(mode = "full") {
        if (validationRunning) return;
        validationRunning = true;
        lastValidation = undefined;
        let tmp;
        try {
        tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pds-validation-'));
        const report = path.join(tmp, 'report.json');
        const uri = win.activeTextEditor?.document.uri;
        const exe = await resolvePython(uri);
        const cwd = uri?.scheme === 'file' ? path.dirname(uri.fsPath) : vs.workspace.workspaceFolders?.[0]?.uri.fsPath;
        out.show(true); out.appendLine('=== PyData Studio self-test ===');
        await win.withProgress({ location: vs.ProgressLocation.Notification ?? vs.ProgressLocation.Window, title: 'PyData Studio • Self-test (bounded checks)', cancellable: false }, async (_p, token) => {
            await new Promise(resolve => {
                const child = cp.spawn(exe, ['-u', '-X', 'utf8', ctx.asAbsolutePath('self_test.py'), '--report', report, '--mode', mode], { cwd, windowsHide: true });
                validationChild = child;
                // Bound the complete diagnostic even if an individual worker misbehaves.
                const timer = setTimeout(() => { out.appendLine('Validation deadline exceeded'); child.kill(); }, 600000);
                child.stdout.setEncoding('utf8').on('data', t => out.append(t));
                child.stderr.setEncoding('utf8').on('data', t => out.append(t));
                child.on('error', e => { out.appendLine(e.message); });
                child.on('close', code => { clearTimeout(timer); validationChild = undefined; out.appendLine('Self-test exit: ' + code); resolve(); });
            });
        });
        if (fs.existsSync(report)) lastValidation = fs.readFileSync(report, 'utf8');
        } finally { validationRunning = false; if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    const handlers = { selfTest: () => selfTest(), completeValidation: () => selfTest(), environmentHealth: () => selfTest("health"), benchmark: () => selfTest("benchmark"), exportValidation, rateReview, sample, userGuide: () => commands.executeCommand('markdown.showPreview', vs.Uri.file(ctx.asAbsolutePath('docs/USER-GUIDE.md'))), closeSession, newSession: () => switchSession(true), switchSession: () => switchSession(false), interrupt, diagnostics: () => reportPanel('diagnostics'), jupyter: () => reportPanel('jupyter'), debug: () => reportPanel('debug'), recoverySave: () => recover(true), recoveryLoad: () => recover(false), recoveryDelete: deleteRecovery, profile: async () => { const guard = sessionGuard(); const name = await choose('Inspect variable', items.map(x => x.name)); if (name) {
            guard(); return reportPanel('profile', name); } }, run: () => run(false), selection: () => run(true), runCell, show, compare, save: () => action({ op: 'save' }), load: () => action({ op: 'load' }), importData: () => transfer('import'), refresh: () => queue(async () => { await ask({ op: 'list' }); await render(); }), reset: async () => { const guard = sessionGuard(); if (session && await win.showWarningMessage('Stop Python and discard session variables?', { modal: true }, 'Stop') === 'Stop') {
            guard(); clear(); } }, console: async () => { const guard = sessionGuard(); const code = await input('Python • current session'); if (code) {
            guard();
            return submit({ op: 'run', code }, win.activeTextEditor?.document.uri); } }, filter: async () => { await commands.executeCommand('pydatastudio.variables.focus'); side?.webview.postMessage({ focus: true }); }, interpreter: async () => { const exe = await input('Absolute Python executable; blank for automatic detection', config().get('pythonPath')); if (exe === undefined)
            return; if (exe && !path.isAbsolute(exe))
            throw Error('Enter absolute path'); await config().update('pythonPath', exe, vs.ConfigurationTarget.Global); win.showInformationMessage('Applies to next session.'); }, setAIKey: async () => { const key = await win.showInputBox({ prompt: 'Optional OpenAI key; blank removes stored key', password: true, ignoreFocusOut: true }); if (key === undefined)
            return; if (key)
            await ctx.secrets.store('pydatastudio.aiKey', key);
        else
            await ctx.secrets.delete('pydatastudio.aiKey'); } };
    for (const [k, h] of Object.entries(handlers))
        store.push(commands.registerCommand('pydatastudio.' + k, (...args) => { try {
            return Promise.resolve(h(...args)).catch(error);
        }
        catch (e) {
            error(e);
        } }));
}
module.exports = { activate };
