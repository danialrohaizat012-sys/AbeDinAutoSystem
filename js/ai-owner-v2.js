const day=t=>new Date(+new Date(t)+28800000).toISOString().slice(0,10);
const money=n=>new Intl.NumberFormat('ms-MY',{currency:'MYR',style:'currency'}).format(n);
const table='ai_owner_decisions_v2';
export async function hashTask(date,team,key){
 const bytes=new TextEncoder().encode(JSON.stringify([date,team,key]));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export function plan(vehicles,at,leadCount,finance){
 const date=day(at), tasks=[];
 const old=vehicles.filter(v=>v.status==='available'&&!v.withdrawn_at&&
   !['sold','reserved'].includes(String(v.catalogue_status||'').toLowerCase())&&Number.isFinite(Date.parse(v.created_at)))
 .map(v=>({v,age:(Date.parse(date)-Date.parse(day(v.created_at)))/86400000}))
 .filter(x=>x.age>60).sort((a,b)=>b.age-a.age);
 const candidates=old.map(({v,age})=>{
   const name=[v.make,v.model,v.model_year].filter(Boolean).join(' ');
   const draft=v.is_published?'Nak tengok '+name+' dari dekat? Kami tunjuk ruang kabin dan keadaan tayar. Mesej kami untuk tempah sesi pandu uji.':'';
   return {id:v.id,name,age,draft,ref:v.vehicle_id||''};
 });
 if(Number.isInteger(leadCount)&&leadCount>0)tasks.push({team:'TikTok',label:'Semak '+leadCount+' rekod tanpa staf dan tanda susulan. Pastikan sejarah WhatsApp disemak dahulu.',key:String(leadCount)});
 if(finance&&finance.net<finance.target)tasks.push({team:'Kewangan',label:'Baki sasaran untung '+money(finance.target-finance.net)+'. Semak modal dan kos yang belum direkod.',key:[finance.target,finance.net]});
 return {candidates,tasks};
}

export async function enhance({root,host,vehicles,at,tasks,client,profile,active,finance,stale}){
 if(!active()||!profile.id||profile.role!=='owner'||profile.enabled!==true||!host.isConnected)return;
 const section=root.querySelector('section');
 const add=(parent,tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;parent.append(e);return e};
 const panel=document.createElement('article');panel.className='reviews';
 section.before(panel);
 const message=add(panel,'p','Memuatkan semakan Owner…');
 const canUse=()=>active()&&host.isConnected&&section.isConnected;
 const fresh=()=>canUse()&&!stale&&day(Date.now())===day(at);
 const [leads,history,amounts]=await Promise.allSettled([
   client.rpc('ai_owner_tt_v2'),
   client.from(table).select('id,created_at,subject,task_label,choice,task_hash').order('id',{ascending:false}).limit(100),
   Promise.resolve().then(()=>typeof finance==='function'?finance():finance)
 ]);
 finance=amounts.value||null;
 if(!canUse())return;
 const n=leads.value?.error?null:leads.value?.data;
 const records=history.value?.error?null:history.value?.data;
 const {candidates,tasks:extra}=plan(vehicles,at,n,finance);
 message.textContent='TikTok hari ini · '+(Number.isInteger(n)?n+' rekod perlu semakan':'Data tidak tersedia');
 const link=add(panel,'a','Buka lead TikTok');link.href='/tiktok-leads.html';
 add(panel,'p',finance?'Anggaran untung bersih bulan ini '+money(finance.net)+' daripada sasaran peranti '+money(finance.target):'Untung belum disahkan. Semak modal, harga jual dan laporan Sasaran.');
 const details=add(panel,'details','');
 add(details,'summary','Semak '+candidates.length+' unit melebihi 60 hari dan draf promosi');
 for(const c of candidates){
   add(details,'b',[c.ref,c.name,c.age+' hari'].filter(Boolean).join(' · '));
   add(details,'p',c.draft||'Belum diterbitkan. Semak ketersediaan dahulu.');
 }
 const log=add(panel,'details','');
 add(log,'summary','Sejarah keputusan saya · 100 rekod terkini');
 const list=add(log,'ol','');
 function event(r){
   const li=document.createElement('li');
   li.textContent=new Date(r.created_at).toLocaleString('ms-MY',{timeZone:'Asia/Kuala_Lumpur'})+' · '+r.subject+' · '+r.choice+' — '+r.task_label;
   return li;
 }
 if(!Array.isArray(records)){add(panel,'p','Rekod keputusan tidak tersedia. Butang dinyahaktifkan.');return}
 if(!records.length)add(list,'li','Belum ada keputusan.');
 for(const r of records)list.append(event(r));
 const queue=[...extra,...tasks];
 root.querySelector('h3 small').textContent=queue.length+' cadangan';
 section.replaceChildren();
 if(!queue.length)add(section,'p','Tiada cadangan buat masa ini.');
 for(const task of queue){
   const digest=await hashTask(day(at),task.team,[task.key,task.label]);
   if(!canUse())return;
   let last=records.find(r=>r.task_hash===digest);
   if(!last&&records.length===100){
     const result=await client.from(table).select("id,choice").eq("task_hash",digest).order("id",{ascending:false}).limit(1);
     if(!canUse())return;
     if(result.error)throw Error("Sejarah tidak tersedia");
     last=result.data[0];
   }
   const row=add(section,'aside','');
   add(row,'b',task.team);
   add(row,'p',task.label);
   const status=add(row,'output','');
   function draw(){
     row.querySelectorAll('button').forEach(b=>b.remove());
     const done=last&&last.choice!=='Batal';
     status.textContent=done?(last.choice==='Lulus'?'Diluluskan':'Ditolak'):'Menunggu keputusan';
     for(const choice of done?['Batal']:['Lulus','Tolak']){
       const b=add(row,'button',choice);b.type='button';b.disabled=!fresh();
       b.setAttribute('aria-label',choice+' · '+task.team);
       b.onclick=async()=>{
         if(b.disabled)return;
         if(!fresh()){status.textContent='Data lama. Muat semula dahulu.';return;}
         row.querySelectorAll('button').forEach(x=>x.disabled=true);
         try{
           const {data,error}=await client.from(table).insert({subject:task.team,task_label:task.label,choice,task_hash:digest,previous_id:last?.id||0})
             .select('id,created_at,subject,task_label,choice,task_hash').single();
           if(!canUse())return;
           if(error||!data||data.choice!==choice||data.task_hash!==digest)throw Error();
           if(!records.length&&list.children.length===1&&list.children[0].textContent==='Belum ada keputusan.')list.replaceChildren();
           last=data;list.prepend(event(data));if(list.children.length>100)list.lastChild.remove();draw();
         }catch{status.textContent='Keputusan belum disahkan. Muat semula sebelum mencuba lagi.'}
       };
     }
   }
   draw();
 }
}
