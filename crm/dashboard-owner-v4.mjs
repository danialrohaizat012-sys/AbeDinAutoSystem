import {mountSyncBrowse} from './sync-browse-v4.mjs?v=41';
import {mountSyncCenter} from './sync-center-v4.mjs?v=41';
// CRM owner pilot: fixed read-only endpoint, existing dashboard session, no persistent CRM token.
const ENDPOINT='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-workspace-v3';
const APIKEY='sb_publishable_ofappLwL3Q_OZzlmlcbNqQ_y5y-fC3B';
const ISS='https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1';
const MESSAGES={
 SESSION_NOT_FRESH:'Sesi dashboard perlu diperbaharui. Tekan Perbaharui sesi; tidak perlu password CRM.',
 OWNER_NOT_LINKED:'Akaun owner belum dipautkan secara rasmi kepada CRM.',
 OWNER_REQUIRED:'Akses CRM untuk owner aktif sahaja.',
 AUTH_REQUIRED:'Log masuk semula pada dashboard utama.',
 INVALID_SESSION:'Sesi dashboard tidak sah. Log masuk semula pada dashboard utama.',
 IDENTITY_DENIED:'Identiti owner tidak diluluskan.',
 PROFILE_DENIED:'Profil owner tidak dapat disahkan.',
 NOT_CONFIGURED:'Jambatan CRM belum dikonfigurasi.',
 CRM_UNAVAILABLE:'Data CRM belum tersedia.',
 UPSTREAM_UNAVAILABLE:'Sambungan CRM tidak dapat disahkan.',RECORD_CONFLICT:'Nombor telefon telah wujud atau versi rekod berubah. Muat semula dahulu.',BAD_PAYLOAD:'Semak maklumat yang dimasukkan.',OWNER_OR_RECORD_DENIED:'Owner atau rekod tidak lagi dibenarkan.'
};
const failure=code=>Object.assign(Error(MESSAGES[code]||'Sambungan CRM gagal. Uji semula.'),{code});
// V3 draft: only mount after server approval and successful live tests.
function tokenDeadline(token,ownerId,now=Date.now()){
 let c;try{
 const b=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
 c=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')));
 }catch{throw failure('INVALID_SESSION')}
 if(c.iss!==ISS||c.sub!==ownerId||c.role!=='authenticated'||c.is_anonymous===true||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp*1000<=now||c.iat*1000>now+30000)throw failure('INVALID_SESSION');
 const until=Math.min(c.exp,c.iat+300)*1000;
 if(until<=now)throw failure('SESSION_NOT_FRESH');
 return until;
}
export async function readOwnerPilot({getSession,refreshSession,ownerId,renew=false,fetcher=fetch,signal,stillOwner=()=>true,operation=null}){
 if(signal?.aborted||!stillOwner())throw failure('AUTH_REQUIRED');
 const result=await (renew?refreshSession():getSession());
 const session=result?.data?.session, token=session?.access_token;
 if(signal?.aborted||!stillOwner()||result?.error||typeof token!=='string'||session?.user?.id!==ownerId)throw failure('AUTH_REQUIRED');
 const until=tokenDeadline(token,ownerId);
 const history=operation?.action==='history',write=operation&&!history;
 const url=history?ENDPOINT+'?action=history&lead_id='+encodeURIComponent(operation.lead_id):ENDPOINT;
 const headers={apikey:APIKEY,Authorization:'Bearer '+token};if(write)headers['Content-Type']='application/json';
 const response=await fetcher(url,{method:write?'POST':'GET',headers,body:write?JSON.stringify(operation):undefined,cache:'no-store',credentials:'omit',redirect:'error',signal});
 const body=await response.json().catch(()=>null);
 if(!response.ok)throw failure(body?.code);
 if(signal?.aborted||!stillOwner())throw failure('AUTH_REQUIRED');
 if(Date.now()>=until)throw failure('SESSION_NOT_FRESH');
 if(history){if(!Array.isArray(body?.history)||body.history.length>30)throw Error('Sejarah tidak sah.');return {history:body.history,until}}
 if(write){if(!body?.saved?.id)throw Error('Respons simpan tidak sah.');return {saved:body.saved,until}}
 const s=body?.snapshot;
 if(!s||typeof s.owner!=='string'||s.owner.length>200||!Number.isSafeInteger(s.total)||s.total<0||!Array.isArray(s.leads)||s.leads.length>100||!Array.isArray(s.members)||s.members.length>200||!Array.isArray(s.decisions)||s.decisions.length>50)throw Error('Respons CRM tidak sah.');
 return {snapshot:s,until};
}

// Original CRM V3/V4/V5/V6 decision engines, isolated from globals.
const intelligence=(()=>{const stagePoints={'Lead baharu':10,'Dihubungi':25,'Berminat':45,'Temujanji':60,'Permohonan loan':70,'Loan lulus / tunai':80,'Booking':85};
const actions={'Lead baharu':'Hubungi pelanggan dan sahkan keperluan.','Dihubungi':'Sahkan bajet dan model diminati.','Berminat':'Tawarkan pilihan kereta dan temujanji.','Temujanji':'Sahkan kehadiran atau test drive.','Permohonan loan':'Semak perkembangan permohonan bersama staf.','Loan lulus / tunai':'Sahkan ketersediaan kereta dan langkah booking.','Booking':'Sahkan dokumen dan jadual serahan.'};
const isClosed=l=>l.stage==='Jualan selesai'||l.stage==='Tidak berjaya';
const hasBudget=l=>Number.isFinite(Number(l.budget))&&Number(l.budget)>0;
function score(l){if(isClosed(l))return {value:null,label:'Ditutup',reasons:[]};const reasons=[['Peringkat: '+l.stage,stagePoints[l.stage]??0]];if(hasBudget(l))reasons.push(['Bajet direkod',10]);if(String(l.car||'').trim())reasons.push(['Model direkod',5]);const value=Math.min(100,reasons.reduce((a,r)=>a+r[1],0));return {value,label:value>=75?'HOT':value>=40?'WARM':'COLD',reasons};}
function urgency(l,today){if(isClosed(l))return {rank:0,label:'Ditutup'};if(l.due&&l.due<today)return {rank:4,label:'Follow-up lewat'};if(l.stage==='Lead baharu')return {rank:3,label:'Lead baharu'};if(l.due===today)return {rank:3,label:'Follow-up hari ini'};if(!l.due)return {rank:2,label:'Tiada tarikh follow-up'};return {rank:1,label:'Follow-up akan datang'};}
function recommendation(l,today){if(l.stage==='Jualan selesai')return 'Tiada follow-up jualan aktif.';if(l.stage==='Tidak berjaya')return 'Semak sebab gagal; pertimbang alternatif jika pelanggan bersetuju.';let p=urgency(l,today);return (p.rank===4?'Utamakan hari ini. ':p.rank===2?'Tetapkan tarikh follow-up. ':'')+(actions[l.stage]||'Semak rekod pelanggan.');}
function match(l,stock){if(!hasBudget(l)||isClosed(l))return [];const budget=Number(l.budget),model=String(l.car||'').trim().toLowerCase();return stock.filter(c=>c.available&&Number.isFinite(c.price)&&c.price>0&&c.price<=budget).map(c=>({...c,exact:!!model&&c.model.toLowerCase().includes(model),balance:budget-c.price})).sort((a,b)=>Number(b.exact)-Number(a.exact)||a.price-b.price||a.model.localeCompare(b.model)).slice(0,5);}
const reasonRules=[['Loan / pembiayaan',/loan|pinjaman|pembiayaan|bank|ccris|ctos/i],['Deposit / kemampuan',/deposit|down payment|bajet|kemampuan|mampu/i],['Harga',/harga|mahal/i],['Stok / model',/stok|model|terjual|sold/i],['Tidak dapat dihubungi',/tidak jawab|tak jawab|tidak dapat dihubungi|tiada respons|no response/i],['Tangguh / batal',/tangguh|batal|ubah fikiran/i]];
function lossReason(l){if(l.stage!=='Tidak berjaya')return null;const note=String(l.note||'').trim();if(!note)return 'Sebab belum direkod';const found=reasonRules.filter(([,rx])=>rx.test(note));return found.length===1?found[0][0]:found.length>1?'Pelbagai sebab / semak manual':'Lain-lain / semak manual';}
return {score,urgency,recommendation,match,lossReason,isClosed};})();
const messaging=(()=>{
const HOUR=3600000;
function gate(c,now=Date.now()){if(!c)return {ok:false,reason:'Pilih perbualan'};if(c.optOut)return {ok:false,reason:'Pelanggan meminta berhenti'};if(c.mode!=='staff')return {ok:false,reason:'Ambil alih sebagai staf dahulu'};if(!Number.isFinite(c.lastInbound)||c.lastInbound>now||now-c.lastInbound>=24*HOUR)return {ok:false,reason:'Di luar 24 jam — template diluluskan diperlukan (belum disokong)'};return {ok:true,reason:'Dalam tempoh 24 jam (simulasi)'}}
function suggest(c,lead){if(!c||c.optOut)return '';const last=[...c.messages].reverse().find(m=>m.direction==='in');const t=(last?.text||'').toLowerCase();if(/\b(stop|unsubscribe|berhenti|jangan mesej)\b/i.test(t))return '';if(/loan|deposit|ansuran/.test(t))return 'Terima kasih. Kami boleh semak pilihan pembiayaan mengikut bajet anda. Kelulusan tertakluk kepada pihak pembiaya.';if(/harga|stok|available|ada lagi/.test(t))return 'Terima kasih atas minat anda'+(lead?.car?' terhadap '+lead.car:'')+'. Saya akan semak harga dan ketersediaan stok terlebih dahulu.';if(/test drive|temujanji|datang/.test(t))return 'Boleh maklumkan hari dan masa yang sesuai? Kami akan semak jadual temujanji.';return 'Terima kasih menghubungi AbeDin Auto. Boleh kongsikan model dan bajet yang anda cari?'}
function incoming(c,m){if(!m||typeof m.id!=='string'||!m.id||typeof m.text!=='string'||!m.text.trim()||!Number.isFinite(m.at))return false;if(c.messages.some(x=>x.id===m.id))return false;c.messages.push({...m,direction:'in',status:'diterima'});c.lastInbound=Math.max(c.lastInbound||0,m.at);c.unread=true;if(/\b(stop|unsubscribe|berhenti|jangan mesej)\b/i.test(m.text))c.optOut=true;return true}
function sendDemo(c,text,now=Date.now()){if(!gate(c,now).ok||typeof text!=='string'||!text.trim()||text.trim().length>4096)return false;c.messages.push({id:'demo-out-'+now+'-'+c.messages.length,text:text.trim(),at:now,direction:'out',status:'simulasi sahaja'});return true}
return {gate,suggest,incoming,sendDemo};})();
const marketing=(()=>{
const sources=['Facebook','TikTok','Google','Lain-lain'];
function validate(r){if(!r||!sources.includes(r.source)||typeof r.campaign!=='string'||!r.campaign.trim()||r.campaign.trim().length>100)throw Error('Sumber atau nama kempen tidak sah.');for(const k of ['spend','leads','qualified','sales','revenue','gross'])if(typeof r[k]!=='number'||!Number.isFinite(r[k])||Math.abs(r[k])>1e10||(k!=='gross'&&r[k]<0))throw Error('Nilai '+k+' tidak sah.');for(const k of ['leads','qualified','sales'])if(!Number.isInteger(r[k]))throw Error('Bilangan mesti nombor bulat.');if(r.sales>r.qualified||r.qualified>r.leads)throw Error('Jualan ≤ lead berkualiti ≤ jumlah lead.');if(!r.sales&&(r.revenue!==0||r.gross!==0))throw Error('Tanpa jualan, hasil dan untung kasar mestilah 0.');if(r.gross>r.revenue)throw Error('Untung kasar tidak boleh melebihi hasil.');return {...r,campaign:r.campaign.trim()};}
const div=(a,b)=>b>0?a/b:null;
function computed(x){return {...x,cpl:div(x.spend,x.leads),cpql:div(x.spend,x.qualified),cpa:div(x.spend,x.sales),quality:div(x.qualified,x.leads),conversion:div(x.sales,x.leads),roas:div(x.revenue,x.spend),roi:div(x.gross-x.spend,x.spend),contribution:x.gross-x.spend};}
function metrics(r){return computed(validate(r))}
function totals(rows){const t={source:'Lain-lain',campaign:'Jumlah',spend:0,leads:0,qualified:0,sales:0,revenue:0,gross:0};for(const r of rows){const x=validate(r);for(const k of ['spend','leads','qualified','sales','revenue','gross'])t[k]+=x[k];}return computed(t)}
function advise(r,closed){const m=metrics(r);if(!closed)return 'Kohort belum matang: tunggu hasil dan semak follow-up.';if(m.spend===0)return 'Kos iklan sifar: ROI tidak dapat dinilai.';if(m.leads<30)return 'Sampel kecil: kumpul data sebelum ubah bajet.';if(m.sales===0)return 'Semak targeting, kualiti lead dan follow-up; pertimbang kurangkan bajet selepas semakan owner.';if(m.contribution<0)return 'Sumbangan negatif: semak kos, margin dan atribusi sebelum kurangkan bajet.';if(m.sales<5)return 'Jualan masih sedikit: kekalkan ujian dan pantau.';if(m.roi>=0.5)return 'Calon kenaikan bajet secara berperingkat selepas semak kapasiti dan atribusi.';return 'Pantau dan optimakan margin sebelum ubah bajet.';}
function upsert(rows,r,editing=-1){const x=validate(r);if(rows.some((y,i)=>i!==editing&&y.source===x.source&&y.campaign.toLowerCase()===x.campaign.toLowerCase()))throw Error('Kempen ini sudah ada. Edit rekod asal.');if(editing>=0){if(editing>=rows.length)throw Error('Rekod tidak wujud.');return rows.map((y,i)=>i===editing?x:y)}if(rows.length>=200)throw Error('Had 200 kempen.');return [...rows,x]}
return {sources,validate,metrics,totals,advise,upsert};})();
const ownerEngine=(()=>{
function analyze(leads,campaigns,threads,today, mature, intel, marketing){
 const active=leads.filter(l=>!intel.isClosed(l)), actions=[], staff=new Map();
 const add=(id,rank,title,detail,kind,target,evidence)=>actions.push({id,rank,title,detail,kind,target,version:JSON.stringify([rank,detail,evidence])});
 for(const l of leads){const name=l.assigned||'Belum ditugaskan',s=staff.get(name)||{name,total:0,active:0,overdue:0,new:0,won:0};s.total++;if(!intel.isClosed(l)){s.active++;const u=intel.urgency(l,today);if(u.rank===4)s.overdue++;if(l.stage==='Lead baharu')s.new++;if(u.rank>=2){const thread=threads.find(t=>t.id===l.id);const detail=intel.recommendation(l,today)+(thread?.optOut?' Pelanggan opt-out: jangan hantar mesej pemasaran.':'');add('lead:'+l.id,u.rank,l.name+' · '+u.label,detail,'lead',l.id,[today,l.stage,l.due,l.assigned,thread?.optOut]);}}if(l.stage==='Jualan selesai')s.won++;staff.set(name,s);}
 for(const t of threads){if(t.unread&&!t.optOut&&leads.some(l=>l.id===t.id))add('inbox:'+t.id,3,'Mesej belum dibaca','Semak peti masuk demo; tiada mesej akan dihantar.','inbox',t.id,[t.lastInbound]);}
 for(const c of campaigns){const m=marketing.metrics(c);if(mature&&m.spend>0&&m.leads>=30&&m.contribution<0)add('campaign:'+JSON.stringify([c.source,c.campaign.toLowerCase()]),3,c.source+' · '+c.campaign,marketing.advise(c,true),'campaign',null,[c.spend,c.leads,c.qualified,c.sales,c.gross,c.revenue]);}
 return {active:active.length,new:active.filter(l=>l.stage==='Lead baharu').length,overdue:active.filter(l=>intel.urgency(l,today).rank===4).length,won:leads.filter(l=>l.stage==='Jualan selesai').length,hot:active.filter(l=>intel.score(l).label==='HOT').length,staff:[...staff.values()].sort((a,b)=>b.overdue-a.overdue||b.new-a.new||a.name.localeCompare(b.name)),marketing:marketing.totals(campaigns),actions:actions.sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id))};
}
function decide(action,status,records,now){if(!action||!['approved','rejected'].includes(status))throw Error('Keputusan tidak sah.');if(!Number.isFinite(now))throw Error('Masa tidak sah.');return [...records,{id:action.id,version:action.version,title:action.title,status,at:now}];}
function decision(action,records){return [...records].reverse().find(r=>r.id===action.id&&r.version===action.version)?.status||'pending';}
return {analyze,decide,decision};})();

const CSS=":host{display:block;min-width:0;font:inherit;color:#e9edf2;--card:#171e26;--soft:#222b35;--line:#374351;--mute:#a5afbd;--gold:#f5cf49;--fg:#e9edf2;--good:#8cdeb5;--bad:#ff9c90}*{box-sizing:border-box}[hidden]{display:none!important}h2{font-size:19px;margin:0 0 8px;color:var(--gold)}h3{font-size:15px;margin:0 0 8px}p{margin:7px 0;line-height:1.45}.muted,small{color:var(--mute);font-size:12px}.panel,.stat,.lane{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:13px;min-width:0}.panel{margin:10px 0}.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}button,input,select,textarea{font:inherit;font-size:13px;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);color:var(--fg);max-width:100%;min-width:0}button{cursor:pointer;font-weight:650;min-height:40px}button:disabled{opacity:.55;cursor:default}.primary,nav button[aria-pressed=true]{background:var(--gold);color:#17191b;border-color:var(--gold)}.stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin:12px 0}.stat strong{display:block;font-size:23px;margin-top:4px}.notice{border:1px solid var(--line);border-left:3px solid var(--gold);border-radius:8px;padding:11px;font-size:12px;color:var(--mute);margin:10px 0}nav{display:flex;gap:7px;flex-wrap:wrap;padding:4px 0 10px}nav button{white-space:normal;flex:0 0 auto}.board{display:grid;grid-template-columns:repeat(9,minmax(170px,1fr));overflow-x:auto;gap:9px;padding:5px 0 12px;min-width:0}.lane{padding:10px;min-height:125px}.lane h3{font-size:12px;color:var(--gold)}.lead{display:block;width:100%;text-align:left;padding:9px;margin-top:7px;font-weight:400;overflow-wrap:anywhere}.lead b,.lead span{display:block}.lead span{font-size:12px;margin-top:4px}.task{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.task>div{min-width:0}.tablewrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}td,th{text-align:left;padding:9px;border-bottom:1px solid var(--line);white-space:nowrap}.late{color:var(--bad)}.good{color:var(--good)}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}label{display:grid;gap:5px;font-size:12px;color:var(--mute)}label input,label select,label textarea{width:100%}dialog{background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:14px;width:min(530px,94vw);max-height:85dvh;overflow:auto;padding:18px}dialog::backdrop{background:#0009}dl{display:grid;grid-template-columns:minmax(90px,1fr) minmax(0,1.5fr);gap:8px;font-size:13px}dt{color:var(--mute)}dd{margin:0;overflow-wrap:anywhere}.inline{display:flex;align-items:center;gap:8px}.inline input{width:auto}@media(max-width:650px){nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}nav button{font-size:12px;padding:8px}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.panel{padding:11px}.board{grid-template-columns:repeat(9,170px)}.fields{grid-template-columns:1fr}.toolbar input{flex:1 1 145px}.stat strong{font-size:21px}}";

const STAGES=['Lead baharu','Dihubungi','Berminat','Temujanji','Permohonan loan','Loan lulus / tunai','Booking','Jualan selesai','Tidak berjaya'];
const SOURCES=['TikTok','Facebook','Katalog','Agen','Walk-in','Lain-lain'];
const TABS=[['pipeline','Pipeline'],['followup','Follow-up'],['report','Prestasi'],['intelligence','Peluang jualan'],['whatsapp','WhatsApp CRM'],['marketing','Marketing ROI'],['owner','Owner Assistant'],['sync','Penyelarasan Data'],['all','Semua Lead']];
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(label,fn,cls)=>{const b=make('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
const panel=title=>{const n=make('section',undefined,'panel');if(title)n.append(make('h3',title));return n};
const notice=t=>make('p',t,'notice'),empty=t=>make('p',t,'muted');
const stats=items=>{const n=make('div',undefined,'stats');for(const [k,v] of items){const d=make('div',undefined,'stat');d.append(make('small',k),make('strong',v));n.append(d)}return n};
const select=(label,opts)=>{const n=make('select');n.setAttribute('aria-label',label);for(const [v,t] of opts){const o=make('option',t);o.value=v;n.append(o)}return n};
const input=(label,type='text')=>{const n=make('input');n.type=type;n.setAttribute('aria-label',label);n.placeholder=label;return n};
const field=(name,n)=>{const l=make('label');l.append(make('span',name),n);return l};
const money=n=>Number.isFinite(n)?'RM '+n.toLocaleString('ms-MY',{maximumFractionDigits:2}):'—';
const pct=n=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'—';
const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=k=>p.find(x=>x.type===k).value;return get('year')+'-'+get('month')+'-'+get('day')};
const closed=intelligence.isClosed;
const scoreText=l=>{const x=intelligence.score(l);return x.value===null?'Ditutup':x.label+' '+x.value+'/100'};
function table(headers,rows){const wrap=make('div',undefined,'tablewrap'),t=make('table'),h=make('tr');for(const x of headers)h.append(make('th',x));t.append(h);for(const row of rows){const r=make('tr');for(const x of row)r.append(make('td',x));t.append(r)}wrap.append(t);return wrap}
export function mountOwnerPilot(host,{client,stillOwner,ownerId}){
 const root=host.attachShadow({mode:'open'}),style=make('style',CSS),header=panel(),content=make('div');
 header.append(make('h2','ABEDIN SMART CRM'),empty('SSO owner · Workspace V4 · Data CRM sebenar'));
 let disposed=false,seq=0,controller=null,expiry=null,timeout=null,data=null,leads=[],stock=[],campaigns=[],view='pipeline',activeDialog=null,syncDispose=null;
 const active=()=>!disposed&&host.isConnected&&stillOwner();
 const message=empty('Memuatkan CRM…');message.setAttribute('role','status');
 const reload=button('Muat semula',()=>load(false),'primary'),renew=button('Perbaharui sesi',()=>load(true));renew.hidden=true;
 const toolbar=make('div',undefined,'toolbar');toolbar.append(reload,renew);header.append(toolbar,message);root.append(style,header,content);
 function closeDialog(){if(activeDialog){activeDialog.close();activeDialog.remove();activeDialog=null}}
 function clear(text){syncDispose?.();syncDispose=null;seq++;controller?.abort();controller=null;clearTimeout(expiry);clearTimeout(timeout);closeDialog();data=null;leads=[];stock=[];campaigns=[];content.replaceChildren();message.textContent=text;message.className='muted';reload.disabled=renew.disabled=false;renew.hidden=true}
 const call=operation=>readOwnerPilot({getSession:()=>client.auth.getSession(),refreshSession:()=>client.auth.refreshSession(),ownerId,stillOwner:active,operation});
 async function openProfile(l){
  if(!active()||!data)return;closeDialog();const d=make('dialog');activeDialog=d;
  d.append(make('h2',l?'Customer 360 · Profil pelanggan':'Lead baharu'));
  const form=make('form'),fields=make('div',undefined,'fields'),controls={};
  const specs=[['name','Nama pelanggan','text'],['phone','Telefon (+60…)','tel'],['car','Model diminati','text'],['budget','Bajet RM','number'],['due','Tarikh follow-up','date']];
  for(const [key,label,type] of specs){const n=input(label,type);n.value=l?.[key]??'';if(key==='name'||key==='phone')n.required=true;if(key==='name'||key==='car')n.maxLength=100;if(key==='budget'){n.min=0;n.max=10000000;n.step='.01'}controls[key]=n;fields.append(field(label,n))}
  for(const [key,label,opts] of [['source','Sumber',SOURCES],['stage','Status',STAGES],['priority','Keutamaan',['Normal','Tinggi','Rendah']]]){const n=select(label,opts.map(x=>[x,x]));n.value=l?.[key]||opts[0];controls[key]=n;fields.append(field(label,n))}
  const assignees=data.members.filter(m=>m.active||m.user_id===l?.assigned_to);const assigned=select('Sales advisor',[['','Belum ditugaskan'],...assignees.map(m=>[m.user_id,m.display_name+(m.active?'':' (Tidak aktif)')])]);assigned.value=l?.assigned_to||'';controls.assigned_to=assigned;fields.append(field('Sales advisor',assigned));
  const note=make('textarea');note.maxLength=500;note.rows=3;note.value=l?.note||'';controls.note=note;
  const error=make('p',undefined,'late');error.setAttribute('role','alert');const save=make('button','Simpan lead','primary');save.type='submit';
  form.append(fields,field('Nota / sebab jualan gagal',note),error,save,button('Tutup',closeDialog));
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(!active()||activeDialog!==d||save.disabled)return;
   const payload=Object.fromEntries(Object.entries(controls).map(([k,n])=>[k,n.value.trim()]));payload.budget=payload.budget===''?null:Number(payload.budget);payload.due=payload.due||null;payload.assigned_to=payload.assigned_to||null;payload.phone=payload.phone.replace(/[\s()-]/g,'');
   save.disabled=true;error.textContent='';
   try{await call({action:'save_lead',lead_id:l?.id||null,expected_version:l?.version||null,payload});if(active()&&activeDialog===d){closeDialog();await load(false)}}
   catch(e){if(active()&&activeDialog===d)error.textContent=e.message+' Jika sambungan terputus, muat semula untuk semak sama ada simpan berjaya sebelum cuba lagi.'}
   finally{save.disabled=false}
  });
  d.append(form);
  if(l){
   d.append(make('h3','Cadangan pintar'),make('p',scoreText(l)),make('p',intelligence.recommendation(l,today())));
   const matched=intelligence.match(l,stock);d.append(make('h3','Padanan stok sementara'));if(!matched.length)d.append(empty('Tiada stok sementara dalam bajet.'));for(const c of matched)d.append(make('p',c.model+' · '+money(c.price)));
   const history=panel('Sejarah perubahan (30 terkini)'),historyText=empty('Memuatkan sejarah…');history.append(historyText);d.append(history);
   call({action:'history',lead_id:l.id}).then(x=>{if(!active()||activeDialog!==d)return;historyText.remove();if(!x.history.length)history.append(empty('Tiada sejarah.'));for(const h of x.history)history.append(make('p',[h.happened_at,h.actor_name,h.action,h.old_stage&&h.old_stage!==h.new_stage?h.old_stage+' → '+h.new_stage:h.new_stage].filter(Boolean).join(' · ')))}).catch(e=>{if(active()&&activeDialog===d)historyText.textContent=e.message});
  }
  d.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});root.append(d);d.showModal();
 }

 function render(){
  if(!active()||!data)return;syncDispose?.();syncDispose=null;closeDialog();content.replaceChildren();
  const agg=data.stages||{},count=s=>Number.isSafeInteger(agg[s])&&agg[s]>=0?agg[s]:0,partial=data.total>leads.length;
  const late=leads.filter(l=>!closed(l)&&l.due&&l.due<today());
  content.append(stats([['Lead aktif',Math.max(0,data.total-count('Jualan selesai')-count('Tidak berjaya'))],['Belum dihubungi',count('Lead baharu')],['Follow-up lewat (paparan)',late.length],['Jualan selesai',count('Jualan selesai')]]));
  content.append(notice((partial?'Menunjukkan '+leads.length+' daripada '+data.total+' lead terkini; analisis terperinci berdasarkan paparan.':'Jumlah '+data.total+' lead sebenar dalam CRM.')+' Akses owner disahkan; perubahan direkodkan dalam audit CRM.'));
  const nav=make('nav');nav.setAttribute('aria-label','Modul CRM');for(const [k,t] of TABS){const b=button(t,()=>{view=k;render()});b.dataset.view=k;b.setAttribute('aria-pressed',String(view===k));nav.append(b)}content.append(nav);
  const body=make('section');content.append(body);
  const detail=(l,extra)=>{const a=make('div');a.append(make('b',l.name||'Tanpa nama'),empty(extra));const r=make('div',undefined,'task');r.append(a,button('Profil',()=>openProfile(l)));return r};
  if(view==='pipeline'){
   const filters=make('div',undefined,'toolbar'),search=input('Cari nama atau model'),source=select('Tapis sumber',[['','Semua sumber'],...SOURCES.map(x=>[x,x])]);const staff=select('Tapis staf',[['','Semua staf'],...data.members.map(m=>[m.user_id,m.display_name]),['unassigned','Belum ditugaskan']]);filters.append(search,source,staff,button('+ Lead baharu',()=>openProfile(null),'primary'));body.append(filters);
   const board=make('div',undefined,'board');board.setAttribute('aria-label','Sales Pipeline');body.append(board);
   const fill=()=>{board.replaceChildren();const q=search.value.toLowerCase().trim();for(const s of STAGES){const lane=make('div',undefined,'lane'),items=leads.filter(l=>l.stage===s&&(!source.value||l.src===source.value)&&(!staff.value||(staff.value==='unassigned'?!l.assigned_to:l.assigned_to===staff.value))&&(!q||[l.name,l.car,l.src,l.phone].some(x=>String(x||'').toLowerCase().includes(q))));lane.append(make('h3',s+' · '+items.length+(partial?' / '+count(s):'')));if(!items.length)lane.append(empty('Tiada lead'));for(const l of items){const b=button('',()=>openProfile(l),'lead');b.append(make('b',l.name||'Tanpa nama'),make('span',l.car||'Model belum dipilih'),make('span',l.src+' · '+l.assigned+' · '+(l.priority||'—'),'muted'),make('span',scoreText(l),'muted'));if(l.due&&!closed(l))b.append(make('span','Follow-up: '+l.due,l.due<today()?'late':'muted'));lane.append(b)}board.append(lane)}};
   search.addEventListener('input',fill);source.addEventListener('change',fill);staff.addEventListener('change',fill);fill();body.append(empty('Tekan kad lead untuk Customer 360. Leret mendatar untuk sembilan peringkat.'));
  }else if(view==='followup'){
   const p=panel('Tugasan follow-up'),due=leads.filter(l=>!closed(l)&&l.due).sort((a,b)=>a.due.localeCompare(b.due));p.append(stats([['Lewat',late.length],['Hari ini',due.filter(l=>l.due===today()).length],['Akan datang',due.filter(l=>l.due>today()).length],['Tiada tarikh',leads.filter(l=>!closed(l)&&!l.due).length]]));if(!due.length)p.append(empty('Tiada follow-up ditetapkan.'));for(const l of due)p.append(detail(l,l.due+(l.due<today()?' · Lewat':l.due===today()?' · Hari ini':' · Akan datang')));body.append(p);
  }else if(view==='report'){
   const p=panel('Prestasi CRM'),groups=[['Semua dalam paparan',leads],...data.members.map(m=>[m.display_name,leads.filter(l=>l.assigned_to===m.user_id)]),['Belum ditugaskan',leads.filter(l=>!l.assigned_to)],...SOURCES.map(s=>[s,leads.filter(l=>l.src===s)])];p.append(table(['Kumpulan','Lead','Aktif','Menang','Tidak berjaya','Kadar menang'],groups.map(([n,ls])=>{const w=ls.filter(l=>l.stage==='Jualan selesai').length;return [n,ls.length,ls.filter(l=>!closed(l)).length,w,ls.filter(l=>l.stage==='Tidak berjaya').length,ls.length?pct(w/ls.length):'—']})),empty('Kadar menang = jualan selesai / semua lead dalam paparan. Prestasi staf berdasarkan lead dimuatkan; bukan keuntungan sebenar.'));body.append(p);
  }else if(view==='intelligence'){
   const p=panel('Pusat peluang jualan'),ls=leads.filter(l=>!closed(l)),filter=select('Tapis peluang',[['','Semua peluang'],['HOT','HOT'],['WARM','WARM'],['COLD','COLD'],['risk','Perlu tindakan']]),queue=make('div');
   p.append(notice('Skor berasaskan peraturan asal, bukan kebarangkalian jualan atau ramalan AI.'),stats([...['HOT','WARM','COLD'].map(k=>[k,ls.filter(l=>intelligence.score(l).label===k).length]),['Perlu tindakan',ls.filter(l=>intelligence.urgency(l,today()).rank>=2).length]]),filter,queue);
   const fill=()=>{queue.replaceChildren();const items=ls.filter(l=>!filter.value||(filter.value==='risk'?intelligence.urgency(l,today()).rank>=2:intelligence.score(l).label===filter.value)).sort((a,b)=>intelligence.urgency(b,today()).rank-intelligence.urgency(a,today()).rank||intelligence.score(b).value-intelligence.score(a).value);if(!items.length)queue.append(empty('Tiada peluang dalam tapisan ini.'));for(const l of items)queue.append(detail(l,scoreText(l)+' · '+intelligence.urgency(l,today()).label+' · '+intelligence.recommendation(l,today())))};
   filter.addEventListener('change',fill);fill();body.append(p);
   const sp=panel('Stok padanan CRM'),model=input('Model / tahun'),price=input('Harga RM','number'),budget=input('Bajet ujian RM','number'),wanted=input('Model diminati'),list=make('div'),result=make('div');model.maxLength=wanted.maxLength=100;
   const fields=make('div',undefined,'fields');fields.append(field('Model / tahun',model),field('Harga (RM)',price),field('Bajet untuk simulasi padanan',budget),field('Model diminati',wanted));
   const valid=n=>Number.isFinite(n)&&n>0&&n<=10000000;
   const stockFill=()=>{list.replaceChildren();if(!stock.length)list.append(empty('Tiada stok sementara.'));stock.forEach((c,i)=>{const row=make('div',undefined,'task');row.append(make('span',c.model+' · '+money(c.price)),button('Buang',()=>{stock.splice(i,1);stockFill();result.replaceChildren()}));list.append(row)})};
   sp.append(notice('Kalkulator stok manual. Tiada sambungan inventori sebenar. Input hilang selepas sesi ditutup.'),fields,button('Tambah stok sementara',()=>{if(!model.value.trim()||!valid(+price.value)||stock.length>=200){result.textContent='Masukkan model dan harga yang sah.';return}stock.push({model:model.value.trim(),price:+price.value,available:true});model.value=price.value='';stockFill();result.replaceChildren()}),list,button('Kira padanan dalam bajet',()=>{result.replaceChildren();if(!valid(+budget.value)){result.append(empty('Masukkan bajet yang sah.'));return}const matched=intelligence.match({stage:'Berminat',budget:+budget.value,car:wanted.value},stock);if(!matched.length)result.append(empty('Tiada stok sementara dalam bajet.'));for(const c of matched)result.append(make('p',c.model+' · '+money(c.price)+' · Baki '+money(c.balance)))}),result);stockFill();body.append(sp);
   const loss=panel('Sebab jualan tidak berjaya');loss.append(make('p',count('Tidak berjaya')+' lead tidak berjaya'),notice('Kategori cadangan berdasarkan kata kunci nota. Semak dengan staf sebelum menghubungi pelanggan.'));for(const l of leads.filter(x=>x.stage==='Tidak berjaya'))loss.append(detail(l,intelligence.lossReason(l)+' · '+intelligence.recommendation(l,today())));body.append(loss);
  }else if(view==='whatsapp'){
   const p=panel('WhatsApp CRM'),msg=make('textarea');msg.rows=3;msg.maxLength=4096;msg.setAttribute('aria-label','Teks mesej untuk draf');const draft=make('p');draft.setAttribute('role','status');
   p.append(notice('Peti masuk WhatsApp rasmi belum disambungkan. Tiada penghantaran, rekod opt-out atau auto-reply dijalankan.'),field('Teks contoh untuk draf manual (jangan masukkan maklumat sensitif)',msg),button('Cadang jawapan',()=>{const txt=msg.value.trim();draft.textContent=txt?(messaging.suggest({optOut:false,messages:[{direction:'in',text:txt}]},null)||'Tiada draf: permintaan berhenti perlu dihormati.'):'Masukkan teks dahulu.'}),draft,empty('Draf berdasarkan peraturan asal; tidak disimpan atau dihantar.'));body.append(p);
  }else if(view==='marketing'){
   const p=panel('Marketing ROI'),src=select('Sumber kempen',marketing.sources.map(s=>[s,s])),name=input('Nama kempen'),mature=make('input');mature.type='checkbox';name.maxLength=100;let edit=-1;
   const fields=make('div',undefined,'fields'),inputs={};fields.append(field('Sumber',src),field('Nama kempen',name));for(const [k,label] of [['spend','Kos iklan RM'],['leads','Lead unik'],['qualified','Lead berkualiti'],['sales','Jualan selesai'],['revenue','Hasil jualan RM'],['gross','Untung kasar RM']]){const i=input(label,'number');i.step=['leads','qualified','sales'].includes(k)?'1':'0.01';inputs[k]=i;fields.append(field(label,i))}
   const error=make('p',undefined,'late'),list=make('div'),label=make('label',undefined,'inline');label.append(mature,make('span','Kohort matang / hasil telah disemak'));
   const reset=()=>{edit=-1;name.value='';for(const i of Object.values(inputs))i.value='';error.textContent='';save.textContent='Tambah kempen'};
   const fill=()=>{list.replaceChildren();if(!campaigns.length){list.append(empty('Tiada kempen dimasukkan.'));return}const t=marketing.totals(campaigns);list.append(stats([['Kos iklan',money(t.spend)],['CPL',money(t.cpl)],['ROAS',t.roas===null?'—':t.roas.toFixed(2)+'x'],['ROI',pct(t.roi)]]));campaigns.forEach((c,i)=>{const m=marketing.metrics(c),r=panel(c.source+' · '+c.campaign);r.append(make('p','CPL '+money(m.cpl)+' · Kos lead berkualiti '+money(m.cpql)+' · ROI '+pct(m.roi)),make('p','Untung selepas iklan '+money(m.contribution)),empty(marketing.advise(c,mature.checked)),button('Edit',()=>{edit=i;src.value=c.source;name.value=c.campaign;for(const k of Object.keys(inputs))inputs[k].value=c[k];save.textContent='Simpan input sesi'}),button('Buang',()=>{campaigns.splice(i,1);reset();fill()}));list.append(r)})};
   const save=button('Tambah kempen',()=>{try{if(Object.values(inputs).some(x=>x.value.trim()===''))throw Error('Isi semua nilai kempen.');const row={source:src.value,campaign:name.value};for(const k of Object.keys(inputs))row[k]=Number(inputs[k].value);campaigns=marketing.upsert(campaigns,row,edit);reset();fill()}catch(e){error.textContent=e.message}},'primary');
   mature.addEventListener('change',fill);p.append(notice('Kalkulator manual asal. Gunakan kohort yang sama; input tidak disimpan dan tidak menyambung akaun iklan sebenar.'),fields,label,save,button('Batal edit',reset),error,list);fill();body.append(p);
  }else if(view==='all'){
   syncDispose=mountSyncBrowse(body,{client,ownerId,stillOwner:active,onProfile:openProfile});
  }else if(view==='sync'){
   syncDispose=mountSyncCenter(body,{client,ownerId,stillOwner:active,onImported:()=>load(false)});
  }else if(view==='owner'){
   const p=panel('Owner Assistant'),a=ownerEngine.analyze(leads,[],[],today(),false,intelligence,marketing);
   p.append(notice('Cadangan berdasarkan peraturan dan lead dimuatkan, bukan AI generatif. Kelulusan hanya merekodkan keputusan CRM, bukan menghantar mesej atau mengubah iklan.'),stats([['Lead aktif',a.active],['Belum dihubungi',a.new],['Follow-up lewat',a.overdue],['HOT',a.hot]]),make('h3','Pemantauan staf'));
   p.append(table(['Staf','Lead','Aktif','Lewat','Menang'],a.staff.map(x=>[x.name,x.total,x.active,x.overdue,x.won])),make('h3','Cadangan tindakan pelanggan'));
   if(!a.actions.length)p.append(empty('Tiada tindakan dalam rekod dimuatkan.'));
   for(const action of a.actions){
    const l=leads.find(x=>x.id===action.target);if(!l)continue;
    const row=panel(action.title),record=data.decisions.find(x=>x.lead_id===l.id&&x.lead_version===l.version&&x.decision_day===today()),status=empty(record?'Keputusan: '+record.status:action.detail);row.append(status,button('Profil',()=>openProfile(l)));
    if(!record){const buttons=[];for(const [value,label] of [['approved','Lulus cadangan'],['rejected','Tolak cadangan']]){const b=button(label,async()=>{if(!active()||b.disabled)return;buttons.forEach(x=>x.disabled=true);try{await call({action:'decide',lead_id:l.id,expected_version:l.version,status:value});if(active())await load(false)}catch(e){if(active())status.textContent=e.message}finally{buttons.forEach(x=>x.disabled=false)}});buttons.push(b);row.append(b)}}
    p.append(row);
   }
   const history=panel('Sejarah keputusan (50 terkini)');if(!data.decisions.length)history.append(empty('Tiada keputusan lagi.'));for(const r of data.decisions)history.append(make('p',[(leads.find(x=>x.id===r.lead_id)?.name||'Lead di luar paparan'),r.status,r.decision_day,'versi '+r.lead_version].join(' · ')));body.append(p,history);

  }
 }
 async function load(refresh=false){
  if(!active())return;clear('Memuatkan CRM…');const id=seq;controller=new AbortController();const signal=controller.signal;reload.disabled=renew.disabled=true;timeout=setTimeout(()=>controller?.abort(),20000);
  try{
   const {snapshot:s,until}=await readOwnerPilot({getSession:()=>client.auth.getSession(),refreshSession:()=>client.auth.refreshSession(),ownerId,renew:refresh,signal,stillOwner:active});
   if(!active()||id!==seq)return;data=s;leads=s.leads.map(l=>({...l,src:l.source||'Lain-lain',assigned:l.assigned||'Belum ditugaskan'}));message.textContent='SSO berjaya · '+s.owner+' · '+s.total+' lead';message.className='good';render();
   expiry=setTimeout(()=>{if(active()){clear('Tempoh pengesahan tamat. Perbaharui sesi untuk membaca CRM.');renew.hidden=false}},Math.max(0,until-Date.now()));
  }catch(e){if(!active()||id!==seq)return;clear(e.name==='AbortError'?'Sambungan tamat masa. Muat semula.':e.code?MESSAGES[e.code]||'Akses CRM ditolak.':'CRM tidak tersedia. Muat semula.');renew.hidden=e.code!=='SESSION_NOT_FRESH'}
  finally{if(active()&&id===seq){clearTimeout(timeout);controller=null;reload.disabled=renew.disabled=false}}
 }
 const hide=()=>{if(document.hidden&&active())clear('CRM dijeda. Tekan Muat semula.')},leave=()=>{if(active())clear('Sesi CRM dijeda. Tekan Muat semula.')};
 const storage=e=>{if((e.key===null||e.key==='sb-buzpdyvvoiqgbeventwm-auth-token')&&active())clear('Sesi dashboard berubah. Tekan Muat semula.')};
 document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);window.addEventListener('storage',storage);
 const sub=client.auth.onAuthStateChange?.((event,session)=>{if(active()&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==ownerId)))clear('Sesi dashboard berubah. Log masuk semula jika perlu.')})?.data?.subscription;
 load();
 return ()=>{if(disposed)return;disposed=true;clear('CRM ditutup.');sub?.unsubscribe();document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);window.removeEventListener('storage',storage);root.replaceChildren()};
}
