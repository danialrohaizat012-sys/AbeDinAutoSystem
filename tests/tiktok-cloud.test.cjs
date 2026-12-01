const test=require('node:test'),assert=require('node:assert/strict');
test('official Cloud API safety rules',async()=>{const {ready,phoneKey,optedOut,payload}=await import('../supabase/functions/tiktok-cloud-api/rules.mjs');
assert.equal(ready({}),false);assert.equal(phoneKey('60123456789'),'+60123456789');assert.equal(phoneKey('0123456789'),null);assert.equal(optedOut('Tidak berminat.'),true);assert.equal(optedOut('Saya berminat'),false);
const config={WA_CLOUD_SEND_ENABLED:'true',WA_CLOUD_GRAPH_VERSION:'v27.0',WA_CLOUD_PHONE_ID:'123',WA_CLOUD_WABA_ID:'456',WA_CLOUD_TEMPLATE:'first_contact',WA_CLOUD_LANGUAGE:'ms',WA_CLOUD_ACCESS_TOKEN:'test',WA_CLOUD_APP_SECRET:'test',WA_CLOUD_VERIFY_TOKEN:'test'};
assert.equal(ready(config),true);assert.equal(ready({...config,WA_CLOUD_SEND_ENABLED:'false'}),false);assert.equal(ready({...config,WA_CLOUD_APP_SECRET:''}),false);
assert.deepEqual(payload('+60123456789','first_contact','ms'),{messaging_product:'whatsapp',to:'60123456789',type:'template',template:{name:'first_contact',language:{code:'ms'}}});assert.throws(()=>payload('bad','x','ms'));});
