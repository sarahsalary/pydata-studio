'use strict';
// Regression: a native dialog can remain open while the active Python session
// changes. Its eventual confirmation must not mutate the replacement namespace.
const Module = require('module'), original = Module._load;
const assert = require('assert'), path = require('path');
let provider, onMessage, last, source = 'A=7', pick = 'Default';
let delayedPrompt, errors = [];
const commands = {}, subscriptions = [];
const vs = {
    window: {
        activeTextEditor: { document: { languageId: 'python', uri: { scheme: 'file', fsPath: path.join(process.cwd(), 'demo.py') }, getText: () => source } },
        registerWebviewViewProvider: (k, v) => { provider = v; },
        createOutputChannel: () => ({ show() {}, append() {}, appendLine() {} }),
        showErrorMessage: e => errors.push(e),
        showInputBox: async ({ prompt }) => prompt === 'New session name' ? 'Second' : new Promise(resolve => { delayedPrompt = resolve; }),
        showQuickPick: async () => pick,
        showWarningMessage: async () => 'Stop',
        withProgress: async (o, f) => f()
    },
    workspace: { isTrusted: true, getConfiguration: () => ({ get: () => '' }) },
    extensions: { getExtension() {} },
    commands: { registerCommand: (k, v) => { commands[k] = v; }, executeCommand: async () => {} },
    ProgressLocation: { Window: 1 }, ViewColumn: { Beside: 2 }
};
Module._load = function (x, ...a) { return x === 'vscode' ? vs : original.call(this, x, ...a); };
require('../extension').activate({ subscriptions, asAbsolutePath: k => path.join(__dirname, '..', k) });
(async () => {
    provider.resolveWebviewView({ onDidDispose() {}, webview: { onDidReceiveMessage: f => { onMessage = f; }, postMessage: m => { last = m; } } });
    await commands['pydatastudio.run']();
    const stale = onMessage({ op: 'rename', name: 'A' });
    assert(delayedPrompt);
    await commands['pydatastudio.newSession']();
    source = 'A=99';
    await commands['pydatastudio.run']();
    delayedPrompt('Renamed');
    await stale;
    await commands['pydatastudio.refresh']();
    assert.equal(last.sessionName, 'Second');
    assert.equal(last.items[0].name, 'A');
    assert.equal(last.items[0].preview, '99');
    assert(errors.some(e => e.includes('session changed')));
    // Switching away and back also invalidates a delayed console command.
    const consoleJob = commands['pydatastudio.console']();
    pick = 'Default'; await commands['pydatastudio.switchSession']();
    pick = 'Second'; await commands['pydatastudio.switchSession']();
    delayedPrompt('A=123'); await consoleJob;
    await commands['pydatastudio.refresh']();
    assert.equal(last.items[0].preview, '99');
    assert.equal(errors.filter(e => e.includes('session changed')).length, 2);
    console.log('Stale dialog and session ownership regressions passed');
})().catch(e => { console.error(e); process.exitCode = 1; })
    .finally(() => subscriptions.forEach(x => x?.dispose?.()));
