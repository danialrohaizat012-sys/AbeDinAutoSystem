import assert from "node:assert/strict";
import {pilotEligible,pilotTurn} from "../supabase/functions/wa-manager/hybrid.ts";
const real=Date.now;
Date.now=()=>Date.parse('2026-12-26T08:00:00+08:00');
const args=["hq","bisnes",false,"claude-haiku-5-5","nak booking"];
assert.equal(pilotEligible(...args),true);
for(const [i,x] of [[0,'personal'],[1,'peribadi'],[2,true],[3,'override'],[4,'salam']]){
 const a=[...args];a[i]=x; assert.equal(pilotEligible(...a),false);
}
const input={reply:'Test',kereta:[],sudah_tahu:{}};
const payload={model:args[3],tool_choice:{type:"tool",name:"balas"},system:"hello",max_tokens:1500,tools:[{input_schema:{required:["reply"],properties:{reply:{type:"string"}}}}]};
let patches=[],count=0,claim={slot:1,arm:"hybrid",until:"2027-01-02T08:00:00+08:00"};
let db={rpc:()=>({abortSignal:async()=>({data:claim})}),from:()=>({update:p=>{patches.push(p);return db}}),eq:()=>db,abortSignal:async()=>({})};
const call=()=>pilotTurn(db,'uid','time',payload,{},JSON.stringify);
let failure=false, draft=input;
globalThis.fetch=async(url,req)=>{
 count++;
 const q=JSON.parse(req.body);assert.equal(q.tool_choice.type,"auto");assert.equal(q.model,"claude-sonnet-5-6");
 return {ok:!failure,json:async()=>({stop_reason:"tool_use",usage:{input_tokens:14000,output_tokens:600},content:[{type:"tool_use",name:"balas",input:draft}]})};
};
let r=await call();assert.equal(r.draft.reply,'Test');assert.equal(patches.at(-1).sonnet_micro,34000);
assert.equal(payload.tool_choice.type,"tool");
await r.measure({input_tokens:5,output_tokens:2});await r.measure({input_tokens:8,output_tokens:3});assert.equal(patches.at(-1).haiku_in,13);
draft={};assert.equal((await call()).draft,null);assert.equal(patches.at(-1).result,"invalid");
failure=true;assert.equal((await call()).draft,null);assert.equal(patches.at(-1).result,"error");
claim.arm="haiku";assert.equal((await call()).draft,null);assert.equal(count,3);
claim.arm="hybrid";payload.system='a'.repeat(87000);assert.equal(await call(),null);payload.system='';
Date.now=()=>Date.parse('2027-01-03T00:00:00+08:00');assert.equal(pilotEligible(...args),false);
assert.equal(await call(),null);claim=null;assert.equal(await call(),null);assert.equal(count,3);
Date.now=real;console.log("PASS eligibility, isolation, tool schema, token metering, failures, control, size, expiry, no reservation");
