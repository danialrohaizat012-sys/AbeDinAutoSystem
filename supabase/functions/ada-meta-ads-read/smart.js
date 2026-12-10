// Smart Audit + Smart Alert rules. Shared by the owner dashboard and the daily
// server check (copied to supabase/functions/ada-meta-ads-read/smart.js).
// No fixed cost/chat target: everything is relative to the account's own data.
const n=v=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v);
const div=(a,b)=>a!==null&&b>0?a/b:null;
const change=(a,b)=>a!==null&&b>0?(a-b)/b*100:null;
const rm=v=>'RM'+Number(v).toFixed(2);
const MIN_CHATS=10;
const messaging=c=>['ENGAGEMENT','MESSAGES'].includes(String(c.campaignobjective||'').replace(/^OUTCOME_/,'').toUpperCase());

export function evaluateSmart(snapshot,accountFilter=''){
 const pick=rs=>(Array.isArray(rs)?rs:[]).filter(r=>!accountFilter||r.profile===accountFilter);
 const accounts=pick(snapshot?.accounts),previous=pick(snapshot?.previous_accounts),campaigns=pick(snapshot?.campaigns);
 const alerts=[],trends=[],waste=[],costly=[];
 for(const a of accounts){
  const b=previous.find(x=>x.profile===a.profile);if(!b)continue;
  const s=n(a.cost),ps=n(b.cost),c=n(a.new_messaging_conversations_7d),pc=n(b.new_messaging_conversations_7d);
  const cpa=change(div(s,c),div(ps,pc));
  if(c>=MIN_CHATS&&pc>=MIN_CHATS&&cpa!==null&&cpa>=30)alerts.push({level:'high',type:'account_cost',account:a.profile,title:a.profile+': kos/chat naik '+cpa.toFixed(0)+'%',detail:rm(div(ps,pc))+' → '+rm(div(s,c))});
  const chat=change(c,pc),spend=change(s,ps);
  if(pc>=MIN_CHATS&&chat!==null&&chat<=-30&&spend!==null&&spend>=-10)alerts.push({level:'high',type:'account_chat',account:a.profile,title:a.profile+': chat jatuh '+Math.abs(chat).toFixed(0)+'%',detail:pc+' → '+c+' chat, belanja tidak berkurang'});
 }
 for(const name of new Set(campaigns.map(x=>x.profile))){
  const group=campaigns.filter(x=>x.profile===name&&messaging(x)&&n(x.cost)>0);
  const spend=group.reduce((t,x)=>t+n(x.cost),0),chats=group.reduce((t,x)=>t+(n(x.new_messaging_conversations_7d)??0),0);
  const average=chats>=MIN_CHATS?spend/chats:null;
  for(const x of group){
   const s=n(x.cost),c=n(x.new_messaging_conversations_7d)??0,unit=div(s,c);
   const item={account:name,name:x.adcampaign_name,spend:s,chats:c,unit,average};
   // A campaign is judged only after it has spent twice the account's usual cost of one chat.
   if(average!==null&&s>=average*2){
    if(c===0)waste.push(item);
    else if(unit>average*1.5)costly.push(item);
   }
   const ps=n(x.prev_cost),pc=n(x.prev_chats);
   const delta=change(unit,div(ps,pc));
   if(delta!==null&&c>=MIN_CHATS&&pc>=MIN_CHATS&&Math.abs(delta)>=20)trends.push({...item,previousUnit:ps/pc,delta});
  }
 }
 const bySpend=(a,b)=>b.spend-a.spend;
 waste.sort(bySpend);costly.sort(bySpend);trends.sort((a,b)=>b.delta-a.delta);
 for(const x of waste)alerts.push({level:'high',type:'waste',account:x.account,title:x.name+': '+rm(x.spend)+' tanpa chat',detail:x.account+' · purata akaun '+rm(x.average)+'/chat'});
 for(const x of costly)alerts.push({level:'medium',type:'costly',account:x.account,title:x.name+': '+rm(x.unit)+'/chat',detail:x.account+' · purata akaun '+rm(x.average)+'/chat'});
 for(const x of trends.filter(t=>t.delta>=50))alerts.push({level:'medium',type:'trend',account:x.account,title:x.name+': kos/chat naik '+x.delta.toFixed(0)+'%',detail:rm(x.previousUnit)+' → '+rm(x.unit)});
 return {alerts,waste,costly,trends,wasteSpend:waste.reduce((t,x)=>t+x.spend,0),costlySpend:costly.reduce((t,x)=>t+x.spend,0),hasCampaignHistory:campaigns.some(x=>x.prev_cost!==undefined)};
}

export function alertMessage(result){
 if(!result.alerts.length)return null;
 const list=result.alerts.slice(0,3).map(a=>a.title).join(' · ');
 const more=result.alerts.length>3?' · +'+(result.alerts.length-3)+' lagi':'';
 return {title:'Amaran iklan: '+result.alerts.length+' perkara perlu disemak',body:(list+more).slice(0,400)};
}
