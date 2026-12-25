// V4 draft. Pure planning: no credentials, IO, mutations or outbound messages.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=v=>typeof v==='string'&&UUID.test(v);
const bounded=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function normalizePhone(value){
 if(typeof value!=='string')return null;
 const p=value.trim().replace(/[\s().-]/g,'');
 if(/^0[1-9]\d{7,9}$/.test(p))return '+60'+p.slice(1);
 if(/^60[1-9]\d{7,9}$/.test(p))return '+'+p;
 if(/^\+[1-9]\d{7,14}$/.test(p))return p;
 return null;
}
export function effectiveStock(v){
 const st=String(v?.status||'').toLowerCase(),c=String(v?.catalogue_status||'').toLowerCase();
 if(st==='sold'||c==='sold')return 'sold';
 if(v?.withdrawn_at)return 'withdrawn';
 if(st==='reserved'||(c==='reserved'&&st==='available'))return 'reserved';
 return st;
}
const carName=v=>v?[v.make,v.model,v.model_year].filter(Boolean).join(' ').slice(0,100):'';
const asNumber=v=>v===null||v===undefined||v===''?NaN:Number(v);
function index(rows,key='id'){
 if(!Array.isArray(rows))throw Error('Missing source array');
 const m=new Map();
 for(const row of rows){if(!row||!uuid(row[key])||m.has(row[key]))throw Error('Invalid or duplicate source ID');m.set(row[key],row)}
 return m;
}
function malaysiaDay(v){
 if(typeof v!=='string'||!Number.isFinite(Date.parse(v)))return null;
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v));
 return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
}
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
export function buildSyncPlan(input){
 if(!input||input.complete!==true)throw Error('Incomplete source snapshot');
 const sources=['tiktok','catalogue','agents','vehicles','sales','customers','followups','saleLinks','crmLeads','sourceRefs','staffLinks'];
 for(const k of sources)if(!Array.isArray(input[k]))throw Error('Missing '+k);
 const vehicles=index(input.vehicles),sales=index(input.sales),customers=index(input.customers),crm=index(input.crmLeads);
 const followups=index(input.followups);const tik=index(input.tiktok),cat=index(input.catalogue),ag=index(input.agents);
 const review=[],groups=new Map(),refs=new Map(),crmPhones=new Map(),staff=new Map(),lastFollow=new Map(),confirmed=new Map();
 const flag=(code,source,id)=>review.push({code,source,id});
 for(const l of crm.values()){
  const p=normalizePhone(l.phone);
  if(!p||crmPhones.has(p))throw Error('CRM phone ambiguity; reconcile before sync');
  crmPhones.set(p,l);
 }
 for(const r of input.sourceRefs){
  if(!['TikTok','Katalog','Agen'].includes(r.source)||!uuid(r.source_id)||!crm.has(r.crm_lead_id))throw Error('Invalid CRM source ledger');
  const key=r.source+':'+r.source_id;
  if(refs.has(key))throw Error('Duplicate CRM source reference');
  refs.set(key,crm.get(r.crm_lead_id));
 }
 const directory=new Map();
 for(const d of input.staffDirectory||[]){if(!uuid(d.main_user_id)||directory.has(d.main_user_id)||typeof d.display_name!=='string'||!d.display_name.trim())throw Error('Invalid staff directory');directory.set(d.main_user_id,d);}
 for(const m of input.staffLinks){
  if(!uuid(m.main_user_id)||!uuid(m.crm_user_id)||m.active!==true||staff.has(m.main_user_id))throw Error('Invalid staff mapping');
  staff.set(m.main_user_id,m.crm_user_id);
 }
 for(const f of followups.values()){
  if(!tik.has(f.lead_id)||time(f.created_at)===null)continue;
  const old=lastFollow.get(f.lead_id);
  if(!old||time(f.created_at)>time(old.created_at)||(time(f.created_at)===time(old.created_at)&&f.id>old.id))lastFollow.set(f.lead_id,f);
 }
 // Only explicitly confirmed source-to-sale links. A matching phone alone is never sale attribution.
 for(const l of input.saleLinks){
  if(!uuid(l.sale_id)||!uuid(l.lead_id)||!l.confirmed_at||time(l.confirmed_at)===null||!tik.has(l.lead_id)||!sales.has(l.sale_id)){flag('INVALID_SALE_LINK','TikTok',uuid(l.lead_id)?l.lead_id:null);continue}
  const arr=confirmed.get(l.lead_id)||[];
  if(!arr.includes(l.sale_id))arr.push(l.sale_id);
  confirmed.set(l.lead_id,arr);
 }
 const record=(source,row)=>{
  const t=source==='TikTok',name=bounded(t?row.name:row.customer_name,100),phone=normalizePhone(t?row.phone:row.customer_phone),key=source+':'+row.id;
  if(!phone||!name){flag('INVALID_CONTACT',source,row.id);return}
  if(!t&&row.consent_confirmed!==true){flag('CONSENT_UNVERIFIED',source,row.id);return}
  const old=refs.get(key);
  if(old&&normalizePhone(old.phone)!==phone){flag('SOURCE_PHONE_CHANGED',source,row.id);return}
  const vehicleId=uuid(row.vehicle_id)?row.vehicle_id:null;
  if(vehicleId&&!vehicles.has(vehicleId))flag('VEHICLE_MISSING',source,row.id);
  const sourceStatus=bounded(row.status,40);
  const allowed=t?['new','contacted','not_interested']:source==='Agen'?['new','won']:['new'];
  if(!allowed.includes(sourceStatus))flag('STATUS_REVIEW',source,row.id);
  const due=t?malaysiaDay(lastFollow.get(row.id)?.next_followup_at):null;
  const staffId=t&&uuid(row.assigned_to)?staff.get(row.assigned_to)||null:null;
  const sourceStaffId=t&&uuid(row.assigned_to)?row.assigned_to:null;
  if(t&&row.assigned_to&&!staffId&&!directory.has(sourceStaffId))flag('STAFF_UNMAPPED',source,row.id);
  const saleIds=t?(confirmed.get(row.id)||[]):source==='Agen'&&uuid(row.linked_sale_id)?[row.linked_sale_id]:[];
  const evidence=[];
  for(const saleId of saleIds){
   const sale=sales.get(saleId),customer=sale&&customers.get(sale.customer_id);
   if(!sale||!['sold','reserved'].includes(sale.status)||!customer||normalizePhone(customer.phone)!==phone||(vehicleId&&sale.vehicle_id!==vehicleId)){flag('SALE_LINK_CONFLICT',source,row.id);continue}
   evidence.push({sale_id:sale.id,vehicle_id:sale.vehicle_id,status:sale.status,sold_at:sale.sold_at||null});
  }
  if(sourceStatus==='won'&&!evidence.some(x=>x.status==='sold'))flag('WON_NOT_VERIFIED',source,row.id);
  if(sourceStatus==='not_interested')flag('NOT_INTERESTED_REVIEW',source,row.id);
  const rec={source,source_id:row.id,source_status:sourceStatus,source_created_at:row.created_at||null,vehicle_id:vehicleId,model:carName(vehicles.get(vehicleId)),agent_id:source==='Agen'&&uuid(row.agent_id)?row.agent_id:null,staff_id:staffId,source_staff_id:sourceStaffId,due,sale_evidence:evidence,consent:t?'not_provided_by_source':'confirmed',name,phone};
  const g=groups.get(phone)||[];g.push(rec);groups.set(phone,g);
 };
 for(const [source,rows] of [['TikTok',tik],['Katalog',cat],['Agen',ag]])for(const r of rows.values())record(source,r);
 const create=[],attach=[],saleReview=[];
 for(const [phone,items] of [...groups.entries()].sort(([a],[b])=>a.localeCompare(b))){
  items.sort((a,b)=>(time(a.source_created_at)??Infinity)-(time(b.source_created_at)??Infinity)||a.source.localeCompare(b.source)||a.source_id.localeCompare(b.source_id));
  const first=items[0],existing=crmPhones.get(phone),models=[...new Set(items.map(x=>x.model).filter(Boolean))],staffIds=[...new Set(items.map(x=>x.staff_id).filter(Boolean))],dates=items.map(x=>x.due).filter(Boolean).sort();
  const evidence=[...new Map(items.flatMap(x=>x.sale_evidence).map(x=>[x.sale_id,x])).values()];
  if(models.length>1)flag('MULTIPLE_MODELS',first.source,first.source_id);
  const originalStaffIds=[...new Set(items.map(x=>x.source_staff_id).filter(Boolean))];
  if(staffIds.length>1||originalStaffIds.length>1)flag('MULTIPLE_ASSIGNEES',first.source,first.source_id);
  const sourceRefs=items.map(({name,phone,...r})=>r);
  // Existing CRM fields are never automatically overwritten. Sales are review suggestions, not status writes.
  if(existing){attach.push({crm_lead_id:existing.id,expected_version:existing.version,source_refs:sourceRefs})}
  else{
   const payload={name:first.name,phone,car:models.length===1?models[0]:'',source:first.source,assigned_to:staffIds.length===1&&originalStaffIds.length===1?staffIds[0]:null,stage:items.some(x=>x.source_status==='contacted')?'Dihubungi':'Lead baharu',budget:null,due:dates[0]||null,priority:'Normal',note:''};
   create.push({payload,source_refs:sourceRefs});
  }
  if(evidence.length)saleReview.push({crm_lead_id:existing?.id||null,phone,proposed_stage:evidence.some(x=>x.status==='sold')?'Jualan selesai':'Booking',evidence});
 }
 // Mirror stock only as a projection; never mutate inventory. Do not use purchase/loan prices as cash price.
 const stock=[];
 for(const v of vehicles.values()){
  if(effectiveStock(v)!=='available')continue;
  const price=[asNumber(v.promo_price),asNumber(v.asking_price)].find(n=>Number.isFinite(n)&&n>0);
  if(!price||!carName(v)){flag('STOCK_PRICE_OR_MODEL_MISSING','Inventori',v.id);continue}
  stock.push({vehicle_id:v.id,model:carName(v),price,available:true,published:v.is_published===true});
 }
 return {create,attach,saleReview,stock,review,counts:{source_rows:tik.size+cat.size+ag.size,unique_contacts:groups.size,new_leads:create.length,existing_leads:attach.length,stock:stock.length,review_items:review.length,sale_candidates:saleReview.length}};
}
