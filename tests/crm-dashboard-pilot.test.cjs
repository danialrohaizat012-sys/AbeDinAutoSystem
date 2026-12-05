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
 assert.match(menu,/'customers','reports','smartcrm','marketingads'/);
 assert.match(app,/if\(!profile\|\|!canPage\(profile,page\)\)return false/);
});
test('sandboxed iframe uses fixed URL without main token, and logout removes it',()=>{
 const f=app.slice(app.indexOf('function renderSmartCrmPilot('),app.indexOf('function renderCloud('));
 assert.match(f,/frame\.src='\/crm\/'/);
 assert.match(f,/sandbox','allow-scripts allow-forms'/);
 assert.doesNotMatch(f,/access_token|localStorage|postMessage|allow-same-origin|client\.auth/);
 assert.match(app,/staffPanel\.hidden=true;document\.getElementById\('ada-smartcrm-host'\)\?\.remove\(\)/);
 assert.match(app,/if\(current==='smartcrm'\)\{renderSmartCrmPilot\(\);return\}/);
 assert.match(f,/old&&old\.dataset\.owner===profile\.id/);
});
test('embedded module uses existing independent CRM config',()=>{
 const crm=fs.readFileSync('crm/index.html','utf8');
 assert.match(crm,/projectRef:'abqrgiebeoyzowvxeggj'/);
 assert.match(crm,/readOnly:true/);
 assert.doesNotMatch(crm,/buzpdyvvoiqgbeventwm/);
});
