import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSyncPlan,normalizePhone,effectiveStock} from '../crm-sync-draft/planner.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const t='2026-12-01T00:00:00Z';
const row=(n,phone='0119999001',extra={})=>({id:id(n),name:'Fixture',phone,status:'new',created_at:t,...extra});
const direct=(n,extra={})=>({id:id(n),customer_name:'Fixture',customer_phone:'+60119999001',consent_confirmed:true,status:'new',created_at:t,...extra});
const base=()=>({complete:true,tiktok:[],catalogue:[],agents:[],vehicles:[],sales:[],customers:[],followups:[],saleLinks:[],crmLeads:[],sourceRefs:[],staffLinks:[]});
const run=(x)=>buildSyncPlan({...base(),...x});
test('normalization collapses local, country code and E164; rejects malformed',()=>{
 for(const p of ['011-9999 001','60119999001','+60 (11) 9999-001'])assert.equal(normalizePhone(p),'+60119999001');
 for(const p of ['',null,'abc','011-abc','++60119999001','12345'])assert.equal(normalizePhone(p),null);
});
test('three sources same phone produce one lead and three references',()=>{
 const p=run({tiktok:[row(1,'0119999001',{status:'contacted'})],catalogue:[direct(2)],agents:[direct(3)]});
 assert.equal(p.create.length,1);assert.equal(p.create[0].source_refs.length,3);assert.equal(p.create[0].payload.stage,'Dihubungi');assert.equal(p.create[0].payload.phone,'+60119999001');
});
test('existing CRM record is not overwritten and repeated planning deterministic',()=>{
 const input={...base(),tiktok:[row(1)],crmLeads:[{id:id(9),phone:'+60119999001',version:4,stage:'Booking',note:'keep'}]};
 const snapshot=JSON.stringify(input),a=buildSyncPlan(input);assert.deepEqual(a,buildSyncPlan(input));assert.equal(JSON.stringify(input),snapshot);assert.equal(a.create.length,0);assert.equal(a.attach[0].expected_version,4);assert.equal(a.attach[0].payload,undefined);
});
test('invalid contact and unverified catalogue/agent consent quarantined',()=>{
 const p=run({tiktok:[row(1,'bad')],catalogue:[direct(2,{consent_confirmed:undefined})],agents:[direct(3,{consent_confirmed:false})]});assert.equal(p.create.length,0);assert.equal(p.review.length,3);
});
test('source ID phone change quarantined instead of moving source link',()=>{
 const p=run({tiktok:[row(1,'0129999001')],crmLeads:[{id:id(9),phone:'+60119999001',version:1}],sourceRefs:[{source:'TikTok',source_id:id(1),crm_lead_id:id(9)}]});assert.equal(p.create.length,0);assert.equal(p.review[0].code,'SOURCE_PHONE_CHANGED');
});
test('source order deterministic and multiple car interests retained',()=>{
 const v=[{id:id(6),make:'Perodua',model:'Myvi',status:'available',asking_price:20000},{id:id(7),make:'Proton',model:'Saga',status:'available',asking_price:22000}];
 const p=run({catalogue:[direct(2,{vehicle_id:id(6)}),direct(3,{vehicle_id:id(7)})],vehicles:v});assert.equal(p.create[0].payload.car,'');assert.equal(p.create[0].source_refs.length,2);assert.ok(p.review.some(x=>x.code==='MULTIPLE_MODELS'));
});
test('sales matching phone only never closes lead; verified link proposes sale but no write',()=>{
 const data={tiktok:[row(1)],sales:[{id:id(8),customer_id:id(9),vehicle_id:id(6),status:'sold'}],customers:[{id:id(9),phone:'0119999001'}]};
 assert.equal(run(data).saleReview.length,0);
 const p=run({...data,saleLinks:[{lead_id:id(1),sale_id:id(8),confirmed_at:t}]});
 assert.equal(p.saleReview[0].proposed_stage,'Jualan selesai');assert.equal(p.create[0].payload.stage,'Lead baharu');
});
test('wrong sale phone or vehicle produces review only',()=>{
 const p=run({agents:[direct(3,{status:'won',linked_sale_id:id(8),vehicle_id:id(6)})],sales:[{id:id(8),customer_id:id(9),vehicle_id:id(7),status:'sold'}],customers:[{id:id(9),phone:'0119999001'}]});assert.equal(p.saleReview.length,0);assert.ok(p.review.some(x=>x.code==='SALE_LINK_CONFLICT'));
});
test('latest followup per lead in Malaysia timezone; explicit staff map only',()=>{
 const p=run({tiktok:[row(1,'0119999001',{assigned_to:id(8)})],followups:[{id:id(2),lead_id:id(1),created_at:t,next_followup_at:'2026-12-07T20:00:00Z'},{id:id(3),lead_id:id(1),created_at:'2026-12-02T00:00:00Z',next_followup_at:'2026-12-08T20:00:00Z'}],staffLinks:[{main_user_id:id(8),crm_user_id:id(9),active:true}]});assert.equal(p.create[0].payload.due,'2026-12-09');assert.equal(p.create[0].payload.assigned_to,id(9));
});
test('not interested preserves evidence and asks review, no automatic lost',()=>{
 const p=run({tiktok:[row(1,'0119999001',{status:'not_interested'})]});assert.equal(p.create[0].payload.stage,'Lead baharu');assert.equal(p.review[0].code,'NOT_INTERESTED_REVIEW');
});
test('stock uses effective status and valid advertised prices, never cost',()=>{
 const v=(n,extra)=>({id:id(n),make:'Perodua',model:'Myvi',status:'available',asking_price:30000,...extra});
 const p=run({vehicles:[v(1,{promo_price:25000}),v(2,{withdrawn_at:t}),v(3,{catalogue_status:'reserved'}),v(4,{catalogue_status:'sold'}),v(5,{asking_price:0,purchase_cost:10000}),v(6,{status:'sold'}),v(7,{promo_price:0})]});assert.equal(p.stock.length,2);assert.equal(p.stock[0].price,25000);assert.equal(p.stock[1].price,30000);assert.equal(effectiveStock(v(8,{withdrawn_at:t})),'withdrawn');
});
test('incomplete, duplicate source IDs and ambiguous existing CRM phones fail closed',()=>{
 assert.throws(()=>buildSyncPlan({...base(),complete:false}),/Incomplete/);
 assert.throws(()=>run({tiktok:[row(1),row(1)]}),/duplicate/);
 assert.throws(()=>run({crmLeads:[{id:id(2),phone:'0119999001'},{id:id(3),phone:'+60119999001'}]}),/ambiguity/);
});

test('latest followup without due date never resurrects older followup',()=>{
 const p=run({tiktok:[row(1)],followups:[{id:id(2),lead_id:id(1),created_at:t,next_followup_at:'2026-12-07T20:00:00Z'},{id:id(3),lead_id:id(1),created_at:'2026-12-02T00:00:00Z',next_followup_at:null}]});assert.equal(p.create[0].payload.due,null);
});
