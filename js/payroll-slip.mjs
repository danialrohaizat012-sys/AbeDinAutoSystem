import { STATUTORY, preparePayroll, getReviewedPayroll, openDayWarning } from './payroll-review.mjs?v=2';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rm = s => 'RM ' + (s/100).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
export function validateSnapshot(record,staffId,month) {
  if(!record || record.staff_id!==staffId || record.pay_month!==month+'-01' || record.calculation_version!=='hr-review-v1') throw Error('Rekod payroll tidak sepadan');
  if(record.id && (!Number.isSafeInteger(record.revision) || record.revision<1 || (record.revision===1?record.supersedes_id!==null:typeof record.supersedes_id!=='string'||!record.supersedes_id))) throw Error('Versi payroll tidak sah');
  if(!Array.isArray(record.lines) || record.lines.length<5 || record.lines.length>500) throw Error('Butiran payroll tidak sah');
  let credit=0,deduction=0;
  for(const l of record.lines) {
    if(!l || typeof l.label!=='string' || !l.label.trim() || !Number.isSafeInteger(l.amount_sen) || Math.abs(l.amount_sen)>1e10) throw Error('Baris payroll tidak sah');
    credit+=Math.max(0,l.amount_sen); deduction+=Math.max(0,-l.amount_sen);
  }
  for(const key of STATUTORY) {
    const found=record.lines.filter(l=>l.label.trim().toUpperCase()===key);
    if(found.length!==1 || found[0].amount_sen>0 || typeof found[0].detail!=='string' || !found[0].detail.trim()) throw Error('Caruman '+key+' tidak sah');
  }
  const net=credit-deduction;
  if(net<0 || credit!==record.credits_sen || deduction!==record.deductions_sen || net!==record.net_sen) throw Error('Jumlah payroll tidak sepadan');
  return record;
}
// Existing computeSlip uses shared mutable state. Serialize reads through this adapter.
let queue=Promise.resolve();
const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
export async function loadPayrollSlip({client,profile,staffId,month,computeSlip}) {
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw Error('Bulan tidak sah');
  // Fail closed on authorization/network errors: do not treat them as absent payroll.
  const record=await getReviewedPayroll(client,staffId,month);
  if(record) return {kind:'recorded',month,record:validateSnapshot(record,staffId,month)};
  const slip=await serial(()=>computeSlip(client,profile,staffId,month));
  return {kind:'estimate',month,slip};
}
export function recordHtml(record, { preview=false }={}) {
  validateSnapshot(record,record.staff_id,record.pay_month.slice(0,7));
  const rows=record.lines.map(l=>`<tr><td>${esc(l.label)}</td><td style="text-align:right;white-space:nowrap">${l.amount_sen<0?'−':''}${rm(Math.abs(l.amount_sen))}</td></tr>`).join('');
  return `<div class="sec" style="padding:12px;border:1px solid var(--line,#ddd);border-radius:12px"><b>${preview?'DRAF SEMAKAN · BELUM DISAHKAN':'REKOD GAJI DISAHKAN · BUKAN BUKTI PEMBAYARAN'}</b><p class="note">Bulan ${esc(record.pay_month.slice(0,7))}${preview?"":` · Versi ${esc(record.revision)}`}</p><div class="tw"><table style="width:100%">${rows}<tr><th>Jumlah pendapatan</th><th style="text-align:right">${rm(record.credits_sen)}</th></tr><tr><th>Jumlah potongan</th><th style="text-align:right">${rm(record.deductions_sen)}</th></tr><tr><th>Gaji bersih</th><th style="text-align:right">${rm(record.net_sen)}</th></tr></table></div><p class="note">${preview?'Pratonton sahaja. Tiada rekod disimpan.':'Amaun berdasarkan rekod bulanan yang disimpan, bukan kiraan semula.'}</p></div>`;
}
const LOGO_URL=new URL('../abe-din-logo-gold.webp',import.meta.url).href;
export const COMPANY={name:'ABE DIN AUTO',reg:'202603102643 (003842956-V)',addr:['926-D, Kampung Kenali','Kubang Kerian, 16150 Kota Bharu','Kelantan Darul Naim, Malaysia'],tel:'011-5636 6925',web:'www.abedinauto.my',tag:'Jual Beli Kereta 2nd'};
const MONTHS=['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'];
const PAYT={daily:'Harian',hourly:'Sejam',monthly:'Bulanan'};
const rmN=s=>(s/100).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
const mask=(v,keep=4)=>{v=String(v||'').trim();if(!v)return '—';const d=v.replace(/\s/g,'');return d.length<=keep?d:'•'.repeat(Math.min(6,d.length-keep))+d.slice(-keep);};
const klDate=iso=>{const d=new Date(iso);if(!Number.isFinite(d.getTime()))return '—';return d.toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});};
const dmyD=v=>{if(!v)return '—';const [y,m,d]=String(v).slice(0,10).split('-');return d&&m&&y?`${d}/${m}/${y}`:'—';};
// Amaun dalam perkataan (Bahasa Melayu)
export function wordsMs(sen){
  const S=['','satu','dua','tiga','empat','lima','enam','tujuh','lapan','sembilan'];
  const u1000=n=>{let o=[];const h=Math.floor(n/100),r=n%100;if(h)o.push(h===1?'seratus':S[h]+' ratus');if(r>=20){o.push(S[Math.floor(r/10)]+' puluh');if(r%10)o.push(S[r%10]);}else if(r>=12)o.push(S[r-10]+' belas');else if(r===11)o.push('sebelas');else if(r===10)o.push('sepuluh');else if(r)o.push(S[r]);return o.join(' ');};
  const big=n=>{if(!n)return 'kosong';const parts=[];const units=[[1e9,'bilion'],[1e6,'juta'],[1e3,'ribu']];for(const [v,w] of units){const q=Math.floor(n/v);if(q){parts.push(q===1&&w==='ribu'?'seribu':u1000(q)+' '+w);n%=v;}}if(n)parts.push(u1000(n));return parts.join(' ');};
  const r=Math.floor(Math.abs(sen)/100),c=Math.abs(sen)%100;
  const t='Ringgit Malaysia '+big(r)+(c?' dan sen '+big(c):'')+' sahaja';
  return t.charAt(0).toUpperCase()+t.slice(1);
}
export function recordPrintDocument(record,info={}) {
  validateSnapshot(record,record.staff_id,record.pay_month.slice(0,7));
  const hr=info.hr||{},pay=info.pay||{},[y,m]=record.pay_month.slice(0,7).split('-');
  const period=`${MONTHS[+m-1]} ${y}`,last=new Date(+y,+m,0).getDate();
  const slipNo=`ADA/PAY/${y}${m}/${String(hr.staff_code||record.staff_id.slice(0,4)).toUpperCase()}-${record.revision||1}`;
  const STAT=['KWSP','PERKESO','SIP','PCB'];
  const isStat=l=>STAT.includes(l.label.trim().toUpperCase());
  const earn=record.lines.filter(l=>l.amount_sen>0||(!isStat(l)&&l.amount_sen===0));
  const ded=record.lines.filter(l=>l.amount_sen<0&&!isStat(l));
  const stat=STAT.map(k=>record.lines.find(l=>l.label.trim().toUpperCase()===k)).filter(Boolean);
  const statName={KWSP:'KWSP (EPF) · pekerja',PERKESO:'PERKESO (SOCSO) · pekerja',SIP:'SIP / EIS · pekerja',PCB:'PCB / Cukai bulanan'};
  const row=(l,lbl)=>`<tr><td><b>${esc(lbl||l.label)}</b>${l.detail&&!isStat(l)?`<small>${esc(l.detail)}</small>`:''}${isStat(l)&&l.detail?`<small>Rujukan: ${esc(l.detail)}</small>`:''}</td><td class="n">${rmN(Math.abs(l.amount_sen))}</td></tr>`;
  const info2=[['Nama pekerja',info.name],['Staff ID',hr.staff_code],['No. kad pengenalan',hr.ic_no?mask(hr.ic_no,4):''],['Jawatan',hr.position],['Jabatan',hr.department],['Tarikh mula kerja',hr.join_date?dmyD(hr.join_date):''],['Jenis gaji',PAYT[pay.pay_type]],['Bank',hr.bank_name],['No. akaun bank',hr.bank_account?mask(hr.bank_account,4):''],['No. KWSP',hr.epf_no],['No. PERKESO',hr.socso_no],['No. cukai',hr.tax_no?mask(hr.tax_no,4):'']];
  const grid=info2.map(([k,v])=>`<div><span>${k}</span><b>${esc(v||'—')}</b></div>`).join('');
  const css=`@page{size:A4;margin:9mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#e9e7e1;font:12.5px/1.45 "Helvetica Neue",Arial,sans-serif;color:#141414}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;justify-content:center;padding:10px;background:#111}.bar button{font:600 14px Arial;border:0;border-radius:10px;padding:11px 20px;background:linear-gradient(120deg,#ffe58a,#e8b923);color:#111;cursor:pointer}.bar button.s{background:#2a2a2a;color:#eee}
.page{width:210mm;min-height:297mm;margin:16px auto;background:#fff;box-shadow:0 10px 40px #0003;display:flex;flex-direction:column;position:relative;overflow:hidden}
.hd{background:#0d0d0d;color:#fff;padding:22px 28px 18px;display:grid;grid-template-columns:1.15fr 1fr;gap:18px;align-items:center;position:relative}
.hd:after{content:"";position:absolute;left:0;right:0;bottom:0;height:5px;background:linear-gradient(90deg,#8a6a12,#f5d061,#fff3b8,#e2b52c,#8a6a12)}
.hd img{width:100%;max-width:300px;display:block}
.co{font-size:10.5px;color:#d6d0bf;line-height:1.55;margin-top:8px}.co b{color:#f5d061;font-size:11.5px;letter-spacing:.06em}
.ttl{text-align:right}.ttl .k{font-size:10px;letter-spacing:.32em;color:#f5d061;font-weight:700}.ttl h1{margin:2px 0 4px;font:800 30px/1.05 Georgia,"Times New Roman",serif;letter-spacing:.04em;color:#fff}.ttl .p{display:inline-block;margin-top:2px;padding:5px 12px;border:1px solid #f5d06180;border-radius:30px;color:#ffe9a3;font-weight:700;font-size:13px}
.meta{margin-top:10px;display:grid;grid-template-columns:auto auto;justify-content:end;gap:2px 12px;font-size:10.5px;color:#cfc9b8}.meta b{color:#fff;text-align:right;font-weight:600}
.body{padding:20px 28px 14px;flex:1;display:flex;flex-direction:column;gap:16px}
.status{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 14px;border-radius:10px;background:#f2fbf5;border:1px solid #bfe7cd;color:#11643a;font-weight:700;font-size:11.5px}.status span:last-child{font-weight:500;color:#3c6b51}
.sec h3{margin:0 0 8px;font-size:10.5px;letter-spacing:.2em;color:#9a7414;text-transform:uppercase;display:flex;align-items:center;gap:8px}.sec h3:after{content:"";flex:1;height:1px;background:#e7dcc0}
.emp{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #e6e1d4;border-radius:12px;overflow:hidden}.emp div{padding:8px 12px;border-right:1px solid #eee9dc;border-bottom:1px solid #eee9dc;min-width:0}.emp div:nth-child(3n){border-right:0}.emp div:nth-last-child(-n+3){border-bottom:0}.emp span{display:block;font-size:9.5px;color:#8b8577;text-transform:uppercase;letter-spacing:.08em}.emp b{display:block;font-size:12.5px;overflow-wrap:anywhere}
.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
table{width:100%;border-collapse:collapse}.tb{border:1px solid #e6e1d4;border-radius:12px;overflow:hidden}
.tb th{background:#141414;color:#f5d061;font-size:10px;letter-spacing:.16em;text-align:left;padding:9px 12px}.tb th.n{text-align:right}
.tb td{padding:8px 12px;border-top:1px solid #f0ece2;vertical-align:top}.tb td small{display:block;color:#8b8577;font-size:10px;margin-top:1px}.tb td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:600}
.tb tr.sub td{background:#faf6ea;font-size:9.5px;letter-spacing:.14em;color:#9a7414;font-weight:700;text-transform:uppercase;padding:6px 12px}
.tb tfoot td{background:#f6f2e6;font-weight:800;border-top:2px solid #e2d6b4}.tb.ded tfoot td.n{color:#b42318}
.net{display:grid;grid-template-columns:1fr auto;gap:16px;align-items:center;padding:16px 22px;border-radius:14px;background:linear-gradient(135deg,#0d0d0d,#232019);color:#fff;position:relative;overflow:hidden}
.net:before{content:"";position:absolute;inset:0;border:1.5px solid #f5d061;border-radius:14px;opacity:.6}.net .l small{display:block;font-size:10px;letter-spacing:.28em;color:#f5d061;font-weight:700}.net .l p{margin:5px 0 0;font-size:11.5px;color:#d9d3c2;font-style:italic}
.net .v{font:800 32px/1 Georgia,serif;color:#ffe08a;letter-spacing:.01em;white-space:nowrap}.net .v span{font-size:15px;color:#f5d061;margin-right:4px}
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.sum div{border:1px solid #e6e1d4;border-radius:12px;padding:10px 12px}.sum span{display:block;font-size:9.5px;letter-spacing:.12em;color:#8b8577;text-transform:uppercase}.sum b{font-size:16px;font-variant-numeric:tabular-nums}.sum .r b{color:#b42318}.sum .g b{color:#11643a}
.notes{font-size:10.5px;color:#5b574c;border-left:3px solid #e2b52c;padding:6px 12px;background:#fcfaf3;border-radius:0 10px 10px 0}.notes p{margin:2px 0}
.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin:2px 0 4px}.sign .sg{display:grid;gap:4px;text-align:center}.sign .si{height:62px;display:flex;align-items:flex-end;justify-content:center;border-bottom:1px solid #b9b2a0;padding-bottom:3px}.sign .si img{max-height:58px;max-width:100%;object-fit:contain}.sign .si em{font-size:9.5px;color:#b8b09a;font-style:normal;margin-bottom:4px}.sign .sg span{font-size:10px;color:#6d685c;line-height:1.35}.sign .sg span b{color:#141414}.sign .sg span i{display:block;font-style:normal;font-size:9px;color:#9a7414}.sign .sg.on .si{border-bottom-color:#9a7414}
.ft{margin-top:auto;padding:30px 28px 14px;display:flex;justify-content:space-between;gap:12px;font-size:9.5px;color:#8b8577;border-top:1px solid #eee9dc}
.wm{position:absolute;right:-40px;bottom:80px;width:360px;opacity:.05;pointer-events:none}
@media screen and (max-width:820px){.page{width:auto;min-height:0;margin:0}.hd{grid-template-columns:1fr}.ttl{text-align:left}.meta{justify-content:start}.meta b{text-align:left}.emp{grid-template-columns:1fr 1fr}.emp div{border-right:1px solid #eee9dc!important;border-bottom:1px solid #eee9dc!important}.two,.sum{grid-template-columns:1fr}.sign{grid-template-columns:1fr;gap:18px}}
@media print{body{background:#fff;font-size:11px}.bar{display:none}.page{margin:0;width:auto;min-height:0;box-shadow:none}.hd{padding:14px 20px 12px}.hd img{max-width:230px}.ttl h1{font-size:25px}.body{padding:12px 20px 6px;gap:10px}.emp div{padding:5px 10px}.emp b{font-size:11.5px}.tb th{padding:6px 10px}.tb td{padding:5px 10px}.net{padding:11px 18px}.net .v{font-size:26px}.sign .si{height:52px}.sign .si img{max-height:48px}.ft{padding:8px 20px 4px}.wm{width:260px;bottom:40px}}`;
  const eRows=earn.map(l=>row(l)).join('')||'<tr><td colspan="2">—</td></tr>';
  const dRows=(ded.length?`<tr class="sub"><td colspan="2">Potongan lain</td></tr>${ded.map(l=>row(l)).join('')}`:'')+`<tr class="sub"><td colspan="2">Caruman statutori</td></tr>${stat.map(l=>row(l,statName[l.label.trim().toUpperCase()])).join('')}`;
  const manual=record.lines.some(l=>/manual/i.test(l.label));
  const sigs=info.signatures||{},sigOk=v=>typeof v==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v)?v:'';
  const sbox=(role,title,fallback)=>{const g=sigs[role],src=g&&sigOk(g.image);return `<div class="sg${src?' on':''}"><div class="si">${src?`<img src="${src}" alt="Tandatangan ${esc(title)}">`:'<em>Belum ditandatangani</em>'}</div><span>${esc(title)}<br><b>${esc(g?.signer_name||fallback)}</b>${g?.signed_at?`<i>${esc(klDate(g.signed_at))}</i>`:''}</span></div>`;};
  const signBlock=`<div class="sign">${sbox('hr','Disediakan / disemak oleh HR','HR')}${sbox('owner','Diluluskan oleh ABE DIN AUTO','Owner')}${sbox('staff','Diterima oleh pekerja',info.name||'Pekerja')}</div>`;
  return `<!doctype html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Slip Gaji ${esc(period)} · ${esc(info.name||'')}</title><style>${css}</style></head><body>
<div class="bar"><button onclick="window.print()">🖨 Cetak / Simpan PDF</button><button class="s" onclick="window.close()">Tutup</button></div>
<main class="page"><img class="wm" src="${LOGO_URL}" alt="">
<header class="hd"><div><img src="${LOGO_URL}" alt="Abe Din Auto"><div class="co"><b>${COMPANY.name}</b> · No. Pendaftaran ${COMPANY.reg}<br>${COMPANY.addr.join(', ')}<br>Tel / WhatsApp ${COMPANY.tel} · ${COMPANY.web}</div></div>
<div class="ttl"><div class="k">DOKUMEN SULIT</div><h1>SLIP GAJI</h1><span class="p">${esc(period)}</span><div class="meta"><span>No. slip</span><b>${esc(slipNo)}</b><span>Tempoh gaji</span><b>01/${m}/${y} – ${last}/${m}/${y}</b><span>Versi rekod</span><b>${esc(record.revision||1)}${manual?' · Gaji manual':''}</b><span>Tarikh disahkan</span><b>${esc(klDate(record.recorded_at))}</b></div></div></header>
<section class="body">
<div class="status"><span>✔ REKOD GAJI DISAHKAN OLEH OWNER</span><span>Disemak HR · ${esc(record.review_reference||'Semakan HR')}</span></div>
<div class="sec"><h3>Maklumat Pekerja</h3><div class="emp">${grid}</div></div>
<div class="two">
<div class="sec"><h3>Pendapatan</h3><table class="tb"><thead><tr><th>Perkara</th><th class="n">RM</th></tr></thead><tbody>${eRows}</tbody><tfoot><tr><td>Jumlah pendapatan kasar</td><td class="n">${rmN(record.credits_sen)}</td></tr></tfoot></table></div>
<div class="sec"><h3>Potongan</h3><table class="tb ded"><thead><tr><th>Perkara</th><th class="n">RM</th></tr></thead><tbody>${dRows}</tbody><tfoot><tr><td>Jumlah potongan</td><td class="n">${rmN(record.deductions_sen)}</td></tr></tfoot></table></div>
</div>
<div class="net"><div class="l"><small>GAJI BERSIH DIBAYAR</small><p>${esc(wordsMs(record.net_sen))}</p></div><div class="v"><span>RM</span>${rmN(record.net_sen)}</div></div>

<div class="notes"><p><b>Nota:</b> Slip ini dijana daripada rekod gaji yang telah disahkan dalam sistem ABE DIN AUTO. Amaun adalah berdasarkan rekod bulanan yang disimpan, bukan kiraan semula.${record.correction_reason?` Pembetulan: ${esc(record.correction_reason)}.`:''}</p><p>Sila semak slip ini dan maklumkan sebarang percanggahan kepada HR dalam tempoh 7 hari.</p></div>
${signBlock}
</section>
<footer class="ft"><span>Dokumen janaan komputer · Rekod ${esc(String(record.id||'').slice(0,8).toUpperCase())} · Bukan bukti pembayaran</span><span>${COMPANY.name} · ${COMPANY.tag}</span></footer>
</main>
<script>(function(){var im=document.images,n=0,go=function(){setTimeout(function(){window.print()},250)};if(!im.length)return go();for(var i=0;i<im.length;i++){if(im[i].complete){if(++n===im.length)go()}else{im[i].onload=im[i].onerror=function(){if(++n===im.length)go()}}}})();</script>
</body></html>`;
}
export function printRecordedPayroll(record,info,openWindow=()=>window.open('','_blank')) {
  const w=openWindow(); if(!w) return false;
  w.opener=null; w.document.open(); w.document.write(recordPrintDocument(record,info)); w.document.close(); w.focus(); return true;
}

// Explicit Owner preview; no write on form submission. A separate handoff action follows.
export function reviewFormHtml(slip){const blocked=openDayWarning(slip);if(blocked)return `<p class="warn" role="alert">${esc(blocked)}</p>`;return `<form data-payroll-review class="sec" style="margin-top:10px"><h4>Semakan HR · Pratonton</h4><p class="note">Masukkan amaun potongan pekerja daripada rujukan rasmi. RM0 juga memerlukan rujukan. Jangan masukkan IC, nombor akaun atau maklumat sulit dalam rujukan.</p>${STATUTORY.map(k=>`<div style="display:grid;grid-template-columns:minmax(85px,1fr) 1fr;gap:6px;margin:8px 0"><label>${k} (RM)<input class="field" name="${k}_amount" type="number" min="0" step="0.01" required style="width:100%"></label><label>Rujukan<input class="field" name="${k}_ref" required maxlength="200" style="width:100%"></label></div>`).join('')}<label><input type="checkbox" name="attendance" required> Kehadiran, cuti dan OT disemak</label><br><label><input type="checkbox" name="deductions" required> Potongan disemak dan dibenarkan</label><br><label><input type="checkbox" name="statutory" required> Caruman dan PCB disemak</label><br><label>Rujukan semakan<input class="field" name="reference" required maxlength="200" style="width:100%"></label><button class="btn pri" type="submit">Pratonton rekod gaji</button><div data-review-output aria-live="polite"></div></form>`;}
export function prepareFromForm({staffId,month,slip,formData}) {
  const get=k=>formData.get(k);
  const statutory=Object.fromEntries(STATUTORY.map(k=>{const raw=get(k+'_amount');if(raw==null || String(raw).trim()==='') throw Error('Isi amaun '+k);return [k,{amount:Number(raw),reference:get(k+'_ref')}];}));
  return preparePayroll({staffId,month,slip,statutory,review:{attendance:get('attendance')==='on',deductions:get('deductions')==='on',statutory:get('statutory')==='on',reference:get('reference')}});
}
export function bindReviewForm(host,{staffId,month,slip,onPreview}) {
  const f=host.querySelector('[data-payroll-review]');if(!f)return;
  f.onsubmit=async e=>{e.preventDefault();const out=f.querySelector('[data-review-output]');const inner=document.createElement('div');out.replaceChildren(inner);try{const p=prepareFromForm({staffId,month,slip,formData:new FormData(f)});inner.innerHTML=recordHtml(p,{preview:true});if(onPreview)await onPreview(inner,p);}catch(err){inner.textContent=err.message||String(err);}};
  f.oninput=e=>{if(!e.target.closest('[data-review-output]'))f.querySelector('[data-review-output]').textContent='';};
}
