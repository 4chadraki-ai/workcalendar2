const fs=require('fs'),vm=require('vm'),assert=require('assert');
const s=fs.readFileSync('source/app.js','utf8');
const code=s.slice(s.indexOf('function importFromCSV'),s.indexOf('function exportFullBackupJSON'));
async function run(row,fail){const toasts=[];let done;const p=new Promise(r=>done=r);
 const ctx={entries:{'2026-01-01':{rate:1}},settings:{currency:'€',employers:[],activeEmployerId:'a'},console:{warn(){}},
 parseShiftTypeFromAnyLang:()=>'day',employerRules:()=>({}),getActiveEmployer:()=>null,getActiveLang:()=>'ka',confirm:()=>true,
 persistAppData:async()=>{if(fail)throw Error('x')},renderCalendar(){},showToast:x=>toasts.push(x),t:x=>x,
 FileReader:class{readAsText(){this.onload({target:{result:'h\n'+row}}).then(done)}}};
 vm.createContext(ctx);vm.runInContext(code,ctx);const target={files:[1],value:'x'};ctx.importFromCSV({target});await p;return{ctx,toasts};}
(async()=>{const ok='2026-01-02,day,09:00,17:00,0,10,0,0,8,0,80,€,n';
 let r=await run(ok);assert(r.ctx.entries['2026-01-02']&&r.toasts.includes('csvRestoredToast'));
 r=await run(ok,true);assert(!r.ctx.entries['2026-01-02']&&!r.toasts.includes('csvRestoredToast'));
 r=await run(ok.replace(',10,',',abc,'));assert(!r.ctx.entries['2026-01-02']);
 console.log('CSV 3/3 PASS');})();
