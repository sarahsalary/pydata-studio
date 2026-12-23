'use strict';
const assert = require('assert'), Module = require('module'), path = require('path');
const original = Module._load, actions = {}, errors = [], messages = [];
let source = 'while True: pass', timeout = 1, provider;
const vs = {window:{activeTextEditor:{document:{languageId:'python',uri:{scheme:'file',fsPath:path.join(process.cwd(),'test.py')},getText:()=>source}},registerWebviewViewProvider:(_,p)=>provider=p,createOutputChannel:()=>({show(){},append(){},appendLine(){}}),withProgress:(_,f)=>f(),showErrorMessage:e=>errors.push(e),showInformationMessage(){},showWarningMessage:async()=> 'Stop'},workspace:{isTrusted:true,getConfiguration:()=>({get:k=>k==='requestTimeoutSeconds'?timeout:''})},extensions:{getExtension(){}},commands:{registerCommand:(k,v)=>actions[k]=v,executeCommand:async()=>{}},ProgressLocation:{Window:1}};
Module._load=function(x,...args){return x==='vscode'?vs:original.call(this,x,...args)};
require('../extension').activate({subscriptions:[],asAbsolutePath:k=>path.join(process.cwd(),k)});
provider.resolveWebviewView({onDidDispose(){},webview:{onDidReceiveMessage(){},postMessage:m=>messages.push(m)}});
(async()=>{
 await actions['pydatastudio.run'](); assert(errors.some(e=>e.includes('exceeded'))); assert(messages.some(m=>m.running===false));
 timeout=20; source='import numpy as np\na=np.arange(3)'; await actions['pydatastudio.run'](); assert(messages.some(m=>m.items?.some(x=>x.name==='a')));
 source='while True: pass'; const running=actions['pydatastudio.run'](); await new Promise(r=>setTimeout(r,400)); await actions['pydatastudio.interrupt'](); await running;
 source='import numpy as np\nb=np.arange(3)'; await actions['pydatastudio.run'](); assert(messages.some(m=>m.items?.some(x=>x.name==='b')));
 console.log('Host timeout, cancellation and fresh scientific worker passed');
})().finally(()=>actions['pydatastudio.reset']()).catch(e=>{console.error(e);process.exitCode=1});
