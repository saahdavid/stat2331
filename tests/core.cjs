const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const S=require('../assets/js/stats.js');
const ctx=vm.createContext({Stats:S,Math});
const load=f=>vm.runInContext(fs.readFileSync(`assets/js/${f}.js`,'utf8'),ctx,{filename:f});
for(const f of ['shared',...Array.from({length:8},(_,i)=>`module-${i+1}`)])load(`questions/${f}`);
load('rrplot');for(const f of ['stats','kit',...Array.from({length:8},(_,i)=>`m${i+1}`),'merge'])load(`hand/${f}`);
let steps=0,styles=0;
let generated=0;
for(const [m,skills] of Object.entries(ctx.Course.questions)){
 assert.equal(skills.length,m==='8'?9:8,`Module ${m}: skill count`);
 for(const skill of skills){
 for(const gen of (skill.sources||{}).steps||[]){styles++;const seen=new Set();for(let i=0;i<500;i++){const q=gen();steps++;
  assert.ok(q.multi&&q.prompt&&q.solution&&q.parts.length>=1,skill.id);assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(q)),`${skill.id} step version has invalid output`);
  assert.ok(!/\\[()[\]]/.test(q.prompt+q.solution+JSON.stringify(q.parts)),`${skill.id} has unconverted TeX delimiters`);seen.add(q.prompt);
  for(const p of q.parts){if(p.type==='pint'){assert.ok([p.lo,p.hi,p.exact].every(Number.isFinite)&&p.lo<=p.hi&&p.exact>=p.lo-1e-9-0.02,skill.id+' pint');for(const x of p.mistakes||[])assert.ok(Number.isFinite(x.value)||(Number.isFinite(x.lo)&&Number.isFinite(x.hi)),skill.id);}else if(p.type==='choice'){assert.ok(p.answer>=0&&p.answer<p.options.length,skill.id);}else{assert.ok(Number.isFinite(p.answer),skill.id);for(const a of p.alts||[])assert.ok(Number.isFinite(a));for(const x of p.mistakes||[])assert.ok(Number.isFinite(x.value),skill.id);}}}
  assert.ok(seen.size>=4,`${skill.id} step version must generate fresh variants`);}
 const generate=skill.sources?skill.sources.original:skill.generate;const variants=new Set();for(let i=0;i<500;i++){
  const q=generate();generated++;assert.ok(q.prompt&&q.solution&&q.ti&&q.excel,skill.id);
  assert.ok(!/undefined|NaN|Infinity/.test(JSON.stringify(q)),`${skill.id} has invalid output`);
  variants.add(q.prompt);
  if(q.choices){assert.ok(q.choices.length>=2);assert.equal(new Set(q.choices).size,q.choices.length);assert.equal(q.choices.filter(c=>c===q.answer).length,1);}
  else{assert.ok(Number.isFinite(q.answer),skill.id);assert.ok(q.tolerance>=0);for(const a of q.alternates||[])assert.ok(Number.isFinite(a));for(const x of q.mistakes)assert.ok(Number.isFinite(x.value));}
 }assert.ok(variants.size>=4,`${skill.id} must generate fresh variants`);}
}
assert.equal(S.summary([1,2,7,11,12,18,23,25,98,197]).join(','),'1,7,15,25,197');
assert.equal(S.summary([1,2,3,4,5,6,7,8,9]).join(','),'1,2.5,5,7.5,9');
assert.ok(Math.abs(S.sd([1,2,3,4,5])-Math.sqrt(2.5))<1e-12);
assert.equal(S.tableNormal(.857142),.8051);assert.equal(S.tableInverse(.95),1.645);assert.equal(S.tableInverse(.05),-1.645);
assert.equal(S.tableDF(39),30);assert.equal(S.tableDF(164),100);assert.equal(S.tCritical(39,.99),2.75);
assert.equal(S.tBracket(3.204,7).lower,.005);assert.equal(S.tBracket(3.204,7).upper,.01);
for(const [input,value] of [['11/200',.055],['0.48*0.52',.2496],['sqrt(0.25/100)',.05],['5.5%',.055],['(2+3)^2',25],['-2^2',-4],['2^-2',.25],['1e-3',.001]])assert.ok(Math.abs(S.parse(input)-value)<1e-12,input);
for(const input of ['alert(1)','globalThis','1/0','sqrt(-1)','2;3','2**3','constructor()','1e999'])assert.throws(()=>S.parse(input),undefined,input);
for(let i=0;i<=100;i++){const z=-5+i*.1;assert.ok(Math.abs(S.normalCDF(z)+S.normalCDF(-z)-1)<1e-12);}
console.log(`PASS: ${generated.toLocaleString()} single-answer and ${steps.toLocaleString()} multi-step questions (${styles} multi-step styles) across 65 skills; parser, quartiles, conventions, and numerical smoke checks.`);

// Practice-exam bank: every multiple-choice item has four distinct options with exactly one 4-point answer;
// every free-response item has finite answers and a two-key written rubric.
{for(const f of ['exams/bank','exams/m1-4','exams/m5-8'])load(f);const c={ExamBank:ctx.ExamBank};const B=c.ExamBank,bad=new Set();let n=0;

for(let m=1;m<=8;m++){assert.equal(B.mc[m].length,m===8?10:8);assert.equal(B.fr[m].length,2);
 for(const it of B.mc[m])for(let i=0;i<800;i++){let q;try{q=it.gen()}catch(e){bad.add(it.id+' threw '+e.message);break}n++;
  const t=q.options.map(o=>o.t);if(q.options.length!==4)bad.add(it.id+' count '+q.options.length);
  if(new Set(t).size!==4)bad.add(it.id+' dup '+t.join(' | '));
  if(q.options.filter(o=>o.tier===4).length!==1)bad.add(it.id+' tier4');
  if(q.options.some(o=>![0,1,2,4].includes(o.tier)||!o.why))bad.add(it.id+' tier/why');
  if(/undefined|NaN|Infinity/.test(JSON.stringify(q)))bad.add(it.id+' text: '+JSON.stringify(q).match(/.{0,50}(undefined|NaN|Infinity).{0,20}/)[0]);}
 for(const it of B.fr[m])for(let i=0;i<800;i++){let q;try{q=it.gen()}catch(e){bad.add(it.id+' threw '+e.message);break}n++;
  if(/undefined|NaN|Infinity/.test(JSON.stringify(q)))bad.add(it.id+' text: '+JSON.stringify(q).match(/.{0,50}(undefined|NaN|Infinity).{0,20}/)[0]);
  for(const p of q.parts){if(p.type==='pint'){if(![p.lo,p.hi,p.exact].every(Number.isFinite))bad.add(it.id+' pint')}else if(p.type==='choice'){if(!(p.answer>=0&&p.answer<p.options.length))bad.add(it.id+' choice')}else if(!Number.isFinite(p.answer))bad.add(it.id+' num '+p.label);}
  if(!q.written||q.written.keys.length!==2)bad.add(it.id+' written');}}
assert.deepEqual([...bad],[]);console.log(`PASS: ${n.toLocaleString()} practice-exam items (66 multiple-choice and 16 free-response templates).`);}
{const P=require('../assets/js/power.js');const near=(a,b,t=5e-4)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
 near(P.compute({mode:'mean',h0:0,dir:'gt',sigma:1,n:10,alpha:.05,alt:.8}).power,0.8119);
 near(P.compute({mode:'prop',h0:.5,dir:'gt',n:100,alpha:.05,alt:.6}).power,0.6414);
 near(P.compute({mode:'prop',h0:.5,dir:'gt',n:100,alpha:.01,alt:.6}).tablePower,0.3707,1e-6);
 near(P.compute({mode:'mean',h0:0,dir:'ne',sigma:1,n:10,alpha:.05,alt:.8}).power,0.7156);
 near(P.compute({mode:'mean',h0:5,dir:'gt',sigma:2,n:30,alpha:.1,alt:5}).power,0.1,1e-3);
 assert.equal(P.compute({mode:'mean',h0:0,dir:'lt',sigma:1,n:10,alpha:.05,alt:.8}).wrongSide,'opposite');
 assert.equal(P.compute({mode:'prop',h0:.1,dir:'gt',n:50,alpha:.05,alt:.2}).cond.length,1);
 // t test (sigma unknown): noncentral t power agrees with scipy.stats.nct to 6 decimals; wrong-side alternatives flagged
 near(P.nctCDF(1.5,10,1.2),0.5981449427,1e-6);
 const tm=(o)=>Object.assign({mode:'tmean',h0:0,dir:'gt',sigma:1,n:15,alpha:.05,alt:.8},o);
 near(P.compute(tm({})).power,0.9029761519,1e-6);near(P.compute(tm({h0:10,dir:'ne',sigma:2.5,n:12,alt:12})).power,0.7136600656,1e-6);
 near(P.compute(tm({h0:50,dir:'lt',sigma:4,n:9,alpha:.1,alt:47})).power,0.8017569462,1e-6);near(P.compute(tm({n:40,alpha:.01,alt:.5})).power,0.7659005864,1e-6);
 assert.ok(P.compute(tm({n:15})).power<P.compute({mode:'mean',h0:0,dir:'gt',sigma:1,n:15,alpha:.05,alt:.8}).power,'t power is below z power');
 assert.equal(P.compute(tm({alt:-1})).wrongSide,'opposite');
 // z modes: the headline power is exact (unrounded z), the table power uses rounded z
 near(P.compute({mode:'mean',h0:95,dir:'ne',sigma:1.2,n:16,alpha:.01,alt:94}).power,0.77558,1e-4);
 console.log('PASS: power calculator (mean z and t, proportion, one- and two-sided, conditions; t power matches scipy).');}
