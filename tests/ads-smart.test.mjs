import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateSmart,alertMessage} from '../js/marketing-ads-smart.js';
import {planBudget} from '../js/marketing-ads-planner.js';

const acc=(profile,cost,chat)=>({profile,cost,new_messaging_conversations_7d:chat});
const camp=(name,cost,chat,extra={})=>({profile:'A',adcampaign_name:name,campaignobjective:'OUTCOME_ENGAGEMENT',cost,new_messaging_conversations_7d:chat,...extra});

test('server copy of the rules is identical',()=>{
 assert.equal(readFileSync('js/marketing-ads-smart.js','utf8'),readFileSync('supabase/functions/ada-meta-ads-read/smart.js','utf8'));
});
test('alerts when account cost per chat rises against its own previous period',()=>{
 const r=evaluateSmart({accounts:[acc('A',200,10)],previous_accounts:[acc('A',100,10)],campaigns:[]});
 assert.deepEqual(r.alerts.map(a=>a.type),['account_cost']);
});
test('small samples and missing values never alert',()=>{
 const r=evaluateSmart({accounts:[acc('A',200,3),acc('B',null,null)],previous_accounts:[acc('A',100,9),acc('B',50,20)],campaigns:[]});
 assert.equal(r.alerts.length,0);assert.equal(alertMessage(r),null);
});
test('waste and costly campaigns are judged against the account average',()=>{
 const r=evaluateSmart({accounts:[],previous_accounts:[],campaigns:[camp('good',100,20),camp('none',40,null),camp('dear',80,4),camp('tiny',5,0),{...camp('traffic',90,0),campaignobjective:'OUTCOME_TRAFFIC'}]});
 assert.deepEqual(r.waste.map(x=>x.name),['none']);
 assert.deepEqual(r.costly.map(x=>x.name),['dear']);
 assert.equal(r.wasteSpend,40);
});
test('campaign trend needs ten chats in both periods',()=>{
 const r=evaluateSmart({accounts:[],previous_accounts:[],campaigns:[camp('up',200,10,{prev_cost:100,prev_chats:10}),camp('thin',200,10,{prev_cost:10,prev_chats:2})]});
 assert.deepEqual(r.trends.map(t=>t.name),['up']);
 assert.equal(r.alerts.filter(a=>a.type==='trend').length,1);
});
test('account filter limits alerts',()=>{
 const s={accounts:[acc('A',200,10),acc('B',200,10)],previous_accounts:[acc('A',100,10),acc('B',100,10)],campaigns:[]};
 assert.equal(evaluateSmart(s,'B').alerts.length,1);
});
test('budget compares suggestion with real daily spend and lists spend without results',()=>{
 const p=planBudget([camp('a',70,35),camp('b',70,14),camp('c',30,0)],20,'messages',7);
 assert.equal(p.currentDaily,20);
 assert.equal(p.items.reduce((s,x)=>s+x.planned,0),20);
 assert.deepEqual(p.items.map(x=>x.advice),['Naikkan','Kurangkan']);
 assert.deepEqual(p.noResult.map(x=>x.name),['c']);
 assert.equal(planBudget([camp('a',70,35),camp('b',70,14)],20,'messages').items[0].advice,null);
});
