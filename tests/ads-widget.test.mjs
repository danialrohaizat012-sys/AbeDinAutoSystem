// Runs the Scriptable widget with stand-ins for Scriptable's own objects.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('js/ads-widget.scriptable.js','utf8');
async function run(response,{family='medium',key='k',offlineCache}={}){
 const shown=[];
 const node=()=>({addText:v=>{shown.push(v);return {}},addStack:node,addSpacer(){},setPadding(){},layoutVertically(){},centerAlignContent(){}});
 class ListWidget{constructor(){Object.assign(this,node())} async presentMedium(){}}
 class Request{async loadString(){if(response instanceof Error)throw response;return JSON.stringify(response)}}
 const files={joinPath:()=>'p',documentsDirectory:()=>'d',writeString(){},fileExists:()=>!!offlineCache,readString:()=>JSON.stringify(offlineCache)};
 const globals={ListWidget,Request,Color:class{},Font:{boldSystemFont(){},systemFont(){}},FileManager:{local:()=>files},Keychain:{contains:()=>!!key,get:()=>key,set(){}},config:{runsInWidget:true,widgetFamily:family},Script:{setWidget(){},complete(){}},Alert:class{}};
 const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
 await new AsyncFunction(...Object.keys(globals),source)(...Object.values(globals));
 return shown;
}
const data={end_date:'2026-12-09',accounts:[{spend:100,chats:5},{spend:100,chats:5}],previous:[{spend:100,chats:10}],alert:{title:'Amaran iklan: 7 perkara perlu disemak',body:'x'}};

test('shows totals, cost per chat and alert count',async()=>{const s=await run(data);for(const v of ['RM200.00','10','RM20.00','● 7 amaran hari ini'])assert.ok(s.includes(v),v+' in '+s)});
test('small size renders too',async()=>assert.ok((await run(data,{family:'small'})).includes('RM20.00')));
test('missing figures show a dash, not zero',async()=>{const s=await run({end_date:'x',accounts:[{spend:null,chats:null}],previous:[]});assert.equal(s.filter(v=>v==='—').length,3)});
test('wrong key and no key explain what to do',async()=>{assert.ok((await run(null)).some(v=>/Kunci tidak sah/.test(v)));assert.ok((await run(data,{key:null})).some(v=>/masukkan kunci/.test(v)))});
test('offline falls back to the last figures',async()=>assert.ok((await run(Error('off'),{offlineCache:data})).some(v=>/Luar talian/.test(v))));
