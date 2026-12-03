// Tandatangan digital bersama: pelanggan tandatangan sekali (pautan Resit/Invois),
// tandatangan disimpan dalam sale_customer_signature dan dipakai juga pada DO (E-Sign).
import {createClient} from 'npm:@supabase/supabase-js@2.49.4';
import * as PDFLib from 'npm:pdf-lib@1.17.1';
import {buildDeliveryOrderPdf,DO_TERMS_VERSION} from 'https://raw.githubusercontent.com/danialrohaizat012-sys/abedinautosystem/30da2628158a86ab986939669c6d56b10047b00c/js/do-pdf.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const allowed=new Set(['https://abedinauto.my','https://www.abedinauto.my']);
export const CONSENT='Saya mengesahkan butiran dalam Resit Bayaran dan Invois ini, dan bersetuju tandatangan ini digunakan sebagai tandatangan saya pada Resit Bayaran, Invois dan Borang Serahan Kenderaan (DO) bagi jualan ini.';
const validId=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const b64=(bytes:Uint8Array)=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
function signatureOf(v:any){if(!Array.isArray(v)||!v.length||v.length>80)throw new Error('Sila tandatangan.');let n=0,travel=0;for(const stroke of v){if(!Array.isArray(stroke)||stroke.length<2)throw new Error('Tandatangan tidak sah.');let prev:number[]|null=null;for(const pt of stroke){if(!Array.isArray(pt)||pt.length!==2||pt.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1)||++n>2000)throw new Error('Tandatangan terlalu kompleks atau tidak sah.');if(prev)travel+=Math.hypot(pt[0]-prev[0],pt[1]-prev[1]);prev=pt}}if(travel<.025)throw new Error('Sila lukis tandatangan penuh.');return v}
const authClient=(jwt:string)=>createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')||'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0',{global:{headers:{Authorization:'Bearer '+jwt}},auth:{persistSession:false,autoRefreshToken:false}});
async function verifySalesStaff(req:Request){
 const jwt=req.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
 if(!jwt)return {error:'Sesi log masuk tiada. Sila log masuk semula.',status:401};
 const scoped=authClient(jwt);const {data,error}=await scoped.auth.getUser(jwt);
 if(error||!data.user)return {error:'Sesi log masuk tamat atau tidak sah. Sila log masuk semula.',status:401};
 const {data:profile,error:pe}=await scoped.from('profiles').select('id,role,enabled').eq('id',data.user.id).maybeSingle();
 if(pe)return {error:'Pengesahan profil staf gagal. Cuba semula.',status:503};
 if(!profile||profile.enabled!==true||!['owner','sales_advisor'].includes(profile.role))return {error:'Akses hanya untuk Owner dan Sales Advisor yang aktif.',status:403};
 return {profile,status:200};
}
// Jika pelanggan sudah ada tandatangan bersama & DO E-Sign masih belum ditandatangani -> tandatangan DO automatik.
async function syncDo(saleId:string){
 const {data:sig,error:se}=await db.from('sale_customer_signature').select('signature,signed_at,source').eq('sale_id',saleId).maybeSingle();if(se)throw se;
 const {data:row,error:re}=await db.from('delivery_order_esign').select('sale_id,snapshot,signed_at,token_hash').eq('sale_id',saleId).maybeSingle();if(re)throw re;
 const out={has_signature:!!sig,signature_source:sig?.source||null,do_status:row?(row.signed_at?'signed':'pending'):'none',do_signed:false};
 if(!sig||!row||row.signed_at)return out;
 if(row.snapshot?.version!==DO_TERMS_VERSION)return out;
 const {data:s}=await db.from('sales').select('id,vehicle_id,customer_id,status').eq('id',saleId).maybeSingle();
 if(!s||!['sold','completed'].includes(String(s.status).toLowerCase())||s.vehicle_id!==row.snapshot.vehicle_id||s.customer_id!==row.snapshot.customer_id)return out;
 const signed_at=new Date().toISOString();
 const pdf=await buildDeliveryOrderPdf(PDFLib,{x:{},v:{},c:{},handover:{...row.snapshot.fields,signature:sig.signature,signedAt:signed_at}});
 const {data:done,error:de}=await db.from('delivery_order_esign').update({signature:sig.signature,signed_at,signed_pdf:b64(pdf.bytes)}).eq('sale_id',saleId).eq('token_hash',row.token_hash).is('signed_at',null).select('sale_id').maybeSingle();
 if(de)throw de;if(done){out.do_status='signed';out.do_signed=true}
 return out;
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://abedinauto.my','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
 const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&!allowed.has(origin))return reply({error:'Origin tidak dibenarkan.'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'Kaedah tidak dibenarkan.'},405);
 try{
  const raw=await req.text();if(raw.length>140000)return reply({error:'Permintaan terlalu besar.'},413);
  const b=JSON.parse(raw);if(!b||typeof b!=='object')return reply({error:'Permintaan tidak sah.'},400);
  if(b.action==='staff_sync'){
   const checked=await verifySalesStaff(req);if(!checked.profile)return reply({error:checked.error},checked.status);
   if(!validId(b.sale_id))return reply({error:'ID jualan tidak sah.'},400);
   return reply(await syncDo(b.sale_id));
  }
  if(b.action==='buyer_sign'){
   if(!validId(b.token))return reply({error:'Pautan tidak sah.'},400);
   if(b.accept!==true)return reply({error:'Sila tandakan pengesahan sebelum tandatangan.'},400);
   const signature=signatureOf(b.signature);
   const {data:s,error}=await db.from('sales').select('id,status').eq('share_token',b.token).maybeSingle();if(error)throw error;
   if(!s||['cancelled','canceled','void'].includes(String(s.status).toLowerCase()))return reply({error:'Pautan tidak sah atau jualan telah dibatalkan.'},404);
   const {count}=await db.from('payments').select('id',{count:'exact',head:true}).eq('sale_id',s.id);
   if(!count)return reply({error:'Tandatangan hanya boleh dibuat selepas bayaran direkodkan.'},409);
   const signed_at=new Date().toISOString();
   const {error:ie}=await db.from('sale_customer_signature').insert({sale_id:s.id,signature,signed_at,source:'invois',consent:CONSENT});
   if(ie){if(String(ie.code)==='23505')return reply({error:'Dokumen ini telah pun ditandatangani.'},409);throw ie}
   let sync=null;try{sync=await syncDo(s.id)}catch(e){console.error('sync DO gagal',e instanceof Error?e.message:e)}
   return reply({status:'signed',signed_at,signature,source:'invois',do_signed:!!sync?.do_signed});
  }
  return reply({error:'Tindakan tidak sah.'},400);
 }catch(e){console.error('sale-esign gagal',e instanceof Error?e.message:'unknown');return reply({error:e instanceof Error&&['SyntaxError','TypeError'].includes(e.name)?'Permintaan tidak sah.':e instanceof Error?e.message:'Permintaan gagal.'},400)}
});
