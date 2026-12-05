'use strict';
(()=>{
 const ORIGIN='https://abedinauto.my';
 const KEY='sb-buzpdyvvoiqgbeventwm-auth-token';
 const ISS='https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1';
 const ENDPOINT='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot';
 const APIKEY='sb_publishable_ofappLwL3Q_OZzlmlcbNqQ_y5y-fC3B';
 const $=id=>document.getElementById(id);
 const messages={
  AUTH_REQUIRED:'Sesi dashboard belum ditemui. Log masuk di dashboard utama dahulu.',
  SESSION_NOT_FRESH:'Sesi melebihi 5 minit. Log masuk semula di dashboard utama, kemudian uji di sini.',
  INVALID_SESSION:'Sesi tidak sah atau telah tamat. Log masuk semula di dashboard utama.',
  OWNER_REQUIRED:'Akaun ini bukan owner aktif dalam sistem utama.',
  OWNER_NOT_LINKED:'Akaun ini belum dipautkan ke CRM.',
  IDENTITY_DENIED:'Identiti tidak diluluskan.',
  PROFILE_DENIED:'Profil dashboard tidak dapat disahkan.',
  CRM_UNAVAILABLE:'Fungsi bacaan CRM belum tersedia.',
  UPSTREAM_UNAVAILABLE:'Sambungan server tidak dapat disahkan.',
  NOT_CONFIGURED:'Jambatan CRM belum dikonfigurasi.',
  WRONG_ORIGIN:'Buka halaman rasmi abedinauto.my dalam browser, bukan preview atau iframe.',
  STORAGE_UNAVAILABLE:'Storan sesi tidak boleh dibaca. Gunakan browser dan tab yang sama dengan dashboard utama.'
 };
 let serial=0,controller=null,timer=null;
 function fail(code){return Object.assign(new Error(messages[code]||'Sambungan CRM gagal. Uji semula.'),{code})}
 function status(message,state){$('status').textContent=message;$('status').dataset.state=state}
 function clear(message='Ujian belum disahkan. Tekan Uji akses CRM.'){
  serial++;controller?.abort();controller=null;clearTimeout(timer);
  $('result').hidden=true;$('owner').textContent='';$('total').textContent='';
  $('test').disabled=false;status(message,'idle');
 }
 function getAccess(){
  if(location.origin!==ORIGIN||window.top!==window.self)throw fail('WRONG_ORIGIN');
  let raw;try{raw=localStorage.getItem(KEY)}catch{throw fail('STORAGE_UNAVAILABLE')}
  if(!raw)throw fail('AUTH_REQUIRED');
  let token,c;
  try{
   token=JSON.parse(raw).access_token;
   if(typeof token!=='string'||token.length>8192||!(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/).test(token))throw Error();
   const b=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
   c=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')));
  }catch{throw fail('INVALID_SESSION')}
  const now=Date.now()/1000;
  if(c.iss!==ISS||c.role!=='authenticated'||c.is_anonymous===true||!Number.isFinite(c.iat)||!Number.isFinite(c.exp)||c.iat>now+30||c.exp<=now)throw fail('INVALID_SESSION');
  const until=Math.min(c.exp,c.iat+300)*1000;
  if(until<=Date.now())throw fail('SESSION_NOT_FRESH');
  // Local claims are only a prefilter. The server verifies identity and mapping.
  return {token,until};
 }
 async function run(){
  clear('Memeriksa sesi dashboard…');const id=serial;$('test').disabled=true;
  try{
   const {token,until}=getAccess();
   controller=new AbortController();const signal=controller.signal;
   const timeout=setTimeout(()=>controller?.abort(),15000);
   let response;
   try{response=await fetch(ENDPOINT,{method:'GET',headers:{apikey:APIKEY,Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store',signal})}finally{clearTimeout(timeout)}
   const body=await response.json().catch(()=>null);
   if(id!==serial)return;
   if(!response.ok)throw fail(body?.code);
   const s=body?.snapshot;
   if(!s||typeof s.owner!=='string'||s.owner.length>200||!Number.isSafeInteger(s.total)||s.total<0||!Array.isArray(s.leads)||s.leads.length>100)throw Error('Respons CRM tidak sah.');
   if(getAccess().token!==token||Date.now()>=until||document.hidden){clear('Sesi berubah. Uji semula.');return}
   $('owner').textContent=s.owner;$('total').textContent=String(s.total);$('result').hidden=false;
   status('BERJAYA — owner dan pautan CRM disahkan oleh server.','success');
   timer=setTimeout(()=>clear('Tempoh pengesahan tamat. Uji semula selepas memperbaharui sesi dashboard.'),Math.max(0,until-Date.now()));
  }catch(e){
   if(id!==serial)return;
   $('result').hidden=true;status(e.code?messages[e.code]||'Akses CRM ditolak.':e.name==='AbortError'?'Sambungan tamat masa. Uji semula.':e.message==='Respons CRM tidak sah.'?e.message:'Sambungan CRM gagal. Uji semula.','error');
  }finally{if(id===serial){controller=null;$('test').disabled=false}}
 }
 $('test').addEventListener('click',run);
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)clear('Sesi dashboard berubah. Uji semula.')});
 window.addEventListener('pagehide',()=>clear());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear('Ujian dijeda. Tekan Uji akses CRM semula.')});
})();
