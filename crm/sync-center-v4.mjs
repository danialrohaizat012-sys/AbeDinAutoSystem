// V4 draft UI. Counts-only preview, explicit confirmation, status lookup. No background refresh.
const ENDPOINT='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-sync-v4';
const APIKEY='sb_publishable_ofappLwL3Q_OZzlmlcbNqQ_y5y-fC3B';
const ISS='https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const messages={IMPORT_LOCKED:'Import dikunci sehingga owner meluluskan pengaktifan.',PREVIEW_CHANGED:'Data berubah sejak preview. Buat preview baharu sebelum import.',SOURCE_INCOMPLETE:'Sumber tidak lengkap. Import disekat.',OWNER_NOT_LINKED:'Akaun owner belum dipautkan ke CRM.',OWNER_REQUIRED:'Akses owner diperlukan.',INVALID_SESSION:'Sesi perlu diperbaharui dalam dashboard.',AUTH_REQUIRED:'Log masuk dashboard dahulu.',NOT_CONFIGURED:'Sambungan sumber belum dikonfigurasi.',SYNC_UNAVAILABLE:'Sambungan belum tersedia atau transaksi gagal. Semak status sebelum cuba lagi.'};
const reasons={INVALID_CONTACT:'Telefon atau nama tidak sah',CONSENT_UNVERIFIED:'Persetujuan sumber belum disahkan',SOURCE_PHONE_CHANGED:'Telefon pada rekod sumber berubah',VEHICLE_MISSING:'Kereta asal tidak ditemui',STATUS_REVIEW:'Status sumber perlu disemak',STAFF_UNMAPPED:'Pemetaan staf belum diluluskan',SALE_LINK_CONFLICT:'Pautan jualan bercanggah',WON_NOT_VERIFIED:'Jualan belum disahkan',NOT_INTERESTED_REVIEW:'Pelanggan tidak berminat',MULTIPLE_MODELS:'Lebih daripada satu model diminati',MULTIPLE_ASSIGNEES:'Lebih daripada satu staf',STOCK_PRICE_OR_MODEL_MISSING:'Maklumat stok tidak lengkap',INVALID_SALE_LINK:'Pautan jualan tidak sah'};
export async function requestSync({getSession,ownerId,operation,signal,stillOwner=()=>true,fetcher=fetch}){
 if(signal?.aborted||!stillOwner())throw Error(messages.AUTH_REQUIRED);
 const s=await getSession(),session=s?.data?.session,token=session?.access_token;
 if(s?.error||session?.user?.id!==ownerId||typeof token!=='string'||signal?.aborted||!stillOwner())throw Error(messages.AUTH_REQUIRED);
 let c;try{const b=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');c=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')))}catch{throw Error(messages.INVALID_SESSION)}
 const now=Date.now()/1000;
 if(c.iss!==ISS||c.sub!==ownerId||c.role!=='authenticated'||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=now||now-c.iat>300||c.iat>now+30)throw Error(messages.INVALID_SESSION);
 const r=await fetcher(ENDPOINT,{method:'POST',headers:{apikey:APIKEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(operation),cache:'no-store',redirect:'error',credentials:'omit',signal});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error(messages[data?.code]||messages.SYNC_UNAVAILABLE),{code:data?.code});
 if(!stillOwner()||signal?.aborted)throw Error(messages.AUTH_REQUIRED);
 return data;
}
export function mountSyncCenter(host,{client,ownerId,stillOwner,onImported=()=>{}}){
 let disposed=false,preview=null,run=null,busy=false,seq=0,controller=null;
 const active=()=>!disposed&&host.isConnected&&stillOwner();
 const h=el('section',undefined,'panel'),body=el('div'),status=el('p','Belum disemak.','muted');status.setAttribute('role','status');
 h.append(el('h3','Pusat Penyelarasan Data'),el('p','Sumber dibaca sahaja. Preview tidak menyimpan lead. Import hanya selepas pengesahan owner; tiada mesej WhatsApp dihantar.','notice'));
 const previewBtn=btn('Semak & preview',()=>execute('preview'),'primary'),confirmBtn=btn('Sahkan import',()=>execute('confirm'),'primary'),statusBtn=btn('Semak status import',()=>execute('status'));
 const check=el('input');check.type='checkbox';const label=el('label',undefined,'inline');label.append(check,el('span','Saya telah menyemak jumlah dan bersetuju import ke CRM sahaja.'));
 const controls=el('div',undefined,'toolbar');controls.append(previewBtn,confirmBtn,statusBtn);
 h.append(status,body,label,controls);host.replaceChildren(h);
 function buttons(){previewBtn.disabled=busy;confirmBtn.hidden=!preview||preview.import_enabled===false;confirmBtn.disabled=busy||!preview||preview.import_enabled===false||!check.checked;label.hidden=!preview||preview.import_enabled===false;statusBtn.hidden=!run;statusBtn.disabled=busy;check.disabled=busy}
 check.addEventListener('change',buttons);buttons();
 function showPreview(p){
  if(!p||!uuid(p.run_id)||!/^[0-9a-f]{64}$/.test(p.digest||'')||p.read_only!==true||!p.counts||!p.source_counts)throw Error('Preview tidak sah.');
  const items=[['TikTok',p.source_counts.TikTok],['Katalog',p.source_counts.Katalog],['Agen',p.source_counts.Agen],['Telefon unik',p.counts.unique_contacts],['Lead baharu',p.counts.new_leads],['Profil CRM sedia ada',p.counts.existing_leads],['Ditahan untuk semakan',p.counts.held_contacts],['Stok tersedia',p.counts.stock],['Cadangan pautan jualan',p.counts.sale_candidates],['Isu semakan',p.counts.review_items]];
  if(p.counts.crm_assigned!==undefined)items.push(['Ditugaskan ke akaun CRM',p.counts.crm_assigned],['Staf asal sahaja (tanpa akses CRM)',p.counts.source_staff_only]);
  if(items.some(x=>!int(x[1])))throw Error('Jumlah preview tidak sah.');
  body.replaceChildren();const grid=el('div',undefined,'stats');for(const [k,v] of items){const n=el('div',undefined,'stat');n.append(el('small',k),el('strong',v));grid.append(n)}body.append(grid);
  const review=el('section',undefined,'panel');review.append(el('h3','Perkara untuk semakan'));
  const entries=Object.entries(p.reasons||{});if(!entries.length)review.append(el('p','Tiada isu format atau padanan.','muted'));
  for(const [k,v] of entries)if(int(v))review.append(el('p',(reasons[k]||'Isu lain')+': '+v));
  review.append(el('p','Satu telefon, satu profil. Maklumat manual tidak ditindih. Jualan perlu kelulusan berasingan. ID staf asal dikekalkan. Hanya akaun CRM yang telah dipautkan dengan sah menerima tugasan; staf lain tidak mendapat akses.','notice'));body.append(review);
  if(p.import_enabled===false)body.append(el('p','Mod preview sahaja. Import masih dikunci pada server dan database.','notice'));preview=p;run=p.run_id;check.checked=false;
 }
 function showResult(result){if(!result||!uuid(result.run_id)||!['created','existing','references','stock'].every(k=>int(result[k])))throw Error('Keputusan import tidak sah.');body.replaceChildren();const n=el('section',undefined,'panel');n.append(el('h3','Import selesai'),el('p','Lead baharu: '+result.created),el('p','Profil sedia ada: '+result.existing),el('p','Pautan sumber: '+result.references),el('p','Salinan stok: '+result.stock));body.append(n,btn('Muat semula CRM',onImported));preview=null;check.checked=false;status.textContent='Transaksi berjaya. Tiada rekod asal diubah.'}
 async function execute(action){
  if(!active()||busy||action==='confirm'&&(!preview||preview.import_enabled===false||!check.checked)||action==='status'&&!run)return;
  const operation=action==='confirm'?{action,run_id:preview.run_id,digest:preview.digest}:action==='status'?{action,run_id:run}:{action};
  if(action==='preview'){preview=null;run=null;body.replaceChildren();check.checked=false}
  busy=true;buttons();const id=++seq;controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),45000);status.textContent=action==='preview'?'Menyemak sumber...':action==='confirm'?'Mengimport secara transaksi...':'Menyemak keputusan...';
  try{
   const data=await requestSync({getSession:()=>client.auth.getSession(),ownerId,operation,signal:controller.signal,stillOwner:active});
   if(!active()||id!==seq)return;
   if(action==='preview'){showPreview(data.preview);status.textContent='Preview selesai. Semak jumlah sebelum sahkan.'}
   else if(data.result){showResult(data.result)}
   else{status.textContent='Tiada transaksi berjaya ditemui. Buat preview baharu sebelum cuba lagi.';preview=null;check.checked=false}
  }catch(e){
   if(!active()||id!==seq)return;
   status.textContent=e.code==='PREVIEW_CHANGED'?messages.PREVIEW_CHANGED:action==='confirm'?'Keputusan belum disahkan. Gunakan Semak status import; jangan ulang import tanpa semakan.':e.message||messages.SYNC_UNAVAILABLE;
   if(action==='confirm'){preview=null;check.checked=false}
  }finally{clearTimeout(timer);if(active()&&id===seq){busy=false;controller=null;buttons()}}
 }
 return ()=>{disposed=true;seq++;controller?.abort();preview=null;run=null;host.replaceChildren()};
}
