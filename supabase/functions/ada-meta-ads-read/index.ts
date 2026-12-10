// Read-only Meta API bridge. No credentials in source or responses.
// GET requests to Meta only (ads_read). Nothing here changes budgets or ad status.
import {evaluateSmart,alertMessage} from './smart.js';
const cors = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const expected=[['1467167280235999','Mohd Asri Ab Rahim'],['120031142079794','Abe Din']];
const periods=['today','yesterday','last_7_days','last_30_days','this_month'];
const num=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const shift=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const todayMY=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function ranges(p){const today=todayMY();const end=p==='today'||p==='this_month'?today:shift(today,-1);const start=p==='last_7_days'?shift(today,-7):p==='last_30_days'?shift(today,-30):p==='this_month'?today.slice(0,7)+'-01':end;const days=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;return {start,end,prevStart:shift(start,-days),prevEnd:shift(start,-1)}}
class BridgeError extends Error { code; constructor(code){super(code);this.code=code} }
async function json(url,headers,method='GET',body){let r;try{r=await fetch(url,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(12000)})}catch{throw new BridgeError('NETWORK_OR_TIMEOUT')}let j=null;try{const text=await r.text();j=text?JSON.parse(text):null}catch{throw new BridgeError('INVALID_RESPONSE')}return {ok:r.ok,j,status:r.status}}
async function graph(token,path,params){const v='v27.0';const u=new URL('https://graph.facebook.com/'+v+'/'+path);for(const [k,val] of Object.entries(params))u.searchParams.set(k,String(val));const {ok,j}=await json(u,{Authorization:'Bearer '+token});if(!ok||!j||j.error){const c=Number(j?.error?.code);throw new BridgeError(c===190?'TOKEN_INVALID_OR_EXPIRED':c===10||c===200||c===294?'ACCESS_DENIED':c===100?'META_REQUEST_REJECTED':c===4||c===17||c===32||c===613||c===80004?'META_RATE_LIMIT':'META_API_ERROR')}return j}
async function insights(token,id,level,since,until,byDay=false){const fields='account_id,account_currency,spend,impressions,actions'+(level==='campaign'?',campaign_id,campaign_name,objective':'');let result=[],after;const cursors=new Set();for(let i=0;i<10;i++){const args={level,fields,time_range:JSON.stringify({since,until}),limit:100};if(byDay)args.time_increment=1;if(after)args.after=after;const j=await graph(token,'act_'+id+'/insights',args);if(!Array.isArray(j.data))throw new BridgeError('INVALID_INSIGHTS');result.push(...j.data);if(!j.paging?.next)return result;after=j.paging?.cursors?.after;if(!after||cursors.has(after))throw new BridgeError('INCOMPLETE_PAGINATION');cursors.add(after)}throw new BridgeError('INCOMPLETE_PAGINATION')}
function action(row,key){const hits=Array.isArray(row.actions)?row.actions.filter(a=>a.action_type===key):[];return hits.length===1?num(hits[0].value):null}
function map(row,name,campaign=false){const cost=num(row.spend),chat=action(row,'onsite_conversion.messaging_conversation_started_7d');const base={profile:name,currency:row.account_currency||'MYR',cost,impressions:num(row.impressions),action_link_click:action(row,'link_click'),new_messaging_conversations_7d:chat,cost_per_messaging_conversation_started:cost!==null&&chat>0?cost/chat:null};return campaign?{...base,adcampaign_name:String(row.campaign_name||''),campaignobjective:String(row.objective||''),'onsite_conversion.lead_grouped':action(row,'onsite_conversion.lead_grouped')}:base}
function blank(name){return {profile:name,currency:'MYR',cost:null,impressions:null,action_link_click:null,new_messaging_conversations_7d:null,cost_per_messaging_conversation_started:null}}
function validRows(rows,id){if(rows.some(r=>String(r.account_id)!==id||r.account_currency!=='MYR'))throw new BridgeError('ACCOUNT_OR_CURRENCY_MISMATCH')}

// Day-by-day totals of both accounts for the 7 days ending today. A day without figures stays empty.
// Left out entirely when any account is missing, so a partial total is never shown as the whole.
function series(results,end){
 if(results.some(r=>!r.days))return null;
 const rows=results.flatMap(r=>r.days);
 const total=(list,pick)=>{const v=list.map(pick).filter(x=>x!==null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)*100)/100:null};
 return Array.from({length:7},(_,i)=>{const date=shift(end,i-6),list=rows.filter(r=>r.date_start===date);return {date,spend:total(list,r=>num(r.spend)),clicks:total(list,r=>action(r,'link_click')),chats:total(list,r=>action(r,'onsite_conversion.messaging_conversation_started_7d')),impressions:total(list,r=>num(r.impressions))}});
}

async function pull(token,action,period){
 const range=action==='check'?null:ranges(period);
 const results=await Promise.all(expected.map(async ([id,name])=>{try{
  const account=await graph(token,'act_'+id,{fields:'id,account_id,name,currency,timezone_name,timezone_offset_hours_utc'});
  if(String(account.account_id)!==id||account.currency!=='MYR')throw new BridgeError('ACCOUNT_OR_CURRENCY_MISMATCH');
  if(action==='check')return {id,name,ok:true,timezone:account.timezone_name||null};
  if(Number(account.timezone_offset_hours_utc)!==8)throw new BridgeError('ACCOUNT_TIMEZONE_NOT_MYT');
  const [a,p,c,pc]=await Promise.all([insights(token,id,'account',range.start,range.end),insights(token,id,'account',range.prevStart,range.prevEnd),insights(token,id,'campaign',range.start,range.end),insights(token,id,'campaign',range.prevStart,range.prevEnd)]);
  for(const r of [a,p,c,pc])validRows(r,id);
  if(a.length>1||p.length>1||c.some(r=>!r.campaign_id||!r.campaign_name)||new Set(c.map(r=>r.campaign_id)).size!==c.length)throw new BridgeError('UNEXPECTED_INSIGHTS_SHAPE');
  if(!a.length&&c.length)throw new BridgeError('INCOMPLETE_INSIGHTS');
  const before=new Map(pc.map(r=>[r.campaign_id,map(r,name,true)]));
  const campaigns=c.map(r=>{const old=before.get(r.campaign_id);return {...map(r,name,true),prev_cost:old?old.cost:null,prev_chats:old?old.new_messaging_conversations_7d:null}});
  let days=null;
  if(period==='today')try{days=await insights(token,id,'account',shift(range.end,-6),range.end,true);validRows(days,id)}catch{days=null}
  return {id,name,ok:true,days,account:a.length?map(a[0],name):blank(name),previous:p.length?map(p[0],name):blank(name),campaigns};
 }catch(e){return {id,name,ok:false,reason:e instanceof BridgeError?e.code:'UNKNOWN_ERROR'}}}));
 return {range,results,access:results.map(({id,name,ok,reason,timezone})=>({id,name,ok,reason,timezone}))};
}

// Save when no account that already has figures in the stored record would be lost.
// Accounts that failed are kept as blank rows, never as zero.
async function store(rest,dbh,period,range,results){
 const good=results.filter(r=>r.ok),failed=results.filter(r=>!r.ok);
 const snapshot={period,start_date:range.start,end_date:range.end,fetched_at:new Date().toISOString(),source:'Meta Marketing API'+(failed.length?' ('+good.length+'/'+results.length+' akaun; tiada: '+failed.map(r=>r.name).join(', ')+')':''),accounts:results.map(r=>r.ok?r.account:blank(r.name)),previous_accounts:results.map(r=>r.ok?r.previous:blank(r.name)),campaigns:good.flatMap(r=>r.campaigns)};
 const days=period==='today'?series(results,range.end):null;if(days)snapshot.daily=days;
 if(failed.length){
  const old=await json(rest+'/ada_facebook_ads_snapshots?select=accounts&period=eq.'+period,dbh);
  if(!old.ok||!Array.isArray(old.j))return {snapshot,saved:false,error:'SNAPSHOT_READ_FAILED'};
  const had=(old.j[0]?.accounts||[]).filter(a=>num(a.cost)!==null).map(a=>a.profile);
  const lost=failed.filter(r=>had.includes(r.name)).map(r=>r.name);
  if(lost.length)return {snapshot,saved:false,error:'KEPT_OLD_RECORD_MISSING_'+lost.join('_')};
 }
 const write=await json(rest+'/ada_facebook_ads_snapshots?on_conflict=period',{...dbh,Prefer:'resolution=merge-duplicates,return=minimal'},'POST',JSON.stringify(snapshot));
 return write.ok?{snapshot,saved:true}:{snapshot,saved:false,error:'SNAPSHOT_WRITE_FAILED'};
}

// Owner notification, at most once per day for each kind.
async function notify(rest,dbh,ref,title,body){
 const seen=await json(rest+'/app_notifications?select=id&limit=1&ref_id=eq.'+ref,dbh);
 if(!seen.ok||!Array.isArray(seen.j))return 'NOTIFY_CHECK_FAILED';
 if(seen.j.length)return 'ALREADY_SENT';
 const sent=await json(rest+'/rpc/notif_owners',dbh,'POST',JSON.stringify({p_kind:'ads_alert',p_title:title,p_body:body,p_page:'marketingads',p_ref:ref,p_except:null}));
 return sent.ok?'SENT':'NOTIFY_FAILED';
}

// Hourly run: only today's figures and the day-by-day list. No alerts.
async function hourly(rest,dbh,token){
 const {range,results}=await pull(token,'sync','today');
 const good=results.filter(r=>r.ok);
 if(!good.length)return {ok:0,saved:false};
 const kept=await store(rest,dbh,'today',range,results);
 return {ok:good.length,saved:kept.saved,days:kept.snapshot.daily?.length||0,error:kept.error};
}

// Daily scheduled run: refresh every period, then judge the last 7 complete days.
async function daily(rest,dbh,token,dryRun){
 const out={dry_run:dryRun,periods:{}};let week=null;
 for(const period of periods){
  const {range,results,access}=await pull(token,'sync',period);
  out.access=access;
  const good=results.filter(r=>r.ok);
  if(!good.length){out.periods[period]={ok:0,saved:false};continue}
  const kept=dryRun?{snapshot:{accounts:good.map(r=>r.account),previous_accounts:good.map(r=>r.previous),campaigns:good.flatMap(r=>r.campaigns)},saved:false}:await store(rest,dbh,period,range,results);
  out.periods[period]={ok:good.length,saved:kept.saved,error:kept.error};
  if(period==='last_7_days')week=kept.snapshot;
 }
 const result=week?evaluateSmart(week):null,message=result?alertMessage(result):null;
 out.alerts=result?result.alerts.length:null;
 if(dryRun){out.message=message;return out}
 if(!week)out.notify=await notify(rest,dbh,'ads-fail-'+todayMY(),'Data iklan gagal ditarik',(out.access||[]).map(a=>a.name+': '+(a.reason||'OK')).join(' · '));
 else if(message)out.notify=await notify(rest,dbh,'ads-alert-'+todayMY(),message.title,message.body);
 return out;
}

Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 try{
  const auth=req.headers.get('Authorization')||'';if(!/^Bearer [^ ]+$/.test(auth))return reply({error:'LOGIN_REQUIRED'},401);
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!url||!anon||!service)return reply({error:'SERVER_CONFIG_MISSING'},503);
  const rest=url+'/rest/v1';
  const dbh={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
  let body;try{body=await req.json()}catch{return reply({error:'INVALID_BODY'},400)}
  const cron=req.headers.get('x-auto-token');
  if(cron!==null){
   const check=await json(rest+'/rpc/ada_ads_cron_ok',dbh,'POST',JSON.stringify({p_token:cron}));
   if(!check.ok||check.j!==true)return reply({error:'LOGIN_REQUIRED'},401);
  }else{
   const user=await json(url+'/auth/v1/user',{apikey:anon,Authorization:auth});
   if(!user.ok||!user.j?.id)return reply({error:'LOGIN_REQUIRED'},401);
   const prof=await json(rest+'/profiles?select=role,enabled&id=eq.'+encodeURIComponent(user.j.id),dbh);
   if(!prof.ok||!Array.isArray(prof.j)||prof.j.length!==1||prof.j[0].role!=='owner'||prof.j[0].enabled!==true)return reply({error:'OWNER_ONLY'},403);
  }
  const token=Deno.env.get('META_ACCESS_TOKEN');if(!token)return reply({error:'META_TOKEN_NOT_CONFIGURED'},503);
  if(cron!==null)return reply(body?.refresh==='today'?await hourly(rest,dbh,token):await daily(rest,dbh,token,body?.dry_run===true));
  if(!body||!['check','preview','sync'].includes(body.action))return reply({error:'INVALID_ACTION'},400);
  if(body.action!=='check'&&!periods.includes(body.period))return reply({error:'INVALID_PERIOD'},400);
  const {range,results,access}=await pull(token,body.action,body.period);
  if(body.action==='check')return reply({access,available:results.filter(r=>r.ok).length,total:expected.length});
  const good=results.filter(r=>r.ok);if(!good.length)return reply({access,error:'NO_ACCOUNTS_AVAILABLE',saved:false});
  const partial=good.length!==expected.length;
  if(body.action==='preview')return reply({access,saved:false,partial,snapshot:{period:body.period,start_date:range.start,end_date:range.end,fetched_at:new Date().toISOString(),source:'Meta Marketing API',accounts:good.map(r=>r.account),previous_accounts:good.map(r=>r.previous),campaigns:good.flatMap(r=>r.campaigns)}});
  const kept=await store(rest,dbh,body.period,range,results);
  return reply({access,snapshot:kept.snapshot,saved:kept.saved,partial,error:kept.error});
 }catch(e){return reply({error:e instanceof BridgeError?e.code:'SERVER_ERROR'},500)}
});
