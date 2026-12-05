// DRAFT: native dashboard pilot. Import and enable only after bridge deployment and owner linking.
const ENDPOINT='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot';
const MESSAGES={
 SESSION_NOT_FRESH:'Sesi dashboard perlu diperbaharui. Tekan Perbaharui sesi; tidak perlu password CRM.',
 OWNER_NOT_LINKED:'Akaun owner belum dipautkan secara rasmi kepada CRM.',
 OWNER_REQUIRED:'Akses CRM untuk owner aktif sahaja.',
 AUTH_REQUIRED:'Log masuk semula pada dashboard utama.',
 INVALID_SESSION:'Sesi dashboard tidak sah. Log masuk semula pada dashboard utama.',
 NOT_CONFIGURED:'Jambatan CRM belum dikonfigurasi.',
 CRM_UNAVAILABLE:'Data CRM belum tersedia.',
 UPSTREAM_UNAVAILABLE:'Sambungan CRM tidak dapat disahkan.'
};
export async function readOwnerPilot({getSession,refreshSession,renew=false,fetcher=fetch,signal}){
 const result=await (renew?refreshSession():getSession());
 const token=result?.data?.session?.access_token;
 if(result?.error||!token)throw Object.assign(Error(MESSAGES.AUTH_REQUIRED),{code:'AUTH_REQUIRED'});
 const response=await fetcher(ENDPOINT,{method:'GET',headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal});
 const body=await response.json().catch(()=>null);
 if(!response.ok){const code=body?.code;throw Object.assign(Error(MESSAGES[code]||'Sambungan CRM gagal.'),{code})}
 const s=body?.snapshot;
 if(!s||typeof s.owner!=='string'||!Number.isInteger(s.total)||s.total<0||!Array.isArray(s.leads)||s.leads.length>100)throw Error('Respons CRM tidak sah.');
 return s;
}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n}
export function mountOwnerPilot(host,{client,stillOwner}){
 // The caller must destroy the host when navigating or logging out.
 const ctrl=new AbortController();
 const header=node('div',undefined,'panel');
 header.append(node('h2','ABEDIN SMART CRM'),node('p','Pilot SSO · baca sahaja · maksimum 100 lead terkini','muted'));
 const reload=node('button','Muat semula');reload.type='button';
 const renew=node('button','Perbaharui sesi');renew.type='button';renew.hidden=true;
 const message=node('p','Memuatkan CRM…','muted');message.setAttribute('role','status');
 header.append(reload,renew,message);
 const content=node('div');host.replaceChildren(header,content);
 let seq=0;
 const active=()=>host.isConnected&&stillOwner()&&!ctrl.signal.aborted;
 async function load(refresh=false){
  if(!active())return;
  const id=++seq;
  reload.disabled=renew.disabled=true;renew.hidden=true;message.textContent='Memuatkan CRM…';content.replaceChildren();
  try{
   const s=await readOwnerPilot({getSession:()=>client.auth.getSession(),refreshSession:()=>client.auth.refreshSession(),renew:refresh,signal:ctrl.signal});
   if(!active()||id!==seq)return;
   message.textContent='Owner: '+s.owner+' · '+s.total+' lead';
   const summary=node('div',undefined,'panel');
   summary.append(node('h3','Sales Pipeline'));
   for(const [k,v] of Object.entries(s.stages||{}))if(Number.isInteger(v)&&v>=0)summary.append(node('p',k+': '+v));
   content.append(summary);
   const list=node('div',undefined,'panel');list.append(node('h3','Lead terkini'));
   if(!s.leads.length)list.append(node('p','Belum ada lead dalam CRM.','muted'));
   for(const lead of s.leads){
    const row=node('div',undefined,'panel');
    row.append(node('strong',lead.name||'Tanpa nama'),node('p',[lead.car,lead.stage,lead.priority,lead.source].filter(Boolean).join(' · ')),node('p',lead.due?'Follow-up: '+lead.due:'Tiada tarikh follow-up','muted'));
    list.append(row);
   }
   content.append(list);
  }catch(e){
   if(!active()||id!==seq)return;
   message.textContent=e.message||'CRM tidak tersedia.';
   renew.hidden=e.code!=='SESSION_NOT_FRESH';
  }finally{if(active()&&id===seq)reload.disabled=renew.disabled=false}
 }
 reload.addEventListener('click',()=>load(false));
 // Explicit user action only. Normal Supabase session renewal, no new CRM login.
 renew.addEventListener('click',()=>load(true));
 load();
 return ()=>{seq++;ctrl.abort();host.replaceChildren()};
}
