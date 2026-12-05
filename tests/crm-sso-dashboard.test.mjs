import test from 'node:test';import assert from 'node:assert/strict';import {readOwnerPilot} from '../crm-bridge-draft/dashboard-pilot.mjs';
const snapshot={owner:'Fixture',total:0,stages:{},leads:[]};
const session=async()=>({data:{session:{access_token:'synthetic-main-token'}}});
test('native owner pilot uses fixed CRM bridge GET with main token only',async()=>{
 let called=0;
 const s=await readOwnerPilot({getSession:session,refreshSession:()=>{throw Error('Unexpected refresh')},fetcher:async(url,init)=>{
 called++;assert.equal(url,'https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot');
 assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer synthetic-main-token');assert.equal(init.body,undefined);
 assert.equal(init.credentials,'omit');return Response.json({snapshot});
 }});
 assert.equal(called,1);assert.deepEqual(s,snapshot);
});
test('renewal only when explicitly requested',async()=>{
 let n=0;
 await readOwnerPilot({getSession:()=>{throw Error('Wrong path')},refreshSession:async()=>{n++;return session()},renew:true,fetcher:async()=>Response.json({snapshot})});
 assert.equal(n,1);
});
test('missing session and stale session do not fall back to CRM passwords',async()=>{
 await assert.rejects(()=>readOwnerPilot({getSession:async()=>({data:{session:null}}),fetcher:()=>{throw Error('Should not fetch')}}),e=>e.code==='AUTH_REQUIRED');
 await assert.rejects(()=>readOwnerPilot({getSession:session,fetcher:async()=>Response.json({code:'SESSION_NOT_FRESH'},{status:401})}),e=>e.code==='SESSION_NOT_FRESH');
});
