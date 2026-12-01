import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {phoneKey,optedOut} from "./rules.mjs";
const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
const enc=new TextEncoder();
const env=Deno.env.toObject();
async function validSignature(raw:Uint8Array,signature:string){
 if(!env.WA_CLOUD_APP_SECRET||!/^sha256=[a-f0-9]{64}$/i.test(signature))return false;
 const key=await crypto.subtle.importKey("raw",enc.encode(env.WA_CLOUD_APP_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const bytes=new Uint8Array(signature.slice(7).match(/../g)!.map(s=>parseInt(s,16)));
 return crypto.subtle.verify("HMAC",key,bytes,raw);
}
function timestamp(value:unknown){const n=Number(value);return Number.isFinite(n)&&n>0?new Date(n*1000).toISOString():null;}
Deno.serve(async req=>{
 const url=new URL(req.url);
 if(req.method==="GET"){
  const token=env.WA_CLOUD_VERIFY_TOKEN;
  return token&&url.searchParams.get("hub.mode")==="subscribe"&&url.searchParams.get("hub.verify_token")===token?new Response(url.searchParams.get("hub.challenge")??""):new Response("Forbidden",{status:403});
 }
 if(req.method!=="POST")return new Response("Method",{status:405});
 if(!env.WA_CLOUD_PHONE_ID||!env.WA_CLOUD_WABA_ID)return new Response("Disabled",{status:503});
 try{
 const raw=new Uint8Array(await req.arrayBuffer());
 if(raw.length>1000000)return new Response("Too large",{status:413});
 if(!await validSignature(raw,req.headers.get("x-hub-signature-256")??""))return new Response("Forbidden",{status:403});
 const b=JSON.parse(new TextDecoder().decode(raw));
 if(b.object!=="whatsapp_business_account")return new Response("OK");
 for(const e of b.entry??[]){
 if(String(e.id)!==env.WA_CLOUD_WABA_ID)continue;
 for(const ch of e.changes??[]){
 if(ch.field!=="messages")continue;
 const v=ch.value;
 if(String(v?.metadata?.phone_number_id)!==env.WA_CLOUD_PHONE_ID)continue;
 for(const m of v.messages??[]){
  const p=phoneKey(m.from),at=timestamp(m.timestamp);
  if(!p||!at||typeof m.id!=="string")continue;
  const text=String(m.text?.body??m.button?.text??m.interactive?.button_reply?.title??"["+String(m.type??"unknown")+"]").slice(0,4000);
  if(optedOut(text)){
   const {error}=await admin.from("wa_cloud_suppression").upsert({phone:p},{onConflict:"phone",ignoreDuplicates:true});if(error)throw error;
   const {error:r}=await admin.from("wa_cloud_consent").update({revoked_at:at}).eq("phone",p).is("revoked_at",null);if(r)throw r;
  }
  const {error}=await admin.from("wa_cloud_inbound").upsert({meta_id:m.id,phone:p,message_text:text,received_at:at},{onConflict:"meta_id",ignoreDuplicates:true});if(error)throw error;
 }
 for(const s of v.statuses??[]){
  const at=timestamp(s.timestamp);
  if(!at||typeof s.id!=="string"||!["sent","delivered","read","failed"].includes(s.status))continue;
  const {error}=await admin.from("wa_cloud_delivery").upsert({meta_id:s.id,status:s.status,occurred_at:at},{onConflict:"meta_id,status,occurred_at",ignoreDuplicates:true});if(error)throw error;
 }
 }}
 return new Response("OK");
 }catch{return new Response("Retry",{status:503});}
});
