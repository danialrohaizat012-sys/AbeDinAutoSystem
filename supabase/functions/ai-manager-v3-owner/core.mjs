// Isolated V3 prototype. Computes all numeric facts locally; AI only chooses predefined actions.
const MODELS=['axia','myvi','bezza','alza','viva','kelisa','kenari','saga','persona','iriz','exora','x50','x70','city','jazz','vios','avanza','innova','rush','grand livina'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1000000?x:null;
const lower=x=>typeof x==='string'?x.trim().toLowerCase():'';
const normModel=x=>MODELS.find(m=>new RegExp('(^|[^a-z0-9])'+m+'([^a-z0-9]|$)','i').test(String(x||'')))||'unknown';
const dateAge=(at,when)=>{let t=Date.parse(when);let delta=Date.parse(at)-t;return Number.isFinite(delta)&&delta>=0?Math.floor(delta/86400000):null};
const round=x=>Math.round(x*100)/100;
const stockActions=new Set(['review_price','confirm_readiness','prioritize_sale','review_costs']);
const salesActions=new Set(['review_history','confirm_inventory','check_interest','ask_staff']);
export function analyze(snapshot, at, margin=22){
 if(!Array.isArray(snapshot?.vehicles)||snapshot.vehicles.length>200||!Array.isArray(snapshot?.leads)||snapshot.leads.length>100||!Number.isFinite(Date.parse(at))||!Number.isFinite(margin)||margin<0||margin>100)throw Error('INVALID_SNAPSHOT');
 const all=snapshot.vehicles.filter(v=>uuid.test(v.id||'')&&lower(v.status)==='available'&&!v.withdrawn&&lower(v.catalogue_status)!=='reserved'&&lower(v.catalogue_status)!=='sold'&&!v.sale_conflict);
 const stock=all.map(v=>{
  const amount=[v.purchase_cost,v.cost_transfer,v.cost_puspakom,v.cost_transport,v.cost_agent_commission,v.item_cost,v.repair_cost].map(num);
  const known=lower(v.acquisition_type)==='direct'&&amount[0]>0&&amount.every(a=>a!==null)&&v.cost_conflict===false&&lower(v.repair_status)==='lulus';
  const recordedCost=known?round(amount.reduce((a,b)=>a+b,0)):null;
  const price=num(v.asking_price)>0?num(v.asking_price):null;const profit=recordedCost!==null&&price!==null?round(price-recordedCost):null;
  return {id:v.id,ref:/^ADA-\d{1,8}$/i.test(v.ref||'')?v.ref:'—',model:normModel(v.model),year:Number.isInteger(v.year)&&v.year>=1990&&v.year<=2100?v.year:null,recordAgeDays:dateAge(at,v.created_at),recordedCost,price,profit,roi:recordedCost>0&&profit!==null?round(profit/recordedCost*100):null,minPrice:recordedCost>0?Math.ceil(recordedCost*(1+margin/100)):null,costReview:!known,catalogueAvailable:v.is_published===true&&lower(v.catalogue_status)==='available',readiness:'unknown'};
 });
 const demand=new Map();
 for(const row of Array.isArray(snapshot.soldModels)&&snapshot.soldModels.length<=100?snapshot.soldModels:[]){
 const model=normModel(row.model);if(model!=='unknown'&&Number.isInteger(row.sold30)&&row.sold30>=0&&row.sold30<=10000)demand.set(model,(demand.get(model)||0)+row.sold30);
 }
 const replenishment=[...demand].map(([model,sold30])=>({model,sold30,available:stock.filter(v=>v.model===model).length})).sort((a,b)=>b.sold30-a.sold30).slice(0,5);
 const oldest=stock.filter(v=>v.recordAgeDays!==null).sort((a,b)=>b.recordAgeDays-a.recordAgeDays||a.id.localeCompare(b.id)).slice(0,5);
 const prep=stock.filter(v=>!v.catalogueAvailable||v.costReview).sort((a,b)=>(b.recordAgeDays??-1)-(a.recordAgeDays??-1)||a.id.localeCompare(b.id)).slice(0,5);
 const stageWeight={nego:5,dokumen:4,berminat:3,baru:1};
 const leads=snapshot.leads.filter(l=>uuid.test(l.id||'')&&Number.isInteger(l.version)&&l.version>=0&&l.eligible===true&&l.opted_out===false&&l.sold===false&&['lead baharu','dihubungi'].includes(lower(l.crm_stage))&&Object.hasOwn(stageWeight,lower(l.wa_stage))&&dateAge(at,l.last_in_at)!==null&&dateAge(at,l.last_in_at)<=30)
 .map(l=>{
 const model=normModel(l.car),budget=num(l.budget),age=dateAge(at,l.last_in_at),matches=stock.filter(v=>v.catalogueAvailable&&model!=='unknown'&&v.model===model&&v.price!==null&&v.price>0&&(budget===null||budget===0||v.price<=budget)).sort((a,b)=>(b.recordAgeDays??-1)-(a.recordAgeDays??-1)).slice(0,2);
 const temperature=['panas','suam','sejuk'].includes(lower(l.temperature))?lower(l.temperature):'unknown';
 return {id:l.id,version:l.version,model,budget,lastInAt:l.last_in_at,lastMsgAt:l.last_msg_at||null,age,stage:lower(l.wa_stage),temperature,assigned:l.assigned===true,matches,score:stageWeight[lower(l.wa_stage)]*10+(temperature==='panas'?10:temperature==='suam'?4:0)+(30-age)/3,action:'review_history'};
 }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,10);
 // Only aggregates and request-local references leave the server; IDs, custom text, prices and notes are not sent.
 const promptData={stock:oldest.map((v,i)=>({ref:'S'+i,days:v.recordAgeDays,margin_band:v.roi===null?'unknown':v.roi<margin?'below':'at_or_above',listed:v.catalogueAvailable})),sales:leads.map((l,i)=>({ref:'L'+i,days:l.age,stage:l.stage,temperature:l.temperature,assigned:l.assigned,matching_stock:l.matches.length}))};
 return {at,stock:oldest,preparationReview:prep,stockCount:stock.length,replenishment,sales:leads,margin,promptData,warning:'Umur berdasarkan rekod sistem, bukan tarikh tiba; readiness tidak disahkan. Kos direkod termasuk pembaikan checklist lulus, kos jualan dan kos tambahan; tiada harga sasaran jika kos belum lengkap/berpotensi bertindih. Bukan untung bersih syarikat. Semua cadangan perlu semakan staf.'};
}
export function applyAdvice(report, advice){
 if(!Array.isArray(advice)||advice.length>15)throw Error('BAD_ADVICE');
 const seen=new Set();const mapped={};
 for(const a of advice){
  if(!a||Object.keys(a).sort().join(',')!=='action,ref'||typeof a.ref!=='string'||seen.has(a.ref))throw Error('BAD_ADVICE');seen.add(a.ref);
  const m=/^([SL])([0-9]|[1-9][0-9])$/.exec(a.ref);if(!m)throw Error('BAD_ADVICE');
  const n=Number(m[2]), collection=m[1]==='S'?report.stock:report.sales,allowed=m[1]==='S'?stockActions:salesActions;
  if(n>=collection.length||!allowed.has(a.action))throw Error('BAD_ADVICE');
  mapped[a.ref]=a.action;
 }
 return {...report,promptData:undefined,stock:report.stock.map((v,i)=>({...v,action:mapped['S'+i]||'confirm_readiness'})),sales:report.sales.map((l,i)=>({...l,action:mapped['L'+i]||'review_history'}))};
}
export async function approvalFingerprint({at,lead,ownerId}){
 if(!uuid.test(ownerId||'')||!uuid.test(lead?.id||'')||!Number.isInteger(lead.version)||!salesActions.has(lead.action)||!Number.isFinite(Date.parse(at)))throw Error('INVALID_APPROVAL');
 const exact=JSON.stringify([ownerId,at,lead.id,lead.version,lead.action,lead.model,lead.budget,lead.lastInAt,lead.lastMsgAt,lead.stage,lead.temperature,lead.assigned,lead.matches.map(m=>[m.id,m.price]).sort((a,b)=>a[0].localeCompare(b[0]))]);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(exact));
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
export const draftFor=lead=>lead.matches.length?'Salam, masih mencari kereta? Staf kami boleh semak unit yang sesuai dan beri harga penuh serta pilihan masa melihat kereta.':'Salam, masih mencari kereta? Boleh maklumkan model dan bajet supaya staf kami boleh semak pilihan yang sesuai?';
