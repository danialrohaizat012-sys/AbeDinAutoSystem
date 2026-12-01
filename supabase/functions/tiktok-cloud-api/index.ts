import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {ready,payload} from "./rules.mjs";
const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
const env=Deno.env.toObject();
const cors={"Access-Control-Allow-Origin":"https://abedinauto.my","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"};
const reply=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"method"},405);
 try{
 const jwt=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
 const {data:u,error:ue}=await admin.auth.getUser(jwt);
 if(ue||!u.user)return reply({error:"login_required"},401);
 const {data:prof,error:pe}=await admin.from("profiles").select("role,enabled").eq("id",u.user.id).maybeSingle();
 if(pe||prof?.role!=="owner"||prof.enabled!==true)return reply({error:"owner_required"},403);
 const b=await req.json();
 if(b.action==="diagnostics"){
  const keys=["WA_CLOUD_ACCESS_TOKEN","WA_CLOUD_APP_SECRET","WA_CLOUD_VERIFY_TOKEN","WA_CLOUD_PHONE_ID","WA_CLOUD_WABA_ID","WA_CLOUD_GRAPH_VERSION","WA_CLOUD_TEMPLATE","WA_CLOUD_LANGUAGE","WA_CLOUD_SEND_ENABLED"];
  const missing=keys.filter(k=>!env[k]);
  const result:Record<string,unknown>={missing,send_enabled:env.WA_CLOUD_SEND_ENABLED==="true",checks:[]};
  const checks:{name:string;ok:boolean;detail:string}[]=[];
  result.checks=checks;
  if(!env.WA_CLOUD_ACCESS_TOKEN||!/^v\d+\.\d+$/.test(env.WA_CLOUD_GRAPH_VERSION??"")||!/^\d+$/.test(env.WA_CLOUD_PHONE_ID??"")||!/^\d+$/.test(env.WA_CLOUD_WABA_ID??""))return reply(result);
  async function get(path:string,params:Record<string,string>){
   try{
    const url=new URL("https://graph.facebook.com/"+env.WA_CLOUD_GRAPH_VERSION+"/"+path);
    for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
    const r=await fetch(url,{headers:{Authorization:"Bearer "+env.WA_CLOUD_ACCESS_TOKEN},signal:AbortSignal.timeout(10000),redirect:"error"});
    const d=await r.json();
    if(!r.ok||d.error)return {ok:false,detail:"HTTP "+r.status+" / Meta "+Number(d.error?.code??0),data:null};
    return {ok:true,detail:"OK",data:d};
   }catch{return {ok:false,detail:"Sambungan gagal",data:null};}
  }
  const [p,w,t,a]=await Promise.all([
   get(env.WA_CLOUD_PHONE_ID,{fields:"id,display_phone_number,verified_name,quality_rating,status,code_verification_status"}),
   get(env.WA_CLOUD_WABA_ID+"/phone_numbers",{fields:"id,status",limit:"100"}),
   get(env.WA_CLOUD_WABA_ID+"/message_templates",{name:env.WA_CLOUD_TEMPLATE??"",fields:"name,language,status,category",limit:"100"}),
   get(env.WA_CLOUD_WABA_ID+"/subscribed_apps",{})
  ]);
  const phone=p.data;
  checks.push({name:"Token / akses nombor",ok:p.ok,detail:p.ok?"Meta menerima token":p.detail});
  checks.push({name:"Status nombor",ok:p.ok&&phone?.status==="CONNECTED",detail:p.ok?String(phone?.status??"UNKNOWN")+" / "+String(phone?.code_verification_status??"UNKNOWN")+" / quality "+String(phone?.quality_rating??"UNKNOWN"):p.detail});
  const belongs=w.ok&&Array.isArray(w.data?.data)&&w.data.data.some((n:{id:string})=>String(n.id)===env.WA_CLOUD_PHONE_ID);
  checks.push({name:"Nombor dalam WABA",ok:belongs,detail:w.ok?(belongs?"Padan":"Tidak ditemui dalam hasil semakan"):w.detail});
  const match=t.ok&&Array.isArray(t.data?.data)?t.data.data.find((n:{name:string;language:string})=>n.name===env.WA_CLOUD_TEMPLATE&&n.language===env.WA_CLOUD_LANGUAGE):null;
  checks.push({name:"Template",ok:match?.status==="APPROVED",detail:t.ok?String(match?.status??"Tidak ditemui")+" / "+String(match?.category??""):t.detail});
  const appId="1676635007467057";
  const subscribed=a.ok&&Array.isArray(a.data?.data)&&a.data.data.some((n:{id?:string;whatsapp_business_api_data?:{id?:string}})=>String(n.whatsapp_business_api_data?.id??n.id)===appId);
  checks.push({name:"Langganan webhook aplikasi",ok:subscribed,detail:a.ok?(subscribed?"Aplikasi dijumpai":"Aplikasi tidak ditemui dalam hasil semakan"):a.detail});
  return reply(result);
 }
 if(b.action==="status"){
  const [a,d,i]=await Promise.all([admin.from("wa_cloud_outbox").select("id,phone,state,created_at,meta_id").order("created_at",{ascending:false}).limit(50),admin.from("wa_cloud_delivery").select("meta_id,status,occurred_at").order("occurred_at",{ascending:false}).limit(200),admin.from("wa_cloud_inbound").select("phone,message_text,received_at").order("received_at",{ascending:false}).limit(50)]);
  if(a.error||d.error||i.error)return reply({error:"database_unavailable"},503);
  return reply({enabled:ready(env),outbox:a.data,delivery:d.data,inbound:i.data,limit:10});
 }
 if(b.action==="lookup"){
  const phone=String(b.phone??"").trim();
  if(!/^\+601\d{8,9}$/.test(phone))return reply({error:"invalid_phone"},400);
  const [l,c,s]=await Promise.all([admin.from("tiktok_leads").select("id,name,phone,status").eq("phone",phone).maybeSingle(),admin.from("wa_cloud_consent").select("opted_in_at,revoked_at").eq("phone",phone).maybeSingle(),admin.from("wa_cloud_suppression").select("phone").eq("phone",phone).maybeSingle()]);
  if(l.error||c.error||s.error)return reply({error:"database_unavailable"},503);
  return reply({lead:l.data,consent:c.data,suppressed:!!s.data});
 }
 if(!UUID.test(String(b.lead_id??"")))return reply({error:"invalid_lead"},400);
 const {data:l,error:le}=await admin.from("tiktok_leads").select("id,phone,status").eq("id",b.lead_id).maybeSingle();
 if(le||!l)return reply({error:"lead_not_found"},404);
 if(b.action==="consent"){
  const evidence=String(b.evidence??"").trim(),at=new Date(String(b.opted_in_at??""));
  if(evidence.length<5||evidence.length>500||!Number.isFinite(at.getTime())||at.getTime()>Date.now()||b.confirm!==true)return reply({error:"evidence_required"},400);
  const {data:s,error:se}=await admin.from("wa_cloud_suppression").select("phone").eq("phone",l.phone).maybeSingle();
  if(se||s)return reply({error:"suppressed_or_unavailable"},409);
  const {error}=await admin.from("wa_cloud_consent").insert({phone:l.phone,opted_in_at:at.toISOString(),evidence,recorded_by:u.user.id});
  if(error)return reply({error:"consent_already_recorded_or_unavailable"},409);
  return reply({ok:true});
 }
 if(b.action==="withdraw"){
  const now=new Date().toISOString();
  const {error}=await admin.from("wa_cloud_suppression").upsert({phone:l.phone},{onConflict:"phone",ignoreDuplicates:true});
  if(error)return reply({error:"database_unavailable"},503);
  const {error:re}=await admin.from("wa_cloud_consent").update({revoked_at:now}).eq("phone",l.phone).is("revoked_at",null);
  return re?reply({error:"suppression_saved_consent_update_failed"},503):reply({ok:true});
 }
 if(b.action!=="send_first")return reply({error:"unknown_action"},400);
 if(!ready(env))return reply({error:"cloud_disabled"},503);
 // Owner explicitly requests each pilot send. No queue, no automatic retries.
 const {data:id,error:res}=await admin.rpc("wa_cloud_reserve",{p_lead:l.id,p_actor:u.user.id,p_template:env.WA_CLOUD_TEMPLATE,p_language:env.WA_CLOUD_LANGUAGE});
 if(res||!id)return reply({error:"blocked_by_consent_duplicate_status_or_limit"},409);
 const [c,s,reserved,current]=await Promise.all([admin.from("wa_cloud_consent").select("phone").eq("phone",l.phone).is("revoked_at",null).maybeSingle(),admin.from("wa_cloud_suppression").select("phone").eq("phone",l.phone).maybeSingle(),admin.from("wa_cloud_outbox").select("phone").eq("id",id).maybeSingle(),admin.from("tiktok_leads").select("phone,status").eq("id",l.id).maybeSingle()]);
 if(c.error||s.error||reserved.error||current.error||!c.data||s.data||reserved.data?.phone!==l.phone||current.data?.phone!==l.phone||current.data?.status!=="new"){await admin.from("wa_cloud_outbox").update({state:"failed"}).eq("id",id);return reply({error:"consent_changed"},409);}
 let state="unknown",metaId=null;
 try{
  const response=await fetch("https://graph.facebook.com/"+env.WA_CLOUD_GRAPH_VERSION+"/"+env.WA_CLOUD_PHONE_ID+"/messages",{method:"POST",headers:{Authorization:"Bearer "+env.WA_CLOUD_ACCESS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(payload(l.phone,env.WA_CLOUD_TEMPLATE,env.WA_CLOUD_LANGUAGE)),signal:AbortSignal.timeout(15000)});
  if(response.ok){const result=await response.json();metaId=typeof result.messages?.[0]?.id==="string"?result.messages[0].id:null;state=metaId?"accepted":"unknown";}
  else state=response.status>=500?"unknown":"failed";
 }catch{/* ambiguous result: never retry automatically */}
 const {error:save}=await admin.from("wa_cloud_outbox").update({state,meta_id:metaId}).eq("id",id);
 if(save||state!=="accepted")return reply({error:"send_not_confirmed_do_not_retry"},502);
 return reply({ok:true,state});
 }catch{return reply({error:"request_failed"},400);}
});
