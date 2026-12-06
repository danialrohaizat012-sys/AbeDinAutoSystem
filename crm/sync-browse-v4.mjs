import {requestSync} from './sync-center-v4.mjs?v=41';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function mountSyncBrowse(host,{client,ownerId,stillOwner,onProfile}){
 let disposed=false,controller=null,seq=0,cursor=null,query='',busy=false;
 const active=()=>!disposed&&host.isConnected&&stillOwner();
 const section=el('section',undefined,'panel'),status=el('p','Tekan Cari untuk membaca semua rekod CRM.','muted'),rows=el('div'),stock=el('div');
 status.setAttribute('role','status');const search=el('input');search.type='search';search.maxLength=100;search.placeholder='Nama, telefon atau model';search.setAttribute('aria-label','Cari semua lead CRM');
 const find=btn('Cari',()=>load(true),'primary'),next=btn('Halaman seterusnya',()=>load(false)),stockBtn=btn('Lihat stok terselaras',()=>loadStock());next.hidden=true;
 const tools=el('div',undefined,'toolbar');tools.append(search,find,next,stockBtn);
 section.append(el('h3','Semua lead CRM'),el('p','Carian database penuh; 50 rekod setiap halaman. Statistik tab asal masih berdasarkan rekod dalam paparan.','notice'),tools,status,rows,stock);host.replaceChildren(section);
 async function request(operation){
  controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),30000);
  try{return await requestSync({getSession:()=>client.auth.getSession(),ownerId,operation,signal:controller.signal,stillOwner:active})}finally{clearTimeout(timeout)}
 }
 function controls(){find.disabled=next.disabled=stockBtn.disabled=busy;next.hidden=!cursor}
 async function load(reset){
  if(!active()||busy)return;if(reset){query=search.value.trim();cursor=null;rows.replaceChildren()}else if(!cursor)return;
  busy=true;controls();const id=++seq;status.textContent='Membaca rekod CRM...';
  try{
   const {result:r}=await request({action:'browse',query,after:cursor});
   if(!active()||id!==seq)return;
   if(!r||!Number.isSafeInteger(r.total)||r.total<0||!Array.isArray(r.leads)||r.leads.length>50||r.next_cursor!==null&&!uuid(r.next_cursor))throw Error('Respons tidak sah.');
   rows.replaceChildren();
   for(const l of r.leads){if(!uuid(l.id))continue;const line=el('div',undefined,'task'),label=el('div');label.append(el('b',l.name||'Tanpa nama'),el('p',[l.phone,l.car,l.stage,l.assigned,l.source_staff?'Staf asal: '+l.source_staff:null].filter(Boolean).join(' · '),'muted'));line.append(label,btn('Profil',()=>{if(active())onProfile({...l,src:l.source})}));rows.append(line)}
   if(!r.leads.length)rows.append(el('p','Tiada lead dalam halaman ini.','muted'));cursor=r.next_cursor;status.textContent=r.total+' lead sepadan · '+r.leads.length+' dalam halaman ini';
  }catch(e){if(active()&&id===seq)status.textContent=e.message||'Carian gagal.'}
  finally{if(active()&&id===seq){busy=false;controls()}}
 }
 async function loadStock(){
  if(!active()||busy)return;busy=true;controls();const id=++seq;stock.replaceChildren(el('p','Membaca salinan stok CRM...','muted'));
  try{
   const {result:r}=await request({action:'stock'});if(!active()||id!==seq)return;
   if(!r||!Array.isArray(r.stock)||r.stock.length>1000)throw Error('Respons stok tidak sah.');
   stock.replaceChildren(el('h3','Stok terselaras ('+r.stock.length+')'),el('p',r.synced_at?'Snapshot: '+r.synced_at:'Belum pernah sync.','muted'));
   for(const v of r.stock){if(typeof v.model!=='string'||!Number.isFinite(Number(v.price)))continue;stock.append(el('p',v.model+' · RM '+Number(v.price).toLocaleString('ms-MY')+(v.published?' · Katalog':' · Dalaman')))}
   stock.append(el('p','Salinan bacaan pada masa sync, bukan status stok live. Sahkan inventori asal sebelum menawarkan kereta.','notice'));
  }catch(e){if(active()&&id===seq)stock.replaceChildren(el('p',e.message||'Stok tidak tersedia.','muted'))}
  finally{if(active()&&id===seq){busy=false;controls()}}
 }
 search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();load(true)}});controls();
 return ()=>{disposed=true;seq++;controller?.abort();host.replaceChildren()};
}
