'use strict';
const assert=require('assert');const {debugReport,jupyterReport}=require('../integrations');
(async()=>{
 let requests=[];
 const session={type:'debugpy',name:'test',customRequest:async(op,args)=>{requests.push([op,args]);if(op==='scopes')return {scopes:[{name:'Locals',variablesReference:1},{name:'Expensive',expensive:true,variablesReference:2}]};if(op==='variables')return {variables:[{name:'A',type:'int',value:'7'}]};throw Error(op);}};
 const r=await debugReport({debug:{activeDebugSession:session,activeStackItem:{frameId:9}}});assert.equal(r.rows[0].value,'7');assert.deepEqual(requests.map(x=>x[0]),['scopes','variables']);
 await assert.rejects(()=>debugReport({debug:{}}));
 let executed=false;const kernel={language:'python',async *executeCode(code){executed=true;assert(code.includes('get_ipython().user_ns'));yield {items:[{mime:'application/x.notebook.stream.stdout',data:Buffer.from('PYDATA_STUDIO_REPORT:[{"name":"x","type":"int"}]\n')}]};}};
 const ext={activate:async()=>{},exports:{kernels:{getKernel:async()=>kernel}}};const vs={extensions:{getExtension:()=>ext},workspace:{notebookDocuments:[{uri:{fsPath:'demo.ipynb'}}]},window:{showQuickPick:async a=>a[0],withProgress:async(o,f)=>f({}, {onCancellationRequested:()=>({dispose(){}})})},ProgressLocation:{Notification:1},CancellationTokenSource:class{constructor(){this.token={isCancellationRequested:false};}dispose(){}cancel(){this.token.isCancellationRequested=true;}}};
 assert.equal(await jupyterReport(vs,async()=>false),undefined);assert(!executed);const report=await jupyterReport(vs,async()=>true);assert(executed);assert.equal(report.rows[0].name,'x');console.log('Optional integration contract tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
