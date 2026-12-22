const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const read=name=>readFileSync(resolve(__dirname,'..',name),'utf8');
const code=read('js/ai-center.js');

test('Owner AI | active owner only and both menus',()=>{
  const app=read('app.html');
  const guard=Function('return '+app.match(/function canPage\(p,page\).*/)[0])();
  assert.equal(app.split('data-cloud-page="aicenter" hidden').length,3);
  for(const [role,enabled,expected] of [['owner',true,true],['owner',false,false],['operations',true,false],['staff',true,false],['sales_advisor',true,false]]){
    assert.equal(guard({role,enabled,permissions:{aicenter:true}},'aicenter'),expected);
  }
  assert.equal(guard(null,'aicenter'),false);
});

test('Owner AI | KL rollover, duplicates, withdrawals and 60-day boundary',async()=>{
  const {summary}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const result=summary([
    {status:'available',withdrawn_at:'x'},
    {status:'available',catalogue_status:'reserved'},
    {status:'available',created_at:'2026-10-23T00:00:00+08:00'},
    {status:'available',created_at:'2026-10-22T23:59:59+08:00'}
  ],['2026-11-30T16:00Z','2026-11-30T16:00Z','2026-11-30T15:59Z'].map((sold_at,i)=>({sold_at,vehicle_id:i===2?2:1,status:'sold'})),
  Date.parse('2026-12-22T09:00Z'));
  assert.deepEqual([result.active,result.sold,result.old],[2,1,1]);
});

for(const width of [390,1280]) test('Owner AI | V2 history, isolation and layout '+width+'px',async()=>{
  const browser=await require('playwright').chromium.launch({headless:true});
  try{
    const p=await browser.newPage({viewport:{width,height:860}});
    await p.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/')return route.fulfill({contentType:'text/html',body:'<div id="host"></div>'});
      if(['/js/ai-center.js','/js/ai-owner-v2.js'].includes(path))
        return route.fulfill({contentType:'text/javascript',body:read(path.slice(1))});
      return route.abort();
    });
    await p.goto('https://owner-demo.invalid/');
    await p.evaluate(async()=>{
      const {mount}=await import('/js/ai-center.js');
      const events=[];
      const client={
        rpc:async()=>({data:4}),from:()=>({
          select:()=>({order:()=>({limit:async()=>({data:events.slice()})})}),
          insert:row=>({select:()=>({single:async()=>{
            const data={...row,id:events.length+1,created_at:new Date().toISOString()};
            events.unshift(data);return {data};
          }})})
        })
      };
      window.render=(role='owner')=>mount(document.getElementById('host'),{
        profile:{role,enabled:true,id:'account'},lastRefreshAt:Date.now(),
        services:{client,active:()=>true,finance:async()=>({target:5000,net:2000})},
        sales:[{id:1,status:'reserved'}],vehicles:[{id:2,status:'available',created_at:'2020-01-01',is_published:true,model:'<img>'},{id:3,status:'available'}]});
      await window.render();
    });
    assert.equal(await p.locator('aside').count(),5);
    assert.equal(await p.locator('img').count(),0);
    const sales=p.locator('aside').filter({hasText:'Jualan'});
    for(const label of ['Lulus','Tolak']){
      await p.getByRole('button',{name:label+' · Jualan'}).click({timeout:3000});
      await p.getByRole('button',{name:'Batal · Jualan'}).waitFor({timeout:3000});
      await p.evaluate(()=>window.render());
      assert.match(await sales.locator('output').innerText(),label==='Lulus'?/Diluluskan/:/Ditolak/);
      await p.getByRole('button',{name:'Batal · Jualan'}).click({timeout:3000});
      await p.getByRole('button',{name:'Lulus · Jualan'}).waitFor({timeout:3000});
    }
    await p.locator('summary').last().click();
    assert.equal(await p.locator('ol li').count(),4);
    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await p.evaluate(()=>window.render('staff'));
    assert.equal(await p.locator('aside').count(),0);
  } finally {await browser.close()}
});