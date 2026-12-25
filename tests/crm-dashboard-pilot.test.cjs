const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app.html','utf8'), menu=fs.readFileSync('js/admin-menu.js','utf8');
const guard=app.slice(app.indexOf('function canPage('),app.indexOf('\n\nlet reportYear='));
const canPage=vm.runInNewContext(guard+';canPage');
test('CRM is owner only even when staff permissions grant it',()=>{
 assert.equal(canPage(null,'smartcrm'),false);
 for(const role of ['operations','sales_advisor','staff','runner','admin'])assert.equal(canPage({role,enabled:true,permissions:{smartcrm:true}},'smartcrm'),false);
 assert.equal(canPage({role:'owner',enabled:false},'smartcrm'),false);
 assert.equal(canPage({role:'owner',enabled:true},'smartcrm'),true);
});
test('native and desktop menus start hidden and have same page id',()=>{
 assert.equal((app.match(/data-cloud-page="smartcrm" hidden/g)||[]).length,2);
 assert.match(menu,/'customers',(?:'[a-z]+',)*'reports','smartcrm','marketingads'/);
 assert.match(app,/if\(!profile\|\|!canPage\(profile,page\)\)return false/);
});
test('native CRM loader guards owner and destroys CRM when navigating or logging out',()=>{
 const f=app.slice(app.indexOf('function renderSmartCrmPilot('),app.indexOf('function renderCloud('));
  assert.match(f,/import\('\/crm\/dashboard-owner-v\d+\.mjs\?v=\d+'\)/);
 assert.match(f,/stillOwner/);
 assert.doesNotMatch(f,/iframe|access_token|localStorage|postMessage/);
 assert.match(app,/staffPanel\.hidden=true;clearSmartCrmPilot\(\)/);
 assert.match(app,/if\(current==='smartcrm'\)\{renderSmartCrmPilot\(\);return\}clearSmartCrmPilot\(\)/);
 assert.match(f,/old&&old\.dataset\.owner===profile\.id/);
});
test('CRM uses the main Supabase project, read-only views and owner endpoints',()=>{
 const main='https://buzpdyvvoiqgbeventwm.supabase.co';
 const read=path=>fs.readFileSync('crm/'+path,'utf8');
 const crm=read('index.html');
 assert.ok(crm.includes("url:'"+main+"',projectRef:'buzpdyvvoiqgbeventwm'"));
 assert.ok(crm.includes('readOnly:true'));
 assert.ok(crm.includes("path.replace('/rest/v1/crm_', '/rest/v1/ada_crm_')"));
 const workspace=read('dashboard-owner-v4.mjs'),sync=read('sync-center-v4.mjs');
 assert.ok(workspace.includes(main+'/functions/v1/crm-owner-workspace-v3'));
 assert.ok(sync.includes(main+'/functions/v1/crm-owner-sync-v4'));
 for(const file of [crm,workspace,sync,read('sync-browse-v4.mjs')]){
  assert.equal(file.includes('abqrgiebeoyzowvxeggj'),false,'CRM must not depend on the retired project');
 }
});
