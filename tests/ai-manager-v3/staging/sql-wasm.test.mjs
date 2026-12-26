// Local PostgreSQL WASM SQL semantics test, not Supabase Auth/HTTP or multi-connection concurrency proof.
// Install only @electric-sql/pglite@0.6.4 in a local test folder; no hosted DB.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
import {analyze} from './supabase/functions/ai-manager-v3/core.mjs';
const base=new URL('./supabase/',import.meta.url);
const owner='00000000-0000-4000-8000-000000009001',staff='00000000-0000-4000-8000-000000009002';
test('actual PostgreSQL WASM migration, synthetic snapshot, phone normalization, grants and atomic budget semantics',async()=>{
 const db=new PGlite();
 try{
  // Stub only Supabase's built-in roles and auth.uid. This is not a signed-in Auth test.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  for(const path of ['migrations/20261227000100_synthetic_fixture_schema.sql','migrations/20261227000200_v3_read_model_and_atomic_budget.sql','seed.sql'])await db.exec(await fs.readFile(new URL(path,base),'utf8'));
  await db.query('insert into public.profiles(id,role,enabled) values ($1,$2,true),($3,$4,true)',[owner,'owner',staff,'staff']);
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  assert.equal((await db.query('select count(*)::int as n from public.profiles')).rows[0].n,1);
  await assert.rejects(db.query('select public.ada_ai_v3_snapshot($1,$2)',[owner,'v3-synthetic-business']));
  await assert.rejects(db.query('select public.ada_ai_v3_reserve($1)',[owner]));
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query('select public.ada_ai_v3_snapshot($1,$2)',[owner,'v3-synthetic-business']));
  await db.exec('reset role;set role service_role');
  assert.equal((await db.query('select public.ada_ai_v3_snapshot($1,$2) as j',[staff,'v3-synthetic-business'])).rows[0].j,null);
  const snapshot=(await db.query('select public.ada_ai_v3_snapshot($1,$2) as j',[owner,'v3-synthetic-business'])).rows[0].j;
  const r=analyze(snapshot,new Date().toISOString());
  assert.deepEqual(r.stock.map(v=>v.ref).sort(),['ADA-9001','ADA-9004','ADA-9006','ADA-9007']);
  assert.equal(r.stock.find(v=>v.ref==='ADA-9001').recordedCost,13050);
  for(const ref of ['ADA-9004','ADA-9006','ADA-9007'])assert.equal(r.stock.find(v=>v.ref===ref).minPrice,null);
  assert.equal(r.sales.length,1);assert.ok(r.sales[0].id.endsWith('5001'));
  assert.equal((await db.query('select public.ada_ai_v3_reserve($1) as ok',[staff])).rows[0].ok,false);
  const results=await Promise.all(Array.from({length:21},()=>db.query('select public.ada_ai_v3_reserve($1) as ok',[owner])));
  assert.equal(results.filter(r=>r.rows[0].ok===true).length,20);assert.equal(results.filter(r=>r.rows[0].ok===false).length,1);
  const amount=await db.query('select reserved_cents from public.ada_ai_v3_pilot_budget');assert.equal(amount.rows[0].reserved_cents,500);
 }finally{await db.close()}
});
