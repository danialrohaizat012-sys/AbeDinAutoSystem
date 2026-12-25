import {DISCOVERY,REGIONS,TOPICS,STATUS,searchUrl,normalizeGroupUrl,normalizeDriveUrl,normalizePostUrl,malaysiaDay,malaysiaInput,parseMalaysiaInput,generateCaption,validateCaption,allowedGroup,displayStatus,duplicateReason} from './group-posting-core.mjs';
const $=id=>document.getElementById(id);
const ele=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,fn,cls)=>{const e=ele('button',text,cls);e.type='button';e.addEventListener('click',fn);return e};
const link=(text,url,cls='button')=>{const e=ele('a',text,cls);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e};
const option=(value,label)=>{const e=ele('option',label);e.value=value;return e};
const localTime=d=>new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'}).format(new Date(d));
const msgError=e=>e?.message||String(e);
const setOptions=(id,values)=>$(id).replaceChildren(...values.map(([k,v])=>option(k,v)));
const safeGroupLink=u=>{try{return normalizeGroupUrl(u)}catch{return null}};
const safeMediaLink=u=>{try{return normalizeDriveUrl(u)}catch{return null}};
const safePostLink=(u,g)=>{try{return normalizePostUrl(u,g)}catch{return null}};
function hideWorkspace(text){$('workspace').hidden=true;$('auth-state').hidden=false;$('auth-state').replaceChildren(ele('h2',text),link('Kembali ke Dashboard','/admin/'))}
export async function mountGroupPosting(client){
 let groups=[],posts=[],variant=0,user=null,ready=false,inFlight=false;
 const message=(t,err=false)=>{$('message').textContent=t;$('message').className=err?'error':''};
 const empty=(s)=>ele('div',s,'empty');
 const findGroup=id=>groups.find(g=>g.id===id);
 const switchTab=name=>{for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-selected',String(b.dataset.tab===name));for(const k of ['queue','groups','discovery'])$(k+'-view').hidden=k!==name};
 const busy=async(form,errorId,fn)=>{if(inFlight)return;inFlight=true;const submit=form.querySelector('[type=submit]');submit.disabled=true;$(errorId).textContent='';try{await fn()}catch(e){$(errorId).textContent=msgError(e)}finally{inFlight=false;submit.disabled=false}};
 const copy=async(t)=>{try{await navigator.clipboard.writeText(t);message('Caption disalin. Tampal di Facebook.')}catch{const ta=ele('textarea');ta.value=t;document.body.append(ta);ta.select();const ok=document.execCommand('copy');ta.remove();message(ok?'Caption disalin.':'Tidak dapat salin. Salin teks secara manual.',!ok)}};
 function statusDialog(p){
  $('status-form').reset();$('status-error').textContent='';$('status-id').value=p.id;
  const valid=p.status==='scheduled'?(+new Date(p.scheduled_at)<=Date.now()?['submitted','published','rejected','cancelled']:['cancelled']):p.status==='submitted'?['published','rejected','cancelled']:[];
  if(!valid.length)return;
  setOptions('status-select',valid.map(x=>[x,STATUS[x]]));
  $('status-title').textContent='Rekod posting · '+(findGroup(p.group_id)?.name||'Group');
  updateStatusLink();
  $('status-dialog').showModal();
 }
 function updateStatusLink(){const yes=$('status-select').value==='published';$('link-label').hidden=!yes;$('status-link').required=yes}
 function render(){
  const today=malaysiaDay();
  const counts=[['Group disahkan',groups.filter(allowedGroup).length],['Sedia untuk post',posts.filter(p=>p.status==='scheduled'&&+new Date(p.scheduled_at)<=Date.now()).length],['Jadual hari ini',posts.filter(p=>malaysiaDay(p.scheduled_at)===today&&!['cancelled','rejected'].includes(p.status)).length],['Disahkan terbit',posts.filter(p=>p.status==='published').length]];
  $('stats').replaceChildren(...counts.map(([k,v])=>{const d=ele('div',null,'stat');d.append(ele('span',k),ele('b',String(v)));return d}));
  const filter=$('filter').value;const visible=posts.filter(p=>filter==='all'||p.status===filter);
  $('queue-list').replaceChildren(...(visible.length?visible.map(p=>{
   const g=findGroup(p.group_id),box=ele('article',null,'entry'),h=ele('div',null,'entry-head'),s=displayStatus(p),due=s==='Sedia untuk post';
   h.append(ele('h3',g?.name||'Group tidak dijumpai'),ele('span',s,'pill '+(due?'due':p.status==='published'?'good':p.status==='rejected'?'bad':'')));
   box.append(h,ele('p',localTime(p.scheduled_at)+' · '+(g?.region||'Malaysia'),'meta'),ele('div',p.caption,'caption'));
   if(p.status_note)box.append(ele('p',p.status_note,'meta'));
   const actions=ele('div',null,'entry-actions'),url=safeGroupLink(g?.group_url),media=safeMediaLink(p.asset_url),posted=safePostLink(p.post_url,g?.group_url);
   if(p.status==='scheduled'&&due&&allowedGroup(g)){
    actions.append(button('Salin caption',()=>copy(p.caption),'primary'));if(url)actions.append(link('Buka Facebook Group ↗',url));if(media)actions.append(link('Buka bahan Drive ↗',media));
   }else if(p.status==='scheduled'&&due&&!allowedGroup(g))box.append(ele('p','Group tidak aktif atau peraturan belum disahkan. Jangan post sebelum sahkan semula.','meta'));
   else if(p.status==='scheduled'&&media)actions.append(link('Semak bahan Drive ↗',media));
   if(posted)actions.append(link('Lihat posting ↗',posted));
   if(p.status==='scheduled'||p.status==='submitted')actions.append(button(p.status==='scheduled'&&!due?'Batal jadual':'Rekod status',()=>statusDialog(p)));
   box.append(actions);return box
  }):[empty('Belum ada posting dalam senarai ini.')]));
  $('group-list').replaceChildren(...(groups.length?groups.map(g=>{
   const box=ele('article',null,'entry'),h=ele('div',null,'entry-head');
   h.append(ele('h3',g.name),ele('span',allowedGroup(g)?'Disahkan':g.active?'Belum disahkan':'Tidak aktif','pill '+(allowedGroup(g)?'good':'')));
   box.append(h,ele('p',g.region,'meta'));
   if(g.rules_note)box.append(ele('p',g.rules_note,'meta'));
   const actions=ele('div',null,'entry-actions'),url=safeGroupLink(g.group_url);if(url)actions.append(link('Buka group ↗',url));actions.append(button('Edit',()=>openGroup(g)),button(g.active?'Nyahaktifkan':'Aktifkan semula',async()=>{
    try{const active=!g.active;const {error}=await client.from('marketing_fb_groups').update({active,allows_promotional_posts:false,rules_verified_at:null}).eq('id',g.id).select('id').single();if(error)throw error;await load();message(active?'Group aktif. Sahkan peraturannya semula.':'Group dinyahaktifkan.')}catch(e){message(msgError(e),true)}
   }));box.append(actions);return box
  }):[empty('Belum ada group. Cari group di tab Cari group, kemudian masukkan pautan sebenar.')]));
  $('new-post').disabled=!groups.some(allowedGroup);
 }
 async function load(){
  if(!ready)return;
  const [g,p]=await Promise.all([client.from('marketing_fb_groups').select('id,name,group_url,region,rules_note,active,allows_promotional_posts,rules_verified_at').order('name'),client.from('marketing_fb_queue').select('id,group_id,caption,asset_url,scheduled_at,status,status_note,post_url,submitted_at,published_at').order('scheduled_at',{ascending:false}).limit(1500)]);
  if(g.error||p.error)throw g.error||p.error;
  groups=g.data||[];posts=p.data||[];render();
 }
 function openGroup(g=null){
  $('group-form').reset();$('group-error').textContent='';$('group-id').value=g?.id||'';$('group-title').textContent=g?'Edit group':'Tambah group';
  $('group-name').value=g?.name||'';$('group-url').value=g?.group_url||'';$('group-region').value=g?.region||REGIONS[0];$('group-rules').value=g?.rules_note||'';$('group-verified').checked=!!(g?.active&&g?.allows_promotional_posts&&g?.rules_verified_at);
  // Preserve group identity after existing records have been attached.
  $('group-url').readOnly=!!g;$('group-dialog').showModal();
 }
 function openPost(){
  const allowed=groups.filter(allowedGroup);if(!allowed.length){switchTab('groups');message('Tambah dan sahkan group dahulu.',true);return}
  $('post-form').reset();$('post-error').textContent='';setOptions('post-group',allowed.map(g=>[g.id,g.name+' · '+g.region]));
  $('post-time').value=malaysiaInput(Date.now()+60*60*1000);$('post-time').min=malaysiaInput(Date.now()+60000);variant=0;
  $('post-topic').value='katalog';$('post-caption').value=generateCaption('katalog',0);showRules();$('post-dialog').showModal();
 }
 function showRules(){const g=findGroup($('post-group').value);$('post-rules').textContent=g?.rules_note?'Peraturan: '+g.rules_note:'Tiada catatan khusus. Semak group sebelum menjadualkan.'}
 for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>switchTab(b.dataset.tab));
 for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>$(b.dataset.close).close());
 setOptions('group-region',REGIONS.map(r=>[r,r]));setOptions('post-topic',Object.entries(TOPICS).map(([k,v])=>[k,v.label]));
 $('discovery-list').replaceChildren(...DISCOVERY.map(([region,queries])=>{const sec=ele('div',null,'region');sec.append(ele('h3',region),...queries.map(q=>link(q+' ↗',searchUrl(q),'search-link')));return sec}));
 $('new-group').addEventListener('click',()=>openGroup());$('new-post').addEventListener('click',openPost);
 $('post-topic').addEventListener('change',()=>{variant=0;$('post-caption').value=generateCaption($('post-topic').value,variant)});
 $('generate').addEventListener('click',()=>{$('post-caption').value=generateCaption($('post-topic').value,++variant)});
 $('post-group').addEventListener('change',showRules);$('filter').addEventListener('change',render);
 $('refresh').addEventListener('click',async()=>{try{await load();message('Jadual dikemas kini.')}catch(e){message(msgError(e),true)}});
 $('status-select').addEventListener('change',updateStatusLink);
 $('group-form').addEventListener('submit',e=>{e.preventDefault();void busy(e.currentTarget,'group-error',async()=>{
   const id=$('group-id').value,g=findGroup(id),verified=$('group-verified').checked,name=$('group-name').value.trim(),group_url=normalizeGroupUrl($('group-url').value);
   if(!name)throw new Error('Nama group diperlukan.');if(groups.some(x=>x.group_url===group_url&&x.id!==id))throw new Error('Group ini sudah disimpan.');
   const record={name,group_url,region:$('group-region').value,rules_note:$('group-rules').value.trim(),allows_promotional_posts:verified,rules_verified_at:verified?new Date().toISOString():null,active:g?.active??true};
   let result;if(id){delete record.group_url;result=await client.from('marketing_fb_groups').update(record).eq('id',id).select('id').single()}else result=await client.from('marketing_fb_groups').insert(record).select('id').single();
   if(result.error)throw result.error;$('group-dialog').close();try{await load();message('Group disimpan.')}catch(e){message('Group disimpan, tetapi gagal membaca semula senarai: '+msgError(e),true)}
 })});
 $('post-form').addEventListener('submit',e=>{e.preventDefault();void busy(e.currentTarget,'post-error',async()=>{
  const g=findGroup($('post-group').value);if(!allowedGroup(g))throw new Error('Group belum disahkan.');
  const scheduled_at=parseMalaysiaInput($('post-time').value),caption=validateCaption($('post-caption').value),asset_url=normalizeDriveUrl($('post-media').value);
  if(!$('post-approved').checked)throw new Error('Sahkan kandungan dan peraturan group dahulu.');
  const duplicate=duplicateReason(posts,g.id,scheduled_at,caption);if(duplicate)throw new Error(duplicate);
  const {error}=await client.from('marketing_fb_queue').insert({group_id:g.id,scheduled_at,caption,asset_url,topic:$('post-topic').value,owner_confirmed:true}).select('id').single();
  if(error)throw error;$('post-dialog').close();switchTab('queue');try{await load();message('Jadual disimpan. Penerbitan ke Facebook masih perlu dilakukan secara manual.')}catch(e){message('Jadual disimpan, tetapi gagal membaca semula: '+msgError(e),true)}
 })});
 $('status-form').addEventListener('submit',e=>{e.preventDefault();void busy(e.currentTarget,'status-error',async()=>{
  const p=posts.find(x=>x.id===$('status-id').value),status=$('status-select').value,g=findGroup(p?.group_id);
  if(!p||!$('status-confirm').checked)throw new Error('Sahkan status sebenar.');
  const due=+new Date(p.scheduled_at)<=Date.now();
  if(!((p.status==='scheduled'&&((due&&['submitted','published','rejected'].includes(status))||status==='cancelled'))||(p.status==='submitted'&&['published','rejected','cancelled'].includes(status))))throw new Error('Peralihan status ini tidak dibenarkan.');
  if(p.status==='scheduled'&&!allowedGroup(g)&&status!=='cancelled')throw new Error('Group perlu disahkan semula dahulu.');
  const post_url=status==='published'?normalizePostUrl($('status-link').value,g?.group_url):null;
  const {error}=await client.from('marketing_fb_queue').update({status,post_url,status_note:$('status-note').value.trim()}).eq('id',p.id).eq('status',p.status).select('id').single();
  if(error)throw error;$('status-dialog').close();try{await load();message('Rekod dikemas kini.')}catch(e){message('Status disimpan, tetapi gagal membaca semula: '+msgError(e),true)}
 })});
 try{
  const a=await client.auth.getUser();user=a.data?.user;if(a.error||!user){hideWorkspace('Sila log masuk melalui dashboard');return}
  const {data:p,error}=await client.from('profiles').select('id,full_name,role,enabled').eq('id',user.id).maybeSingle();
  if(error||p?.role!=='owner'||p.enabled!==true){hideWorkspace('Akses owner diperlukan');return}
  ready=true;await load();$('account').textContent=(p.full_name||'Owner')+' · Owner';$('auth-state').hidden=true;$('workspace').hidden=false;
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session){ready=false;groups=[];posts=[];hideWorkspace('Sesi tamat. Sila log masuk semula.')}});
  // Update due labels without any automatic network requests.
  setInterval(()=>{if(ready&&!document.hidden)render()},30000);
 }catch(e){hideWorkspace('Modul belum tersedia. Semak migrasi database.');$('auth-state').append(ele('p',msgError(e),'subtle'))}
}
