// CRM owner pilot: fixed read-only endpoint, existing dashboard session, no persistent CRM token.
const ENDPOINT='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot';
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
 UPSTREAM_UNAVAILABLE:'Sambungan CRM tidak dapat disahkan.'
};
const failure=code=>Object.assign(Error(MESSAGES[code]||'Sambungan CRM gagal. Uji semula.'),{code});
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
export async function readOwnerPilot({getSession,refreshSession,ownerId,renew=false,fetcher=fetch,signal,stillOwner=()=>true}){
 if(signal?.aborted||!stillOwner())throw failure('AUTH_REQUIRED');
 const result=await (renew?refreshSession():getSession());
 const session=result?.data?.session, token=session?.access_token;
 if(signal?.aborted||!stillOwner()||result?.error||typeof token!=='string'||session?.user?.id!==ownerId)throw failure('AUTH_REQUIRED');
 const until=tokenDeadline(token,ownerId);
 const response=await fetcher(ENDPOINT,{method:'GET',headers:{apikey:APIKEY,Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal});
 const body=await response.json().catch(()=>null);
 if(!response.ok)throw failure(body?.code);
 if(signal?.aborted||!stillOwner())throw failure('AUTH_REQUIRED');
 if(Date.now()>=until)throw failure('SESSION_NOT_FRESH');
 const s=body?.snapshot;
 if(!s||typeof s.owner!=='string'||s.owner.length>200||!Number.isSafeInteger(s.total)||s.total<0||!Array.isArray(s.leads)||s.leads.length>100)throw Error('Respons CRM tidak sah.');
 return {snapshot:s,until};
}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n}
export function mountOwnerPilot(host,{client,stillOwner,ownerId}){
 let disposed=false,seq=0,controller=null,expiry=null,timeout=null;
 const header=node('div',undefined,'panel');
 header.append(node('h2','ABEDIN SMART CRM'),node('p','SSO owner · Pilot baca sahaja · maksimum 100 lead terkini','muted'));
 const reload=node('button','Muat semula');reload.type='button';
 const renew=node('button','Perbaharui sesi');renew.type='button';renew.className='secondary';renew.hidden=true;
 const message=node('p','Memuatkan CRM…','muted');message.setAttribute('role','status');
 const controls=node('div',undefined,'cloud-toolbar');controls.append(reload,renew);
 header.append(controls,message);
 const content=node('div');host.replaceChildren(header,content);
 const active=()=>!disposed&&host.isConnected&&stillOwner();
 function clear(text){seq++;controller?.abort();controller=null;clearTimeout(expiry);clearTimeout(timeout);content.replaceChildren();message.textContent=text;reload.disabled=renew.disabled=false;renew.hidden=true}
 async function load(refresh=false){
  if(!active())return;
  clear('Memuatkan CRM…');const id=seq;controller=new AbortController();const signal=controller.signal;
  reload.disabled=renew.disabled=true;
  timeout=setTimeout(()=>controller?.abort(),20000);
  try{
   const {snapshot:s,until}=await readOwnerPilot({getSession:()=>client.auth.getSession(),refreshSession:()=>client.auth.refreshSession(),ownerId,renew:refresh,signal,stillOwner:active});
   if(!active()||id!==seq)return;
   message.textContent='SSO berjaya · '+s.owner+' · '+s.total+' lead';
   const summary=node('div',undefined,'panel');summary.append(node('h3','Sales Pipeline'));
   for(const [k,v] of Object.entries(s.stages||{}))if(Number.isInteger(v)&&v>=0)summary.append(node('p',k+': '+v));
   content.append(summary);
   const list=node('div',undefined,'panel');list.append(node('h3','Lead terkini'));
   if(!s.leads.length)list.append(node('p','Belum ada lead dalam CRM.','muted'));
   for(const lead of s.leads){
    const row=node('div',undefined,'panel');row.style.overflowWrap='anywhere';
    row.append(node('strong',lead.name||'Tanpa nama'),node('p',[lead.car,lead.stage,lead.priority,lead.source].filter(Boolean).join(' · ')),node('p',lead.due?'Follow-up: '+lead.due:'Tiada tarikh follow-up','muted'));list.append(row);
   }
   content.append(list);
   expiry=setTimeout(()=>{if(active()){clear('Tempoh pengesahan tamat. Perbaharui sesi untuk membaca CRM.');renew.hidden=false}},Math.max(0,until-Date.now()));
  }catch(e){
   if(!active()||id!==seq)return;
   content.replaceChildren();message.textContent=e.name==='AbortError'?'Sambungan tamat masa. Muat semula.':e.code?MESSAGES[e.code]||'Akses CRM ditolak.':'CRM tidak tersedia. Muat semula.';
   renew.hidden=e.code!=='SESSION_NOT_FRESH';
  }finally{if(active()&&id===seq){clearTimeout(timeout);controller=null;reload.disabled=renew.disabled=false}}
 }
 reload.addEventListener('click',()=>load(false));renew.addEventListener('click',()=>load(true));
 const hide=()=>{if(document.hidden&&active())clear('CRM dijeda. Tekan Muat semula.')};
 const leave=()=>{if(active())clear('Sesi CRM dijeda. Tekan Muat semula.')};
 const storage=e=>{if((e.key===null||e.key==='sb-buzpdyvvoiqgbeventwm-auth-token')&&active())clear('Sesi dashboard berubah. Tekan Muat semula.')};
 document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);window.addEventListener('storage',storage);
 const sub=client.auth.onAuthStateChange?.((event,session)=>{if(active()&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==ownerId)))clear('Sesi dashboard berubah. Log masuk semula jika perlu.')})?.data?.subscription;
 load();
 return ()=>{if(disposed)return;disposed=true;clear('CRM ditutup.');sub?.unsubscribe();document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);window.removeEventListener('storage',storage);host.replaceChildren()};
}
