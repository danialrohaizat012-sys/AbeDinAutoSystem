// Runs the Scriptable widget with stand-ins for Scriptable's own objects.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('js/ads-widget.scriptable.js','utf8');
async function run(response,{family='medium',key='k',offlineCache}={}){
 const shown=[];
 const node=()=>({addText:v=>{shown.push(v);return {}},addStack:node,addSpacer(){},setPadding(){},layoutVertically(){},centerAlignContent(){}});
 class LinearGradient{}
 class ListWidget{constructor(){Object.assign(this,node())} async presentMedium(){}}
 class Request{async loadString(){if(response instanceof Error)throw response;return JSON.stringify(response)}}
 const files={joinPath:()=>'p',documentsDirectory:()=>'d',writeString(){},fileExists:()=>!!offlineCache,readString:()=>JSON.stringify(offlineCache)};
 const globals={ListWidget,Request,Color:class{},Size:class{},Font:{boldSystemFont(){},systemFont(){},heavySystemFont(){},boldMonospacedSystemFont(){},regularMonospacedSystemFont(){}},LinearGradient,FileManager:{local:()=>files},Keychain:{contains:()=>!!key,get:()=>key,set(){}},config:{runsInWidget:true,widgetFamily:family},Script:{setWidget(){},complete(){}},Alert:class{}};
 const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
 await new AsyncFunction(...Object.keys(globals),source)(...Object.values(globals));
 return shown;
}
const ymd=ago=>new Date(Date.now()+8*3600000-ago*86400000).toISOString().slice(0,10);
const data={end_date:'2026-12-09',daily_fetched_at:'2026-12-10T01:05:00+00:00',
 daily:[{date:ymd(1),spend:80,clicks:40,chats:4,impressions:3000},{date:ymd(0),spend:12.5,clicks:5,chats:null,impressions:400}],
 accounts:[{spend:100,clicks:60,chats:5},{spend:100,clicks:40,chats:5}],alert:{title:'Amaran iklan: 7 perkara perlu disemak',body:'x'}};
const has=(s,...values)=>values.forEach(v=>assert.ok(s.includes(v),v+' in '+s));

test('medium shows today, yesterday and 7 days',async()=>has(await run(data),'ABE DIN ADS','⟳ 09:05','RM12.50','smlm RM80.00','smlm 40','7 HARI','RM200.00','100','10','RM20.00','● 7 amaran hari ini'));
test('small shows today and yesterday cost',async()=>has(await run(data,{family:'small'}),'KOS HARI INI','RM12.50','Semalam RM80.00'));
test('large lists each date with cost per click',async()=>has(await run(data,{family:'large'}),'Tarikh',ymd(1).slice(8)+'/'+ymd(1).slice(5,7),'RM20.00','Tayangan 400 · smlm 3,000'));
test('an old list is not shown as today',async()=>{const s=await run({...data,daily:[{date:ymd(3),spend:99}]});assert.ok(!s.includes('RM99.00'),String(s))});
test('missing figures show a dash, not zero',async()=>{const s=await run({accounts:[{spend:null,clicks:null,chats:null}]});assert.ok(!s.includes('0')&&!s.includes('RM0.00'));assert.ok(s.filter(v=>/—/.test(v)).length>=8)});
test('wrong key and no key explain what to do',async()=>{assert.ok((await run(null)).some(v=>/Kunci tidak sah/.test(v)));assert.ok((await run(data,{key:null})).some(v=>/masukkan kunci/.test(v)))});
test('offline falls back to the last figures',async()=>assert.ok((await run(Error('off'),{offlineCache:data})).some(v=>/Luar talian/.test(v))));
