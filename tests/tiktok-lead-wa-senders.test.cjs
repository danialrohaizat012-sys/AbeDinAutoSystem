const test=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../supabase/functions/tiktok-wa/senders.mjs');
const payload=(name,phone,lock=null)=>({name,status:'WORKING',me:{id:phone+'@c.us',reachoutTimelock:lock}});
test('two known numbers, manual selection only and no fallback',async()=>{
 const {inspectSender,selectSender}=await load();
 const a=inspectSender('default',payload('default','601156366925'));
 const b=inspectSender('tester',payload('tester','601111022216'));
 assert.equal(selectSender('default',[a,b],true).session,'default');
 assert.equal(selectSender('tester',[a,b],true).session,'tester');
 assert.equal(selectSender('tester',[a,b],false),null);
 assert.equal(selectSender('other',[a,b],true),null);
 assert.equal(selectSender('default',[b],true),null);
});
test('reject mismatched number, disconnected, unknown restriction and active lock',async()=>{
 const {inspectSender,selectSender}=await load();
 const a=inspectSender('default',payload('default','601156366925'));
 const b=inspectSender('tester',payload('tester','601111022216',{isActive:true}));
 assert.equal(selectSender('default',[a,b],true),null);
 assert.equal(inspectSender('tester',payload('tester','601156366925')).ready,false);
 assert.equal(inspectSender('tester',{...payload('tester','601111022216'),status:'STOPPED'}).ready,false);
 assert.equal(inspectSender('tester',{name:'tester',status:'WORKING',me:{id:'601111022216@c.us'}}).ready,false);
});
