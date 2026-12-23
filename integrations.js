'use strict';
// Optional integrations; no private Jupyter APIs, no evaluation in debugger.
// Request bounded metadata only after the user selects and authorizes a notebook.
async function jupyterReport(vs, confirm) {
    const ext = vs.extensions.getExtension('ms-toolsai.jupyter');
    if (!ext)
        throw Error('Install Microsoft Jupyter and run a Python notebook cell first.');
    await ext.activate();
    const docs = vs.workspace.notebookDocuments || [];
    if (!ext.exports?.kernels?.getKernel)
        throw Error('This Jupyter version does not expose the public kernel API.');
    const candidates = [];
    for (const doc of docs) {
        const k = await ext.exports.kernels.getKernel(doc.uri);
        if (k?.language === 'python')
            candidates.push({ label: doc.uri.fsPath || doc.uri.toString(), kernel: k });
    }
    const pick = await vs.window.showQuickPick(candidates, { placeHolder: 'Select a running Python notebook' });
    if (!pick)
        return;
    if (!await confirm('Inspect variable metadata in this notebook? The kernel may be remote; no variable values are sent to any AI service.'))
        return;
    const token = new vs.CancellationTokenSource();
    // Use one marker for generation and parsing; never rely on a fixed length.
    const marker = 'PYDATA_STUDIO_REPORT:';
    // Isolated helper namespace; no persistent helper names or arbitrary repr calls.
    const source = `exec(${JSON.stringify(`import json, sys, itertools, types
rows=[]
for n,v in itertools.islice(((n,v) for n,v in ns.items() if isinstance(n,str) and not n.startswith('_') and not isinstance(v,types.ModuleType) and not callable(v)),500):
    row={'name':n,'type':type(v).__name__}
    try:
        np=sys.modules.get('numpy'); pd=sys.modules.get('pandas')
        if np and isinstance(v,np.ndarray): row.update(shape=str(v.shape),dtype=str(v.dtype),bytes=int(v.nbytes))
        elif pd and isinstance(v,pd.DataFrame): row.update(shape=str(v.shape),dtype='DataFrame')
        elif type(v) in (list,tuple,dict,str): row.update(shape=str(len(v)))
        elif type(v) in (int,float,bool,complex): row.update(value=str(v)[:200])
    except Exception: pass
    rows.append(row)
print('${marker}'+json.dumps(rows,ensure_ascii=True))`)}, {'ns':get_ipython().user_ns})`;
    let text = '';
    try {
        await vs.window.withProgress({ location: vs.ProgressLocation.Notification, title: 'Inspect Jupyter variables', cancellable: true }, async (_, cancel) => {
            const d = cancel.onCancellationRequested(() => token.cancel());
            try {
                for await (const output of pick.kernel.executeCode(source, token.token)) {
                    for (const item of output.items) {
                        if (item.mime === 'application/vnd.code.notebook.error')
                            throw Error('Notebook inspection failed');
                        if (item.mime === 'application/x.notebook.stream.stdout' || item.mime === 'text/plain')
                            text += new TextDecoder().decode(item.data);
                        if (text.length > 2000000)
                            throw Error('Notebook response too large');
                    }
                }
            }
            finally {
                d.dispose();
            }
        });
        if (token.token.isCancellationRequested)
            return;
        const line = text.split(/\r?\n/).find(x => x.startsWith(marker));
        if (!line)
            throw Error('No notebook report returned. Access may have been denied.');
        return { source: pick.label, rows: JSON.parse(line.slice(marker.length)) };
    }
    finally {
        token.dispose();
    }
}
// Use Debug Adapter Protocol scopes and variables, never an evaluate request.
async function debugReport(vs) {
    const frame = vs.debug?.activeStackItem, session = vs.debug?.activeDebugSession;
    if (!session)
        throw Error('Start a Python debug session and pause at a breakpoint.');
    if (!['python', 'debugpy'].includes(session.type))
        throw Error('Select a Python debug session.');
    let frameId = frame?.frameId;
    if (frameId === undefined) {
        const threads = await session.customRequest('threads');
        const picked = await vs.window.showQuickPick((threads.threads || []).map(t => ({ label: t.name, id: t.id })), { placeHolder: 'Select a paused thread' });
        if (!picked)
            return;
        const stack = await session.customRequest('stackTrace', { threadId: picked.id, startFrame: 0, levels: 20 });
        const f = await vs.window.showQuickPick((stack.stackFrames || []).map(x => ({ label: x.name, description: String(x.line), id: x.id })), { placeHolder: 'Select stack frame' });
        if (!f)
            return;
        frameId = f.id;
    }
    const data = await session.customRequest('scopes', { frameId });
    const rows = [];
    for (const scope of (data.scopes || []).filter(s => !s.expensive).slice(0, 8)) {
        const r = await session.customRequest('variables', { variablesReference: scope.variablesReference, start: 0, count: 100 });
        for (const v of (r.variables || []).slice(0, 100))
            rows.push({ scope: scope.name, name: v.name, type: v.type || '', value: String(v.value).slice(0, 500) });
    }
    return { source: session.name, rows };
}
module.exports = { jupyterReport, debugReport };
