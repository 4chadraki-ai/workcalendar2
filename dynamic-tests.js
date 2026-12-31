const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(__dirname+'/source/i18n.js','utf8');
const app=fs.readFileSync(__dirname+'/source/app.js','utf8');
const persist=src.slice(src.indexOf('  function persistAppData(key, value) {'),src.indexOf('  async function hydrateAppData() {'));
async function testPersist(name,{readonly=false,dbFails=false,lsFails=false,oldValue='old'}){
 let writes=0,toast=[];
 const ctx={storageReadOnly:readonly,storageReadOnlyReason:'simulated read failure',dbSet:async()=>{writes++;if(dbFails)throw Error('db fail');return true;},localStorage:{setItem(k,v){writes++;if(lsFails)throw Error('ls fail');this.v=v;},getItem(){if(lsFails)throw Error('ls fail');return this.v??oldValue;}},showToast:x=>toast.push(x),t:x=>x,console};
 vm.createContext(ctx);vm.runInContext(persist,ctx);
 let ok=false;try{await ctx.persistAppData('key',{x:1});ok=true}catch{}
 return {ok,writes,toast};
}
(async()=>{
 let a=await testPersist('idb primary',{dbFails:false,lsFails:true});assert(a.ok,'IDB success should suffice if mirror fails');
 let b=await testPersist('fallback',{dbFails:true,lsFails:false,oldValue:'old'});assert(b.ok,'verified LS write should suffice');
 let c=await testPersist('stale old value',{dbFails:true,lsFails:true,oldValue:'old'});assert(!c.ok,'stale old LS must not count as save');
 let d=await testPersist('readonly',{readonly:true});assert(!d.ok&&d.writes===0,'read-only mode must block writes');
 console.log('PERSIST_TESTS: 4/4 PASS');
 // Payment snapshot remains frozen after a later calculation changes.
 const start=app.indexOf('  async function toggleMonthPaidStatus() {');
 const end=app.indexOf('\n\n  function getWeeksOfMonth(',start);
 const pay=app.slice(start,end);
 let amount=1535, saved=null, updates=0;
 const ctx={viewYear:2026,viewMonth:0,monthExtras:{},getMonthKey:(y,m)=>`${y}-${String(m+1).padStart(2,'0')}`,confirm:()=>true,t:x=>x,calculateMonthTotals:()=>({netPay:amount}),roundMoney:x=>Math.round(x*100)/100,persistAppData:async(k,v)=>{saved=JSON.parse(JSON.stringify(v));},updateSummary:()=>updates++,showToast:()=>{}};
 vm.createContext(ctx);vm.runInContext(pay,ctx);
 await ctx.toggleMonthPaidStatus();assert.equal(ctx.monthExtras['2026-01'].paidAmount,1535);
 amount=900;assert.equal(ctx.monthExtras['2026-01'].paidAmount,1535,'received amount snapshot must not recalculate');
 console.log('PAYMENT_SNAPSHOT_TEST: PASS');
})().catch(e=>{console.error(e);process.exit(1)});
