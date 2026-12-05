import test from 'node:test';import assert from 'node:assert/strict';import {readOwnerPilot} from '../crm/dashboard-owner-v1.mjs';
const uid='11111111-1111-4111-8111-111111111111', snapshot={owner:'Fixture',total:0,stages:{},leads:[]};
const jwt=(extra={})=>'e30.'+Buffer.from(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:uid,role:'authenticated',iat:Math.floor(Date.now()/1000)-10,exp:Math.floor(Date.now()/1000)+3000,...extra})).toString('base64url')+'.synthetic';
const session=async()=>({data:{session:{user:{id:uid},access_token:jwt()}}});
test('fixed CRM bridge GET uses main token, no password or session write',async()=>{
 const s=await readOwnerPilot({ownerId:uid,getSession:session,refreshSession:()=>{throw Error('Unexpected refresh')},fetcher:async(url,init)=>{
 assert.equal(url,'https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot');assert.equal(init.method,'GET');assert.match(init.headers.Authorization,/^Bearer e30\./);assert.match(init.headers.apikey,/^sb_publishable_/);assert.equal(init.body,undefined);assert.equal(init.credentials,'omit');return Response.json({snapshot});
 }});assert.deepEqual(s.snapshot,snapshot);assert.ok(s.until>Date.now());
});
test('renewal only on explicit user action',async()=>{let n=0;await readOwnerPilot({ownerId:uid,getSession:()=>{throw Error('Wrong path')},refreshSession:async()=>{n++;return session()},renew:true,fetcher:async()=>Response.json({snapshot})});assert.equal(n,1)});
test('missing session, stale token, wrong account and revoked UI blocked',async()=>{
 for(const [options,code] of [[{getSession:async()=>({data:{session:null}})},'AUTH_REQUIRED'],[{getSession:async()=>({data:{session:{user:{id:uid},access_token:jwt({iat:Math.floor(Date.now()/1000)-400})}}})},'SESSION_NOT_FRESH'],[{ownerId:'other'},'AUTH_REQUIRED'],[{stillOwner:()=>false},'AUTH_REQUIRED']]){
 await assert.rejects(()=>readOwnerPilot({ownerId:uid,getSession:session,fetcher:()=>{throw Error('Should not fetch')},...options}),e=>e.code===code)}
});
