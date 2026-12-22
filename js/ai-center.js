// Pilot: derive suggestions from the owner's existing snapshot only.
const day = t => new Date(+new Date(t)+28800000).toISOString().slice(0,10);
const choices = new Map();
let sessionOwner;

export function summary(vehicles,sales,at) {
  const date=day(at), month=date.slice(0,7);
  const sold=new Set(sales.filter(s=>s.status==='sold' && s.vehicle_id &&
    s.sold_at && +new Date(s.sold_at)<=at && day(s.sold_at).startsWith(month))
    .map(s=>s.vehicle_id)).size;
  const active=vehicles.filter(v=>v.status==='available' && !v.withdrawn_at && !['sold','reserved'].includes(String(v.catalogue_status||'').toLowerCase()));
  const age=v=>v.created_at ? (Date.parse(date)-Date.parse(day(v.created_at)))/86400000 : 0;
  const old=active.filter(v=>age(v)>60).sort((a,b)=>age(b)-age(a));
  const promo=old.find(v=>v.is_published);
  const reserved=sales.filter(s=>s.status==='reserved');
  const hidden=active.filter(v=>!v.is_published);
  const tasks=[];
  function add(team,items,label){
    if(items.length) tasks.push({team,label,key:JSON.stringify([date,team,items.map(x=>x.id).sort(),label])});
  }
  add('Jualan',reserved,'Semak tarikh susulan bagi '+reserved.length+' tempahan.');
  add('Inventori',hidden,'Sahkan kesediaan '+hidden.length+' unit yang belum diterbitkan.');
  if(promo) add('Pemasaran',[promo],'Sediakan video '+[promo.make,promo.model,promo.model_year].filter(Boolean).join(' ')+' · rekod '+age(promo)+' hari. Sahkan stok dan harga dahulu.');
  return {sold,active:active.length,old:old.length,reserved:reserved.length,tasks};
}

export function mount(host,{profile,vehicles,sales,lastRefreshAt:at,dirty}){
  if(sessionOwner!==profile?.id){ choices.clear(); sessionOwner=profile?.id; }
  host.replaceChildren();
  host.shadowRoot?.replaceChildren();
  if(!profile?.id || profile.role!=='owner'||profile.enabled!==true) return;
  if(!at || !Array.isArray(vehicles)||!Array.isArray(sales)||vehicles.length>=1000||sales.length>=1000){
    host.textContent='Data belum lengkap atau mencapai had 1,000 rekod. Semak laporan asal.';
    return;
  }
  const {sold,active,old,reserved,tasks}=summary(vehicles,sales,at);
  const stale=dirty||day(at)!==day(Date.now());
  const root=host.shadowRoot||host.attachShadow({mode:'open'});
  const percent=Math.round(sold/30*1000)/10;
  const clock=new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
  root.innerHTML=`<style>
  :host{display:block;max-width:1080px;margin:auto;color:#151d29;font:15px/1.45 system-ui;text-align:left}
  *{box-sizing:border-box}
  h2,h3,p{margin:0}h2{font-size:clamp(22px,4vw,30px);letter-spacing:-.6px}
  h3{display:flex;align-items:center;justify-content:space-between;font-size:19px;flex-wrap:wrap;gap:4px}
  small{font-size:13px;color:#536172;font-weight:500}
  header{background:#151d29;color:white;border-radius:17px;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:18px;margin-top:14px}
  header p{color:#d5deea;font-size:13px}header strong{font-size:clamp(36px,7vw,48px);color:white}
  header span{color:#c8d1df;font-size:18px}
  .dial{display:grid;place-items:center;flex:none;width:clamp(74px,23vw,104px);aspect-ratio:1;border-radius:50%;background:conic-gradient(#ffcf32 var(--arc),#384553 0)}
  .dial b{background:#151d29;color:#ffcf32;display:grid;place-items:center;width:82%;height:82%;border-radius:50%;font-size:clamp(14px,4.2vw,19px)}
  main,section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  main{margin:12px 0 20px}article,aside{background:white;border:1px solid #e6eaf0;border-radius:14px}
  article{padding:12px;font-size:13px;color:#536172}article strong{display:block;color:#151d29;font-size:28px}
  article:last-child strong{color:#a64709}
  section{counter-reset:task;margin:12px 0}
  aside{counter-increment:task;padding:16px;display:flex;flex-wrap:wrap;align-content:flex-start;gap:10px;overflow-wrap:anywhere}
  aside b,aside p,output{width:100%}aside b{font-size:16px}
  aside b:before{content:counter(task,decimal-leading-zero);display:inline-block;background:#fff3c9;color:#714d00;border-radius:6px;font-size:12px;padding:4px 6px;margin-right:10px}
  aside p{color:#465366;font-size:14px}output{font-weight:600;font-size:14px}
  button{cursor:pointer;font:650 15px system-ui;min-height:44px;padding:9px;flex:1;background:#edf1f5;color:#17212c;border:none;border-radius:10px}
  button:first-of-type{background:#ffcf32}button:disabled{opacity:.5;cursor:default}
  button:focus-visible{outline:3px solid #2173ca;outline-offset:2px}
  .warning{color:#8a4208;margin-top:10px}
  @media(max-width:850px){section{grid-template-columns:1fr}}
  @media(max-width:480px){article{padding:10px 7px;font-size:12px}main{gap:6px}header{padding:15px}aside{padding:14px}}
  @media(max-width:350px){header span{font-size:14px}header{gap:5px;padding:10px}}
  </style>
  <h2>AI Command Center</h2>
  <small>Owner · ${clock.format(at)} MYT</small>
  <header>
    <div><b>Jualan bulan ini</b><br><strong>${sold}</strong><span> / 30 unit</span>
    <p>${sold>=30?'Sasaran tercapai':'Baki '+(30-sold)+' unit untuk capai sasaran'}</p></div>
    <div class="dial" style="--arc:${Math.min(percent,100)}%"><b>${percent}%</b></div>
  </header>
  <main><article>Stok aktif<strong>${active}</strong></article><article>Tempahan<strong>${reserved}</strong></article>
  <article>Stok &gt;60 hari<strong>${old}</strong></article></main>
  <h3>Keputusan Owner <small>${tasks.length} cadangan</small></h3>
  <small>Butang ujian sahaja. Tiada arahan dihantar. Keputusan dipadam apabila halaman dimuat semula.</small>
  ${stale?'<p class="warning">Data perlu dikemas kini. Muat semula halaman.</p>':''}
  <section>${tasks.length?'':'Tiada cadangan buat masa ini.'}</section>
  <small>Cadangan mengikut peraturan. Umur stok dikira dari tarikh rekod dicipta.</small>`;
  for(const task of tasks){
    const key=profile.id+task.key;
    const row=document.createElement('aside');
    root.querySelector('section').append(row);
    function draw(){
      row.replaceChildren();
      function node(tag,value){
        const e=document.createElement(tag);
        e.textContent=value;
        row.append(e);
        return e;
      }
      node('b',task.team);
      node('p',task.label);
      const status=choices.get(key);
      if(status) node('output',status);
      for(const [label,result] of status?[['Batal keputusan',null]]:[['Lulus','Diluluskan · ujian'],['Tolak','Ditolak · ujian']]){
        const button=node('button',label);
        button.type='button';
        button.disabled=!!stale;
        button.setAttribute('aria-label',label+' · '+task.team);
        button.onclick=()=>{
          if(!host.isConnected||profile.role!=='owner'||profile.enabled!==true||stale)return;
          if(result) choices.set(key,result);
          else choices.delete(key);
          draw();
          row.querySelector('button').focus();
        };
      }
    }
    draw();
  }
}
