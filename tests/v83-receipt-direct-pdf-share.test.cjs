const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.resolve(__dirname,'../app.html'),'utf8');
const start=app.indexOf('async function receiptWhatsApp(')>0?app.indexOf('async function receiptWhatsApp('):app.indexOf('function receiptWhatsApp(');
const end=app.indexOf('function isoDate(',start);
assert.ok(start>0&&end>start,'Receipt WhatsApp function should exist');
const src=app.slice(start,end);
test('receipt share function remains syntactically valid',()=>{
 assert.doesNotThrow(()=>new Function(src));
});
test('shows a green share button plus customer-chat and download buttons',()=>{
 assert.match(src,/data-wa-pdf-direct class="ada-wa-btn"/);
 assert.match(src,/data-wa-open class="secondary"/);
 assert.match(src,/data-wa-dl/);
 assert.match(src,/Kongsi \$\{docs\.length\} PDF \+ mesej ke WhatsApp/);
});
test('share sends every generated PDF with the edited message',()=>{
 assert.match(src,/files=docs\.map\(d=>d\.file\)/);
 assert.match(src,/navigator\.share\(\{files,text:msgText\(\),title:'Dokumen '\+no\}\)/);
 assert.match(src,/querySelector\('\[data-wa-pdf-direct\]'\)\.addEventListener\('click',/);
});
test('PDF sharing does not falsely claim WhatsApp delivery',()=>{
 assert.doesNotMatch(src,/Resit dikongsi\./);
 assert.match(src,/bukan mesej sampai/);
 assert.match(src,/Pastikan WhatsApp dan pelanggan dipilih/);
});
test('unsupported browser downloads every PDF, user must attach manually',()=>{
 assert.match(src,/if\(!canFile\|\|typeof navigator\.share!=='function'\)\{dl\(\)/);
 assert.match(src,/lampirkan dalam WhatsApp/);
});
test('document keeps customer phone, cancel handling and secure link',()=>{
 assert.match(src,/waPhone\(c\.phone\)/);
 assert.match(src,/e\?\.name==='AbortError'/);
 assert.match(src,/sale_receipt_link/);
});
test('customer action opens the saved number with the edited message on any browser',async()=>{
 const receiptSource=app.slice(app.indexOf('function waPhone('),end);
 const message='Bayaran RM10 & resit #1';
 for(const canShare of [true,false]){
  const controls=new Map();
  const visited=[];
  const modal={
   querySelector(selector){
    if(selector==='[name=watext]')return {value:message};
    if(!controls.has(selector))controls.set(selector,{addEventListener(){}});
    return controls.get(selector);
   }
  };
  const render=new Function('navigator','window','File','safe','cloudModal',
    receiptSource+'\nreturn receiptWhatsApp;')(
    {canShare:()=>canShare},{location:{assign:url=>visited.push(url)}},
    class {},String,()=>modal);
  for(const phone of ['012-345 6789','+60 12-345 6789','']){
   await render({docs:[],no:'X',x:{id:1},c:{phone},v:{},paid:0,bal:0});
   controls.get('[data-wa-open]').onclick();
  }
  const expected='https://wa.me/60123456789?text='+encodeURIComponent(message);
  assert.deepEqual(visited,[expected,expected]);
 }
});
