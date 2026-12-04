export const templates = Object.freeze({
 appointment: ['Surat perlantikan','Dengan sukacitanya dimaklumkan bahawa tuan/puan dilantik sebagai [ISI JAWATAN] di ABE DIN AUTO.\nTarikh mula bertugas: [ISI TARIKH]\nGaji pokok dan elaun: [ISI BUTIRAN]\nWaktu dan tempat kerja: [ISI BUTIRAN]\nTempoh percubaan: [ISI BUTIRAN]\nSyarat perlantikan: [ISI BUTIRAN]\nSila tandatangan sebagai tanda penerimaan perlantikan ini.'],
 offer: ['Tawaran pekerjaan','Jawatan: [ISI JAWATAN]\nTarikh mula: [ISI TARIKH]\nGaji dan elaun: [ISI BUTIRAN]\nWaktu dan tempat kerja: [ISI BUTIRAN]\nSyarat tawaran dan tempoh penerimaan: [ISI BUTIRAN]'],
 contract: ['Kontrak pekerjaan','Jawatan dan skop tugas: [ISI BUTIRAN]\nTarikh mula dan jenis kontrak: [ISI BUTIRAN]\nGaji, elaun dan pembayaran: [ISI BUTIRAN]\nWaktu kerja, rehat, cuti dan OT: [ISI BUTIRAN]\nNotis, penamatan dan polisi berkaitan: [ISI BUTIRAN]\nTerma lengkap yang telah disemak: [ISI BUTIRAN]'],
 confirmation: ['Pengesahan jawatan','Jawatan: [ISI JAWATAN]\nTarikh kuat kuasa: [ISI TARIKH]\nButiran pengesahan dan terma berkaitan: [ISI BUTIRAN]'],
 increment: ['Pelarasan gaji','Gaji asal: [ISI JUMLAH]\nGaji baharu: [ISI JUMLAH]\nTarikh kuat kuasa: [ISI TARIKH]\nButiran elaun dan sebab: [ISI BUTIRAN]'],
 show_cause: ['Surat tunjuk sebab','Perkara yang perlu dijelaskan: [ISI FAKTA]\nTarikh dan bukti berkaitan: [ISI BUTIRAN]\nTempoh dan cara memberikan jawapan: [ISI BUTIRAN]\nTiada keputusan muktamad dibuat melalui surat ini.'],
 warning: ['Surat amaran','Perkara dan fakta yang telah disemak: [ISI BUTIRAN]\nJawapan pekerja dan proses semakan: [ISI BUTIRAN]\nTindakan pembetulan dan tempoh: [ISI BUTIRAN]\nSaluran maklum balas: [ISI BUTIRAN]'],
 termination: ['Surat penamatan perkhidmatan','Dimaklumkan bahawa perkhidmatan tuan/puan sebagai [ISI JAWATAN] di ABE DIN AUTO ditamatkan.\nTarikh berkuat kuasa: [ISI TARIKH]\nSebab penamatan: [ISI SEBAB]\nTempoh notis / bayaran ganti notis: [ISI BUTIRAN]\nBayaran akhir (gaji, cuti belum diambil dan lain-lain): [ISI BUTIRAN]\nPemulangan aset syarikat: [ISI BUTIRAN]\nSila tandatangan sebagai pengesahan penerimaan surat ini.'],
 general: ['Surat HR','[ISI KANDUNGAN]']
});
const LETTER_LOGO=new URL('../abe-din-logo-gold.webp',import.meta.url).href;
export const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function ref(r){return `HR-${String(r.series_id).toUpperCase()}-V${r.revision}`;}
export function latest(rows){const m=new Map();for(const r of rows){if(!m.has(r.series_id)||m.get(r.series_id).revision<r.revision)m.set(r.series_id,r);}return [...m.values()];}
export function validate(d, issuing=false){
 if(!Object.hasOwn(templates,d.kind))throw Error('Jenis surat tidak sah');
 for(const [key,max] of [['subject',200],['recipient',200],['body',20000],['reason',1000]])if(typeof d[key]!=='string'||!d[key].trim()||d[key].trim().length>max)throw Error(`Semak ${key}`);
 if(issuing&&/\[ISI\b[^\]]*\]/i.test(d.subject+' '+d.recipient+' '+d.body))throw Error('Lengkapkan semua ruang templat dahulu');
 if(d.effective_date){const v=d.effective_date;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error('Tarikh tidak sah');}
 return d;
}
export function nextRecord(d,prev,issuing=false){validate(d,issuing);if(issuing&&(!prev||prev.state!=='draft'))throw Error('Pilih draf terkini');if(prev&&(prev.staff_id!==d.staff_id||prev.kind!==d.kind))throw Error('Penerima atau jenis tidak boleh berubah');
 if(issuing&&['subject','recipient','body','effective_date'].some(k=>(d[k]??null)!==(prev[k]??null)))throw Error('Simpan perubahan sebagai draf dahulu');
 return {staff_id:d.staff_id,series_id:prev?.series_id??crypto.randomUUID(),revision:(prev?.revision??0)+1,kind:d.kind,state:issuing?'issued':'draft',subject:d.subject.trim(),recipient:d.recipient.trim(),body:d.body.trim(),effective_date:d.effective_date||null,reason:d.reason.trim()};}
const SIG_OK=v=>typeof v==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v)?v:'';
const MS_MONTH=['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'];
const longD=v=>{const d=new Date(v);if(!Number.isFinite(d.getTime()))return '-';const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'numeric',year:'numeric'}).formatToParts(d),g=k=>p.find(x=>x.type===k)?.value;return `${g('day')} ${MS_MONTH[+g('month')-1]} ${g('year')}`;};
const KIND_ICON={appointment:'🤝',offer:'📨',contract:'📑',confirmation:'✅',increment:'📈',show_cause:'❓',warning:'⚠️',termination:'🚪',general:'📄'};
// Label pendek di awal item (cth. "Jawatan: …") ditebalkan
const lbl=t=>{const m=/^([^:]{2,45}):\s+(.+)$/.exec(t);return m&&!/[.;]/.test(m[1])?`<b>${esc(m[1])}:</b> ${esc(m[2])}`:esc(t);};
// Tukar teks surat kepada HTML berstruktur: tajuk seksyen tebal, item a) b) berjorok, perenggan rata kiri-kanan.
export function letterBodyHtml(t){
 const blocks=String(t||'').replace(/\r/g,'').split(/\n\s*\n/).map(b=>b.replace(/\s+$/,'')).filter(b=>b.trim());
 return blocks.map((b,bi)=>{
  const lines=b.split('\n'),first=lines[0].trim();
  if(/^\d+\.\s+\S/.test(first)&&first===first.toUpperCase()){
   const items=[],para=[];
   for(const line of lines.slice(1)){const m=/^\s*([a-z])\)\s+(.*)$/.exec(line);if(m)items.push([m[1],m[2].trim()]);else if(items.length)items[items.length-1][1]+=' '+line.trim();else if(line.trim())para.push(line.trim());}
   const [, no, ttl]=/^(\d+)\.\s+(.*)$/.exec(first);
   return `<section class="cl"><h3><span>${esc(no)}.</span>${esc(ttl)}</h3>${para.length?`<p class="j">${para.map(esc).join(' ')}</p>`:''}${items.length?`<div class="al">${items.map(([k,v])=>`<div class="ai"><span class="k">${esc(k)})</span><span class="j">${lbl(v)}</span></div>`).join('')}</div>`:''}</section>`;
  }
  if(lines.length===1&&/^[A-Z0-9][A-Z0-9 ,&()/'’.\-]{10,}$/.test(first))return `<p class="title">${esc(first)}</p>`;
  if(bi===0&&lines.length>1&&lines.length<=6&&lines.every(l=>l.trim().length<90))return `<p class="addr">${lines.map(l=>esc(l.trim())).join('<br>')}</p>`;
  if(lines.length===1&&/^(Tarikh\s*:|Tuan\/Puan,?|Tuan,|Puan,|Sekian|Yang benar)/i.test(first))return `<p class="plain">${esc(first)}</p>`;
  if(lines.every(l=>/^[^:]{2,45}:\s+\S/.test(l.trim())))return `<p class="kv">${lines.map(l=>lbl(l.trim())).join('<br>')}</p>`;
  return `<p class="j">${lines.map(l=>esc(l.trim())).join('<br>')}</p>`;
 }).join('');
}
export function letterHtml(r,sig=null){
 const issued=r.state==='issued',body=String(r.body||''),bodyHasDate=/^\s*Tarikh\s*:/im.test(body.split(/\n\s*\n/).slice(0,3).join('\n'));
 const showTo=!body.trim().toLowerCase().startsWith(String(r.recipient||'').trim().toLowerCase()),showSubj=!body.toUpperCase().includes(String(r.subject||'').toUpperCase());
 const iss=SIG_OK(r.issuer_signature),st=sig&&SIG_OK(sig.signature_image);
 const accept=['appointment','offer','contract'].includes(r.kind);
 const staffBlock=`<div class="sb"><div class="lbl">${accept?'AKUAN PENERIMAAN':'PENGESAHAN PENERIMAAN'}</div><p class="small j">${accept?'Saya telah membaca, memahami dan menerima tawaran serta syarat-syarat yang dinyatakan dalam surat ini.':'Saya mengesahkan telah menerima surat ini.'}</p><div class="si">${st?`<img src="${st}" alt="Tandatangan">`:''}</div><div class="nm">${esc(sig?.typed_name||r.recipient||'')}</div><div class="small">${sig?`Ditandatangani secara elektronik pada ${esc(new Date(sig.signed_at).toLocaleString('ms-MY',{timeZone:'Asia/Kuala_Lumpur'}))}`:'Tarikh: ____________________'}</div></div>`;
 return `<!doctype html><html lang="ms"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ref(r))}</title><style>
@page{size:A4;margin:18mm 20mm 16mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:11pt/1.55 Arial,"Helvetica Neue",Helvetica,sans-serif;max-width:800px;margin:24px auto;padding:0 22px;color:#111}
header{display:flex;gap:16px;align-items:center;justify-content:space-between;background:#0d0d0d;color:#fff;padding:16px 20px;border-radius:10px;border-bottom:4px solid #e2b52c}
header img{max-width:210px;display:block}.co{font-size:8.5pt;color:#d6d0bf;margin-top:6px;line-height:1.5}.co b{color:#f5d061}.tag{text-align:right;font-size:8.5pt;letter-spacing:.16em;color:#f5d061;font-weight:700}
.ref{display:grid;grid-template-columns:auto auto;justify-content:end;gap:1px 10px;margin:16px 0 10px;font-size:10pt}.ref span:nth-child(odd){color:#555}.ref b{font-weight:700}
.j{text-align:justify;text-justify:inter-word;hyphens:manual}
main p{margin:0 0 10pt}main .addr{line-height:1.45;margin-bottom:12pt}main .addr br+*{}main .plain{margin:0 0 10pt}
main .title{font-weight:700;text-decoration:underline;text-underline-offset:3px;margin:14pt 0 12pt;letter-spacing:.01em}
main .kv{line-height:1.6}
main .cl{margin:0 0 11pt;break-inside:auto}main .cl h3{font-size:11pt;font-weight:700;margin:0 0 5pt;display:flex;gap:8pt}main .cl h3 span{min-width:16pt}
main .cl>p{margin:0 0 4pt 24pt}
main .al{margin:0 0 0 24pt}main .ai{display:grid;grid-template-columns:18pt 1fr;margin:0 0 4pt}main .ai .k{font-weight:400}
h2{font-size:11pt;font-weight:700;text-decoration:underline;margin:12pt 0}
.sig{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-top:22pt;break-inside:avoid}.lbl{font-size:9pt;font-weight:700;letter-spacing:.12em;color:#8a6a12}
.si{height:62px;display:flex;align-items:flex-end;border-bottom:1px solid #555;margin-top:6px}.si img{max-height:58px;max-width:230px}
.nm{font-weight:700;margin-top:4px}.small{font-size:9pt;color:#444;margin:4px 0}
.ft{margin-top:22pt;font-size:8pt;color:#777;border-top:1px solid #ddd;padding-top:6px}.draft{color:#b42318;font-weight:700}
@media print{body{margin:0;padding:0;max-width:none}header{border-radius:0}}
@media screen and (max-width:640px){body{padding:0 12px}header{flex-direction:column;align-items:flex-start}.tag{text-align:left}.sig{grid-template-columns:1fr}main .cl>p,main .al{margin-left:12pt}}
</style>
<header><div><img src="${LETTER_LOGO}" alt="ABE DIN AUTO"><div class="co"><b>ABE DIN AUTO</b> · No. Pendaftaran 202603102643 (003842956-V)<br>926-D, Kampung Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan<br>Tel / WhatsApp 011-5636 6925 · www.abedinauto.my</div></div><div class="tag">${issued?'SURAT RASMI':'DRAF — BELUM DITERBITKAN'}</div></header>
<div class="ref"><span>Ruj. Kami</span><b>: ${esc(ref(r))}</b>${bodyHasDate?'':`<span>Tarikh</span><b>: ${esc(r.created_at?longD(r.created_at):'-')}</b>`}${r.effective_date?`<span>Berkuat kuasa</span><b>: ${esc(longD(r.effective_date))}</b>`:''}</div>
${showTo?`<p>Kepada: <b>${esc(r.recipient)}</b></p>`:''}${showSubj?`<h2>${esc(r.subject)}</h2>`:''}<main>${letterBodyHtml(body)}</main>
<div class="sig"><div><div class="lbl">YANG BENAR,</div><div class="si">${iss?`<img src="${iss}" alt="Tandatangan syarikat">`:''}</div><div class="nm">${esc(r.issuer_name||'Pengurusan')}</div><div class="small">Bagi pihak ABE DIN AUTO</div></div>${staffBlock}</div>
<p class="ft">${issued?'Surat ini dijana dan direkod dalam sistem HR ABE DIN AUTO.':'<span class="draft">DRAF</span> — belum diterbitkan.'} ${sig?`Pengesahan elektronik · SHA-256 ${esc(String(sig.document_sha256||'').slice(0,16))}…`:''}</p></html>`;}
export const LT_CSS=`.lt{display:grid;gap:14px}.lt *{box-sizing:border-box}
.lt-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}.lt-head h4{margin:0;font-size:18px}.lt-head p{margin:3px 0 0}
.lt button.lb{font:inherit;font-weight:700;font-size:13.5px;min-height:40px;padding:0 15px;border-radius:11px;border:1.5px solid transparent;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:none;margin:0;transition:filter .15s,transform .05s;white-space:nowrap}
.lt button.lb:active{transform:scale(.98)}.lt button.lb:hover{filter:brightness(1.06)}.lt button.lb:disabled{opacity:.45;cursor:not-allowed}
.lt .lb.blue{background:#2563eb;color:#fff}.lt .lb.gold{background:#f2c418;color:#1b1406}.lt .lb.green{background:#16a34a;color:#fff}.lt .lb.dark{background:#1f2937;color:#fff}.lt .lb.red{background:#dc2626;color:#fff}
.lt .lb.ghost{background:transparent;color:inherit;border-color:var(--line,#d6d3cc)}.lt .lb.gold-o{background:transparent;color:#9a7414;border-color:#e2b52c}
.lt-msg:empty{display:none}.lt-msg{padding:10px 12px;border-radius:10px;background:#fff7e0;border:1px solid #f0d27a;color:#6b4f00;font-size:13px}
.lt-list{display:grid;gap:10px}.lt-empty{padding:22px;text-align:center;border:1.5px dashed var(--line,#d6d3cc);border-radius:14px;color:var(--mut,#777)}
.lt-card{display:grid;grid-template-columns:48px 1fr;gap:12px;padding:14px;border:1px solid var(--line,#e4e1da);border-radius:16px;background:var(--card,#fff);border-left:5px solid #e2b52c}
.lt-card.draft{border-left-color:#94a3b8}.lt-card.signed{border-left-color:#16a34a}
.lt-ic{width:48px;height:48px;border-radius:13px;display:grid;place-items:center;font-size:23px;background:#fdf6dc}.lt-card.signed .lt-ic{background:#e7f7ec}.lt-card.draft .lt-ic{background:#eef1f5}
.lt-main{min-width:0;display:grid;gap:8px}.lt-title{font-weight:800;font-size:15.5px;line-height:1.3;overflow-wrap:anywhere}
.lt-chips{display:flex;gap:6px;flex-wrap:wrap}.lt-chip{font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:99px;background:#f1f0ec;color:#555}
.lt-chip.is{background:#fff1c2;color:#7a5b00}.lt-chip.dr{background:#e8edf3;color:#475569}.lt-chip.ok{background:#dcfce7;color:#166534}.lt-chip.wait{background:#ffedd5;color:#9a3412}
.lt-act{display:flex;gap:8px;flex-wrap:wrap}
.lt-hist{font-size:13px;color:var(--mut,#777)}.lt-hist summary{cursor:pointer;padding:4px 0}.lt-hist .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line,#eee)}
.lt-sign details>summary{list-style:none;display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:13.5px;min-height:40px;padding:0 15px;border-radius:11px;background:#f2c418;color:#1b1406;cursor:pointer}.lt-sign details>summary::-webkit-details-marker{display:none}.lt-sign details>summary::before{content:"✍️"}
.lt-sign details[open]>summary{background:#1f2937;color:#fff}
.lt-read{margin:10px 0;max-height:360px;overflow:auto;border:1px solid var(--line,#e4e1da);border-radius:12px;padding:14px 16px;background:#fff;color:#111;font:13.5px/1.6 Arial,sans-serif}
.lt-read .j{text-align:justify}.lt-read p{margin:0 0 8px}.lt-read .title{font-weight:700;text-decoration:underline}.lt-read .cl h3{font-size:13.5px;margin:6px 0 4px;display:flex;gap:6px}.lt-read .cl>p,.lt-read .al{margin-left:18px}.lt-read .ai{display:grid;grid-template-columns:16px 1fr;margin-bottom:3px}
.lt-form{display:grid;gap:10px}.lt-form label{display:grid;gap:5px;font-size:12.5px;font-weight:700;color:var(--mut,#666)}.lt-form .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.lt-form .chk{display:flex;gap:8px;align-items:flex-start;font-weight:500;color:inherit}.lt-form .chk input{width:20px;height:20px;flex:none;margin-top:1px}
.lt-sigprev{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px dashed #e2b52c;border-radius:10px;background:#fffdf5}.lt-sigprev img{max-height:54px;max-width:200px}
.lt-editor{display:grid;gap:12px;padding:16px;border:1px solid var(--line,#e4e1da);border-radius:16px;background:var(--card,#fff)}.lt-editor h5{margin:0;font-size:15px}
.lt-gen{padding:14px;border-radius:14px;background:linear-gradient(135deg,#fff8dc,#fff2bd);border:1px solid #f0d27a;color:#3d2f00;display:grid;gap:8px}.lt-gen p{margin:0;font-size:12.5px}.lt-genf{display:grid;grid-template-columns:1fr 1fr;gap:8px}.lt-genf:empty{display:none}.lt-genf label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#5a4500}.lt-genf .w{grid-column:1/-1}.lt-genf .field{background:#fff;color:#111;border:1px solid #e2c766;border-radius:9px;min-height:38px;padding:6px 9px;font:13px Arial,sans-serif}.lt-genf textarea.field{min-height:70px}.lt-genf .chk{display:flex;align-items:center;gap:8px}.lt-genf .chk input{width:20px;height:20px}@media(max-width:600px){.lt-genf{grid-template-columns:1fr}}
.lt-editor textarea{min-height:260px;font:13px/1.55 Arial,sans-serif}
.lt-bar{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;padding-top:4px;border-top:1px solid var(--line,#eee)}
@media(max-width:600px){.lt-card{grid-template-columns:40px 1fr;padding:12px}.lt-ic{width:40px;height:40px;font-size:20px}.lt-form .g2{grid-template-columns:1fr}.lt-act .lb,.lt-bar .lb{flex:1;justify-content:center}}`;
export function mountLetters(host,ctx,staff,self=false){
 const client=ctx.client; if(!self&&ctx.profile?.role!=='owner'){host.textContent='Akses Owner diperlukan.';return;}
 let rows=[],chosen=null,busy=false,ready=false;const id=staff.id;
 const opts=Object.entries(templates).map(([k,t])=>`<option value="${k}">${KIND_ICON[k]||''} ${esc(t[0])}</option>`).join('');
 host.innerHTML=`<style>${LT_CSS}</style><section class="sec lt"><div class="lt-head"><div><h4>📬 Surat HR</h4><p class="note">${self?'Surat rasmi daripada ABE DIN AUTO untuk anda. Baca dan tandatangan setiap surat.':'Jana, semak dan terbitkan surat. Staff menandatangani surat dalam akaun mereka.'}</p></div><button type="button" class="lb ghost" data-refresh>🔄 Semak rekod</button></div><div class="lt-msg" data-msg role="status"></div><div class="lt-list" data-list></div><div data-esign></div>${self?'':`<form class="lt-editor lt-form" data-form><h5>✏️ Sediakan surat</h5><div class="g2"><label>Jenis surat<select class="field" name="kind">${opts}</select></label><label>Tarikh kuat kuasa<input class="field" name="effective_date" type="date"></label></div><div class="lt-gen" data-gen-wrap hidden><b data-gen-title>✨ Surat perlantikan automatik</b><p data-gen-help></p><div class="lt-genf" data-gen-fields></div><div><button type="button" class="lb gold" data-gen>✨ Jana surat</button></div><p data-gen-msg role="status"></p></div><div class="g2"><label>Penerima<input class="field" name="recipient" maxlength="200" required></label><label>Subjek<input class="field" name="subject" maxlength="200" required></label></div><label>Kandungan surat<textarea class="field" name="body" rows="14" maxlength="20000" required></textarea></label><label>Sebab rekod (boleh dilihat penerima selepas terbit)<input class="field" name="reason" maxlength="1000" required></label><div class="lt-bar"><button class="lb ghost" type="button" data-new>➕ Surat baharu</button><button class="lb blue" type="button" data-preview>👁️ Pratonton</button><button class="lb dark" data-save disabled>💾 Simpan draf</button><button class="lb green" type="button" data-issue disabled>📤 Terbitkan draf tersimpan</button></div></form>`}</section>`;
 const $=s=>host.querySelector(s), f=$('[data-form]'), msg=t=>$('[data-msg]').textContent=t;
 const openDoc=html=>{const w=window.open('','_blank');if(!w)return msg('Benarkan pop-up untuk lihat surat.');w.opener=null;w.document.write(html);w.document.close();};
 function state(){if(f){$('[data-save]').disabled=busy||!ready;$('[data-issue]').disabled=busy||!ready||!chosen||chosen.state!=='draft';}}
 function fill(r){chosen=r;f.kind.disabled=!!r;f.kind.value=r?.kind||f.kind.value||'appointment';$('[data-gen-wrap]').hidden=!!(r&&r.state!=='draft');genUI(f.kind.value);const t=templates[f.kind.value];f.recipient.value=r?.recipient||staff.full_name||'';f.subject.value=r?.subject||t[0];f.body.value=r?.body||t[1];f.effective_date.value=r?.effective_date||'';f.reason.value='';state();}
 // V160: kotak jana ikut jenis surat
 let KF=null,KH=null;
 async function genUI(kind){$('[data-gen-msg]').textContent='';const t=templates[kind]?.[0]||'Surat';$('[data-gen-title]').textContent=`✨ ${t} automatik`;$('[data-gen]').textContent=`✨ Jana ${t.toLowerCase()}`;
  if(!KF){try{({KIND_FIELDS:KF,KIND_HELP:KH}=await import('./hr-letter-kinds.mjs?v=1'));}catch(e){$('[data-gen-help]').textContent='Gagal muat penjana: '+(e.message||e);return;}}
  if(f.kind.value!==kind)return;
  $('[data-gen-help]').textContent=(KH[kind]||'')+' Semak sebelum simpan.';
  $('[data-gen-fields]').innerHTML=(KF[kind]||[]).map(x=>{const lab=`${esc(x.l)}${x.req?' *':''}`;
   if(x.t==='area')return `<label class="w">${lab}<textarea class="field" data-gi="${x.k}" rows="3" maxlength="1500" placeholder="${esc(x.ph||'')}"></textarea></label>`;
   if(x.t==='select')return `<label>${lab}<select class="field" data-gi="${x.k}">${x.opts.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
   if(x.t==='check')return `<label class="chk w"><input type="checkbox" data-gi="${x.k}"> ${lab}</label>`;
   return `<label>${lab}<input class="field" data-gi="${x.k}" type="${x.t==='number'?'number':x.t==='date'?'date':'text'}" ${x.t==='number'?'min="0" step="1"':''} placeholder="${esc(x.ph||'')}"></label>`;}).join('');
 }
 function genInput(){const o={};host.querySelectorAll('[data-gi]').forEach(e=>{o[e.dataset.gi]=e.type==='checkbox'?e.checked:e.value.trim();});return o;}
 function card(r,i){const draft=r.state!=='issued';return `<article class="lt-card ${draft?'draft':''}" data-card="${esc(r.id)}"><div class="lt-ic">${KIND_ICON[r.kind]||'📄'}</div><div class="lt-main"><div class="lt-title">${esc(r.subject)}</div><div class="lt-chips"><span class="lt-chip ${draft?'dr':'is'}">V${esc(r.revision)} · ${draft?'Draf':'Diterbitkan'}</span><span class="lt-chip">${esc(templates[r.kind]?.[0]||r.kind)}</span>${r.created_at?`<span class="lt-chip">📅 ${esc(longD(r.created_at))}</span>`:''}${r.effective_date?`<span class="lt-chip">Berkuat kuasa ${esc(longD(r.effective_date))}</span>`:''}</div><div class="lt-sign" data-sign-slot="${esc(r.id)}"></div><div class="lt-act"><button type="button" class="lb blue" data-print="${i}">📄 Lihat / PDF</button>${!self?`<button type="button" class="lb gold-o" data-edit="${i}">✏️ ${draft?'Sunting draf':'Pilih'}</button>`:''}</div></div></article>`;}
 function show(){const top=latest(rows),older=rows.filter(r=>!top.includes(r));
  $('[data-list]').innerHTML=rows.length?top.map(r=>card(r,rows.indexOf(r))).join('')+(older.length?`<details class="lt-hist"><summary>🕘 Sejarah versi (${older.length})</summary>${older.map(r=>`<div class="row"><span>${esc(r.subject)} · V${esc(r.revision)} · ${r.state==='issued'?'Diterbitkan':'Draf'}</span><button type="button" class="lb ghost" data-print="${rows.indexOf(r)}">📄 Lihat</button></div>`).join('')}</details>`:''):'<div class="lt-empty">Tiada surat dalam rekod.</div>';
  host.querySelectorAll('[data-print]').forEach(b=>b.onclick=()=>{const r=rows[+b.dataset.print];const slot=host.querySelector(`[data-sign-slot="${r.id}"]`);openDoc(letterHtml(r,slot?.__sig||null));});
  host.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{fill(rows[+b.dataset.edit]);f.scrollIntoView?.({behavior:'smooth',block:'start'});});}
 async function load(){if(busy)return;busy=true;ready=false;state();$('[data-esign]').replaceChildren();msg('Memuatkan…');try{const COLS='id,staff_id,series_id,revision,kind,state,subject,recipient,body,effective_date,created_at',q=c=>client.from('hr_letters').select(c).eq('staff_id',id).order('created_at',{ascending:false}).limit(500);let {data,error}=await q(COLS+',issuer_signature,issuer_name');if(error&&/issuer_/.test(error.message||'')){({data,error}=await q(COLS));}if(error)throw error;rows=data||[];if(rows.length>=500)throw Error('Had rekod dicapai. Penomboran versi memerlukan halaman penuh.');show();ready=true;msg('');const signHost=$('[data-esign]');if(signHost&&host.isConnected){const slots={};host.querySelectorAll('[data-sign-slot]').forEach(s=>slots[s.dataset.signSlot]=s);const {mountSignatures}=await import('./hr-esign.mjs?v=4');if(signHost.isConnected)mountSignatures(signHost,ctx,rows,self,slots);}if(f&&chosen){const fresh=latest(rows).find(r=>r.series_id===chosen.series_id);fill(fresh||null);}}catch(e){msg(e.message||String(e));}finally{busy=false;state();}}
 async function save(issuing){if(busy||!ready)return;try{const d={staff_id:id,kind:f.kind.value,recipient:f.recipient.value,subject:f.subject.value,body:f.body.value,effective_date:f.effective_date.value||null,reason:f.reason.value};const record=nextRecord(d,chosen,issuing);if(issuing&&!confirm('Terbitkan surat kepada staf ini? Rekod asal kekal.'))return;busy=true;state();const {error}=await client.from('hr_letters').insert(record);if(error)throw error;chosen=record;busy=false;await load();}catch(e){msg(e.message||String(e));}finally{busy=false;state();}}
 $('[data-refresh]').onclick=load;
 if(f){$('[data-gen]').onclick=async()=>{const b=$('[data-gen]'),gm=t=>$('[data-gen-msg]').textContent=t;if(f.body.value.trim()&&!/\[ISI\b/.test(f.body.value)&&!confirm('Gantikan kandungan sedia ada dengan surat yang dijana?'))return;b.disabled=true;gm('Mengumpul data staff & menjana ayat AI… (10–30 saat)');try{const kind=f.kind.value;const {generateLetter}=await import('./hr-letter-kinds.mjs?v=1');const g=await generateLetter(ctx,staff,kind,genInput());if(f.kind.value!==kind)return;f.recipient.value=g.recipient;f.subject.value=g.subject;f.body.value=g.body;f.effective_date.value=g.effective_date||'';f.reason.value=g.reason;gm((g.usedAi?'✔ Surat dijana dengan ayat AI.':'✔ Surat dijana dengan templat'+(g.aiErr?' (AI tidak tersedia: '+g.aiErr+')':'')+'.')+(g.missing.length?' Lengkapkan dalam profil HR atau ganti [ISI …]: '+g.missing.join(', ')+'.':' Semak, kemudian Simpan draf → Terbitkan.')+(g.warnings?.length?' ⚠️ '+g.warnings.join(' ⚠️ '):''));f.body.focus();}catch(e){gm('Gagal: '+(e.message||e));}finally{b.disabled=false;}};
  $('[data-preview]').onclick=()=>openDoc(letterHtml({id:'draf',series_id:chosen?.series_id||'00000000-draf',revision:chosen?.revision||0,kind:f.kind.value,state:'draft',subject:f.subject.value,recipient:f.recipient.value,body:f.body.value,effective_date:f.effective_date.value||null,created_at:new Date().toISOString()}));
  fill(null);f.kind.onchange=()=>fill(null);$('[data-new]').onclick=()=>fill(null);f.onsubmit=e=>{e.preventDefault();save(false);};$('[data-issue]').onclick=()=>save(true);}
 load();
}
