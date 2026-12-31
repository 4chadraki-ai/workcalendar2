const fs=require('fs'),vm=require('vm'),assert=require('assert');
const code=fs.readFileSync(__dirname+'/source/calculations.js','utf8');
const ctx={
 settings:{currency:'€',dailyNorm:8,nightMult:1,overMult:1.5,deductExpensesFromPay:true,tax20:false,tax2:false},
 entries:{'2026-01-05':{type:'day',rate:10,tip:10,workMinutes:480,currency:'€',calcRules:{dailyNorm:8,nightMult:1,overMult:1.5}},'2026-01-06':{type:'off',rate:10,tip:5,workMinutes:0,currency:'€',calcRules:{dailyNorm:8,nightMult:1,overMult:1.5}}},
 dailyExpenses:{'2026-01-05':[{name:'Food',amount:20}]},monthExtras:{'2026-01':{advance:0,bonus:0}},currentDate:new Date(2026,0,20),fxRatesInGel:{EUR:3,USD:2.8,PLN:.7},
 getMonthPrefix:(y,m)=>`${y}-${String(m+1).padStart(2,'0')}-`,getMonthKey:(y,m)=>`${y}-${String(m+1).padStart(2,'0')}`,
 getEmployerById:()=>null,employerRules:()=>({dailyNorm:8,nightMult:1,overMult:1.5}),
 parseNum:(x,d=0)=>{let n=Number(x);return Number.isFinite(n)?n:d},hhMmNumToMinutes:x=>{let n=Number(x)||0;return Math.floor(n)*60+Math.round((n-Math.floor(n))*100)},minutesToHhMmNum:m=>Math.floor(m/60)+(m%60)/100,
 calcNetHours:(a,b,br=0)=>{let [h1,m1]=a.split(':').map(Number),[h2,m2]=b.split(':').map(Number);let x=h2*60+m2-h1*60-m1;if(x<0)x+=1440;return (x-br)/60},
 moneyToCents:x=>Math.round((Number(x)||0)*100),centsToMoney:x=>x/100,roundMoney:x=>Math.round(x*100)/100,
 currentCurrencyRateToGel:()=>3,formatDateKey:(y,m,d)=>`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`,
 getExpensesForDate:(k,e)=>ctx.dailyExpenses[k]||[]
};
vm.createContext(ctx);vm.runInContext(code,ctx);
let res=ctx.calculateMonthTotals(2026,0);
assert.equal(res.totalWithBonus,95,'Gross must include shift earnings and rest-day tip');
assert.equal(res.grossBreakdown.tips,15,'tips include workday and rest-day tips');
assert.equal(res.workedDays,1,'rest day must not count as worked');
assert.equal(res.totalHours,8,'rest day must not add work hours');
assert.equal(res.totalExpenses,20);
assert.equal(res.netPay,75,'expense deduction on: 95 gross less 20 expenses');
assert.equal(ctx.calculateDisplayedGross(res.totalWithBonus,res.totalExpenses,true),75,'display Gross subtracts expenses when enabled');
assert.equal(ctx.calculateDisplayedGross(res.totalWithBonus,res.totalExpenses,false),95,'display Gross remains original when disabled');
ctx.settings.deductExpensesFromPay=false;
res=ctx.calculateMonthTotals(2026,0);
assert.equal(res.totalWithBonus,95,'Gross must not change when expense deduction toggle changes');
assert.equal(res.netPay,95,'expense deduction off: net not reduced by expenses');
assert.equal(ctx.calculateDisplayedGross(res.totalWithBonus,res.totalExpenses,false),95,'display Gross is unchanged when deduction is disabled');
console.log('GROSS / REST-DAY TIP / EXPENSE SWITCH / DISPLAY GROSS TESTS: PASS');
