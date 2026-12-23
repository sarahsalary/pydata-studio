'use strict';
// Validate the new identity and run the actual extension host against real
// independent Python workers. Optionally load the original host in the same
// mock VS Code instance: LEGACY_EXTENSION_ROOT=/path/to/2.3.3 npm test.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const manifest = require('../package.json');
const legacy = require('./legacy-identity.json');
const root = path.resolve(__dirname, '..');
const legacyRoot = process.env.LEGACY_EXTENSION_ROOT;
const c = manifest.contributes;
const id = manifest.publisher + '.' + manifest.name;
assert.equal(id, 'sarah-salary.pydata-studio');
assert.equal(manifest.version, '1.0.4');
assert.notEqual(id, legacy.id);
assert(!manifest.extensionDependencies?.length && !manifest.extensionPack?.length);
function disjoint(current, old) {
    assert.equal(new Set(current).size, current.length);
    for (const x of current) assert(!old.includes(x), 'Collision: ' + x);
}
disjoint(c.commands.map(x => x.command), legacy.commands);
disjoint(c.viewsContainers.activitybar.map(x => x.id), legacy.containers);
disjoint(Object.values(c.views).flat().map(x => x.id), legacy.views);
disjoint(Object.keys(c.configuration.properties), legacy.settings);
disjoint(c.keybindings.map(x => x.key), legacy.shortcuts);
disjoint(c.walkthroughs.map(x => x.id), legacy.walkthroughs);
assert.equal(c.configuration.properties['pydatastudio.autoRunOnSave'].default, false);
assert.equal(c.configuration.properties['pydatastudio.ai.enabled'].default, false);
assert.equal(c.configuration.properties['pydatastudio.autoRecovery'].default, false);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'pydatastudio-coexist-'));
const actions = new Map(), providers = new Map(), channels = new Set(), configs = new Set();
const listeners = [], codeLenses = [], errors = [], all = [];
let source = 'A=11', pendingDelete;
let selectedSession = 'Default';
const doc = { languageId: 'python', uri: {scheme:'file', fsPath:path.join(temp,'demo.py')}, getText:()=>source };
const vs = {
    window:{ activeTextEditor:{document:doc},
        createOutputChannel(name){assert(!channels.has(name));channels.add(name);return {show(){},append(){},appendLine(){}};},
        registerWebviewViewProvider(k,v){assert(!providers.has(k));providers.set(k,v);},
        showWarningMessage:async (message,_opts,choice)=>message.startsWith('Delete this session recovery file?') ? new Promise(resolve=>{pendingDelete=resolve;}) : choice,
        showInputBox:async ({prompt})=>prompt==='New session name'?'Second':'test-key-not-a-real-secret',
        showQuickPick:async ()=>selectedSession,
        showInformationMessage(){}, showErrorMessage:m=>errors.push(m),
        withProgress:async (_o,f)=>f() },
    workspace:{isTrusted:true,getConfiguration(k){configs.add(k);return {get:()=>''};},onDidSaveTextDocument:f=>{listeners.push(f);}},
    languages:{registerCodeLensProvider(_s,p){codeLenses.push(p);}},
    Range:class{}, CodeLens:class{constructor(_r,command){this.command=command;}},
    extensions:{getExtension(){}},
    commands:{registerCommand(k,v){assert(!actions.has(k), 'Duplicate command '+k);actions.set(k,v);},executeCommand:async()=>{}},
    ProgressLocation:{Window:1},ViewColumn:{Beside:2}
};
const original = Module._load;
Module._load=function(x,...args){return x==='vscode'?vs:original.call(this,x,...args);};
function activate(location, prefix) {
    const subscriptions=[], state=new Map(), secrets=new Map(), storage=path.join(temp,prefix);
    all.push(subscriptions);
    require(path.join(location,'extension.js')).activate({subscriptions,asAbsolutePath:k=>path.join(location,k),storageUri:{fsPath:storage},workspaceState:{get:k=>state.get(k),update:async(k,v)=>state.set(k,v)},secrets:{get:async k=>secrets.get(k),store:async(k,v)=>secrets.set(k,v),delete:async k=>secrets.delete(k)}});
    const info={state,secrets,storage};
    providers.get(prefix+'.variables').resolveWebviewView({onDidDispose(){},webview:{onDidReceiveMessage:f=>info.message=f,postMessage:m=>{if(m.items)info.last=m;}}});
    return info;
}
(async()=>{
    const old=legacyRoot?activate(path.resolve(legacyRoot),'pyws'):null;
    const fresh=activate(root,'pydatastudio');
    assert(c.commands.every(x=>actions.has(x.command)));
    await actions.get('pydatastudio.run')();
    assert.equal(fresh.last.items.find(x=>x.name==='A').preview,'11');
    await fresh.message({op:'appearanceSet',scope:'global',value:{theme:'ocean'}});
    assert.equal(fresh.state.get('pydatastudio.appearance.v1').global.theme,'ocean');
    await actions.get('pydatastudio.setAIKey')();
    assert(fresh.secrets.has('pydatastudio.aiKey'));
    await actions.get('pydatastudio.recoverySave')();
    assert(fs.readdirSync(fresh.storage).some(x=>x.startsWith('pydatastudio-recovery-')));
    // A destructive confirmation must become stale after switching sessions.
    const deleteJob=actions.get('pydatastudio.recoveryDelete')();
    assert(pendingDelete);
    await actions.get('pydatastudio.newSession')();
    pendingDelete('Continue'); await deleteJob;
    assert(fs.readdirSync(fresh.storage).some(x=>x.startsWith('pydatastudio-recovery-')));
    assert(errors.pop().includes('session changed'));
    await actions.get('pydatastudio.switchSession')();
    const cellDoc={getText:()=> '# %%\nA=1\n',uri:doc.uri};
    assert(codeLenses.at(-1).provideCodeLenses(cellDoc)[0].command.title.includes('PyData Studio'));
    if(old){
        source='A=99';await actions.get('pyws.run')();
        assert.equal(old.last.items.find(x=>x.name==='A').preview,'99');
        await actions.get('pydatastudio.refresh')();
        assert.equal(fresh.last.items.find(x=>x.name==='A').preview,'11');
        assert(!old.state.size && !old.secrets.size);
        await actions.get('pyws.recoverySave')();
        assert(fs.readdirSync(old.storage).some(x=>x.startsWith('recovery-')));
        await actions.get('pydatastudio.reset')();
        await actions.get('pyws.refresh')();
        assert.equal(old.last.items.find(x=>x.name==='A').preview,'99');
        assert(configs.has('pyworkspace') && configs.has('pydatastudio'));
    }
    assert.deepEqual(errors,[]);
    console.log(old?'Both real extension hosts: identities, workers, settings, secrets, recovery and reset isolation passed':'Independent identity and real worker/storage smoke tests passed (optional legacy host not supplied)');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{for(const list of all)for(const d of list)d?.dispose?.();Module._load=original;fs.rmSync(temp,{recursive:true,force:true});});
