// Abe Din Auto – modul Permohonan: staff salin / kongsi link borang permohonan.html kepada pelanggan.
// Borang tidak menyimpan data: bila pelanggan tekan Hantar, maklumat dibuka terus dalam WhatsApp Abe Din
// (nombor dari Tetapan > WhatsApp Abe Din). Dimuat oleh app.html melalui import('./js/permohonan.js').
const CSS = `
:host{display:block;--bg:#080b0c;--soft:rgba(255,255,255,.055);--line:#2d3536;--fg:#f3eee2;--mute:#969da8;
  --gold:#d8ad57;--gold-fg:#0b0d0e;--ok:#45c98b;--warn:#e6b75d;
  --f:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color-scheme:dark}
*{box-sizing:border-box}
.shell{color:var(--fg);font:15px/1.45 var(--f)}
.wrap{display:flex;flex-direction:column;gap:14px;max-width:760px}
h2{margin:0;font-size:22px;font-weight:800;letter-spacing:-.01em}
h3{margin:0 0 12px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold)}
p{margin:0}
.lead{color:var(--mute);font-size:14px;margin-top:4px}
button,input,select{font:inherit;color:inherit}
.card{border:1px solid var(--line);border-radius:18px;background:linear-gradient(150deg,#151b1c,#0d1112);padding:17px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;counter-reset:s}
.steps div{border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--soft);font-size:13.5px;color:var(--mute)}
.steps div b{display:block;color:var(--fg);font-size:14px;margin-bottom:2px}
.steps div::before{counter-increment:s;content:counter(s);display:grid;place-items:center;width:24px;height:24px;border-radius:8px;background:var(--gold);color:var(--gold-fg);font-weight:800;font-size:13px;margin-bottom:8px}
@media (max-width:560px){.steps{grid-template-columns:1fr}.steps div{display:grid;grid-template-columns:24px 1fr;gap:0 10px;align-items:start}.steps div::before{grid-row:span 2;margin:0}}
label{display:block;font-size:13.5px;font-weight:600;margin:0 0 6px}
.field{margin-bottom:14px}
input,select{width:100%;background:#0b0f10;border:1px solid var(--line);border-radius:12px;padding:11px 12px;outline:none}
input:focus,select:focus{border-color:var(--gold)}
.hint{font-size:12.5px;color:var(--mute);margin-top:5px}
.check{display:flex;gap:8px;align-items:center;font-weight:500;font-size:14px;margin:0 0 14px;cursor:pointer}
.check input{width:18px;height:18px;accent-color:var(--gold)}
.link{display:flex;gap:8px;align-items:center;background:#0b0f10;border:1px dashed #4a3f28;border-radius:12px;padding:11px 12px;font-size:13.5px;word-break:break-all;color:var(--gold)}
.row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.btn{flex:1 1 auto;border:1px solid var(--line);background:var(--soft);border-radius:12px;padding:11px 14px;font-weight:700;font-size:14px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;color:var(--fg);cursor:pointer}
.btn.pri{background:var(--gold);border-color:var(--gold);color:var(--gold-fg)}
.btn.wa{background:#1fa855;border-color:#1fa855;color:#fff}
.warn{border:1px solid rgba(230,183,93,.45);background:rgba(230,183,93,.08);color:#f6dfae;border-radius:14px;padding:12px 14px;font-size:14px}
.ok{color:var(--ok);font-size:14px}
.app-entry{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line)}
.app-entry small{color:var(--mute);display:block;overflow-wrap:anywhere}
.app-detail{white-space:pre-wrap;overflow-wrap:anywhere;background:#080b0c;padding:12px;border-radius:10px;font-size:13px;line-height:1.7}


/* V83 Sales Advisor: compact actions and editable applications */
.app-record{border-top:1px solid var(--line);padding:10px 0;min-width:0}
.app-summary{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}
.app-summary b{font-size:14px}
.app-summary small{flex:1 1 100%;font-size:12px}
.app-read{font-size:10px;padding:3px 8px;border-radius:99px;font-weight:800}
.app-read.unread{background:#53411c;color:#ffe1a1}
.app-read.read{background:#183a2d;color:#a7efc6}
.app-actions{display:flex;flex-wrap:wrap;gap:6px;margin:9px 0}
.app-actions .btn{flex:0 1 auto;min-height:44px;font-size:12px;padding:9px 11px}
.app-actions .app-delete{border-color:#884140;color:#ffb8b5}
.app-filter{margin-bottom:8px}
.app-filter .on{border-color:var(--gold);color:var(--gold)}
.app-edit{background:#121a1a;border:1px solid var(--line);padding:12px;border-radius:12px;margin:10px 0}
.app-edit h4{margin:0 0 4px;color:var(--gold)}
.app-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
.app-edit-field{font-size:12px;min-width:0}
.app-edit-field span{display:block;margin-bottom:5px}
.app-edit-field input{min-width:0;max-width:100%;font-size:16px}
@container(max-width:680px){.app-fields{grid-template-columns:1fr}.app-actions .btn{flex:1 1 calc(50% - 6px)}}

/* Responsive staff workspace: use the available width without horizontal overflow. */
:host,.shell,.wrap{width:100%;min-width:0;max-width:none}
.shell{container-type:inline-size}
.wrap{gap:clamp(12px,1.5vw,20px)}
.card{min-width:0;overflow-wrap:anywhere;padding:clamp(14px,1.7vw,24px)}
.steps{grid-template-columns:repeat(3,minmax(0,1fr))}
.steps div{min-width:0}
.row{min-width:0}
.row .btn{flex:1 1 180px;min-width:0;min-height:44px}
.link{min-width:0;overflow-wrap:anywhere}
.field input{max-width:100%;min-width:0;font-size:16px}
.app-entry{min-width:0}
.app-entry>div{min-width:0;flex:1}
.app-entry button{flex:0 0 auto;min-height:42px}
#applications{min-width:0}
.app-detail{max-width:100%;min-width:0}
@container (min-width:960px){
  .steps{gap:16px}
  .steps div{padding:18px}
  .app-entry{padding:15px 4px}
}
@container (max-width:680px){
  .steps{grid-template-columns:1fr}
  .steps div{display:grid;grid-template-columns:28px minmax(0,1fr);gap:0 12px;align-items:start}
  .steps div::before{grid-row:span 2;margin:0}
  .app-entry{align-items:flex-start;flex-direction:column}
  .app-entry button{width:100%}
}
@container (max-width:420px){
  h2{font-size:20px}
  .card{padding:14px;border-radius:14px}
  .row{flex-direction:column;align-items:stretch}
  .row .btn{flex:0 0 auto;width:100%}
  .btn{min-height:46px}
}
/* V108: susunan baharu — Permohonan diterima di atas */
.pm-head{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}
.pm-head-act{display:flex;gap:8px}
.pm-head-act .btn{flex:0 0 auto;min-height:42px}
.pm-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.pm-flag{font-size:10px;padding:3px 8px;border-radius:99px;font-weight:800;white-space:nowrap}
.pm-flag.dup{background:#4a2630;color:#ffb3c1}
.pm-flag.inc{background:#2c3550;color:#b9c8ff}
.pm-dupbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:10px 0;padding:10px 12px;border:1px solid #6b3a47;border-radius:12px;background:rgba(255,120,150,.07);font-size:13px}
.pm-dupbar span{flex:1 1 220px}
.pm-dupnote{margin:6px 0 0;font-size:12px;color:var(--mute)}
.pm-flag.fu{background:#17382c;color:#a7efc6}
.btn.docwa{background:transparent;color:#25d366;border-color:#25d36688;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.pm-tab[data-app-filter=dup] b{color:#ffb3c1}
.pm-tab[data-app-filter=incomplete] b{color:#b9c8ff}
.pm-tab{display:flex;flex-direction:column;align-items:flex-start;gap:2px;border:1px solid var(--line);background:var(--soft);border-radius:14px;padding:10px 12px;cursor:pointer;color:var(--mute);font-size:12.5px;font-weight:700;text-align:left}
.pm-tab b{font-size:22px;color:var(--fg);line-height:1.1}
.pm-tab.on{border-color:var(--gold);background:rgba(216,173,87,.12);color:var(--gold)}
.pm-tab.on b{color:var(--gold)}
.pm-tab[data-app-filter=unread] b{color:#ffcf6e}
.pm-search{margin:12px 0 2px}
.pm-search input{font-size:16px}
#applications{display:flex;flex-direction:column;gap:10px;margin-top:6px}
.pm-item{border:1px solid var(--line);border-radius:14px;background:#0d1213;padding:12px;min-width:0}
.pm-item.is-new{border-color:rgba(230,183,93,.55);background:linear-gradient(150deg,rgba(230,183,93,.09),#0d1213 60%)}
.pm-top{display:flex;gap:11px;align-items:flex-start;min-width:0}
.pm-av{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:14px;background:#1f2627;color:var(--gold)}
.pm-item.is-new .pm-av{background:var(--gold);color:var(--gold-fg)}
.pm-main{min-width:0;flex:1}
.pm-name{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pm-name b{font-size:15.5px;overflow-wrap:anywhere}
.pm-meta{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px;font-size:12.5px;color:var(--mute)}
.pm-car{color:var(--fg);font-weight:600}
.pm-act{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:stretch}
.pm-act>.btn{flex:1 1 0;min-height:42px;font-size:13px;padding:8px 10px}
.pm-act .btn.on{border-color:var(--gold);color:var(--gold)}
.pm-more{position:relative;flex:0 0 auto}
.pm-more>summary{list-style:none;min-height:42px;min-width:46px;padding:8px 12px;font-size:18px;line-height:1}
.pm-more>summary::-webkit-details-marker{display:none}
.pm-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:5;display:flex;flex-direction:column;gap:6px;min-width:150px;padding:8px;border:1px solid var(--line);border-radius:12px;background:#141a1b;box-shadow:0 12px 30px rgba(0,0,0,.45)}
.pm-menu .btn{min-height:40px;font-size:13px;justify-content:flex-start}
.pm-detail{margin-top:10px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.pm-dsec{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:#080b0c;min-width:0}
.pm-dsec h5{margin:0 0 6px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--gold)}
.pm-dsec dl{margin:0;display:flex;flex-direction:column;gap:5px}
.pm-dsec dl div{display:grid;grid-template-columns:minmax(90px,38%) 1fr;gap:8px;font-size:13px}
.pm-dsec dt{color:var(--mute)}.pm-dsec dd{margin:0;overflow-wrap:anywhere}
.pm-detail>.hint{grid-column:1/-1}
.pm-empty{padding:22px 14px;text-align:center;color:var(--mute);border:1px dashed var(--line);border-radius:14px;font-size:14px}
.pm-share h3{margin-bottom:10px}
.pm-ok{margin-bottom:12px;font-size:13px}
.pm-share-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:6px}
.pm-share-grid>div{min-width:0}
.pm-share-grid .row{margin-top:10px}
.pm-how{margin-top:14px;font-size:13px;color:var(--mute)}
.pm-how summary{cursor:pointer;color:var(--fg);font-weight:600}
.pm-how ol{margin:8px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:4px}
.pm-docs{grid-column:1/-1}
.pm-docgroups{display:grid;gap:9px;margin-top:9px}
.pm-docgroup{--doc-accent:#64748b;border:1px solid var(--line);border-inline-start:3px solid var(--doc-accent);border-radius:10px;padding:9px;min-width:0}
.pm-docgroup-identity{--doc-accent:#3b82f6}.pm-docgroup-license{--doc-accent:#0d9488}.pm-docgroup-bank{--doc-accent:#16a34a}.pm-docgroup-salary{--doc-accent:#d97706}.pm-docgroup-business{--doc-accent:#8b5cf6}
.pm-docgroup-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px}
.pm-docgroup-head h6{margin:0;color:var(--fg);font-size:13px;font-weight:700;letter-spacing:0;text-transform:none}
.pm-docgroup-head span{color:var(--mute);font-size:11px;white-space:nowrap}
.pm-doclist{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,160px),1fr));gap:7px}
@container (max-width:680px){.pm-doclist{grid-template-columns:repeat(auto-fill,minmax(min(100%,132px),1fr))}.pm-docgroup{padding:7px}.pm-docgroup .pm-doc{padding:6px;gap:6px}.pm-docgroup .pm-doc-th{width:36px;height:36px}.pm-docgroup .pm-doc-t{font-size:12px}}
.pm-doc{display:flex;gap:10px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px;text-decoration:none;color:var(--fg);background:var(--soft);min-width:0}
.pm-doc:hover{border-color:var(--gold)}
.pm-doc-th{width:52px;height:52px;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#0b0f10;font-size:12px;font-weight:800;color:var(--gold);flex:none}
.pm-doc-th img{width:100%;height:100%;object-fit:cover}
.pm-doc-t{font-size:13px;font-weight:600;min-width:0;overflow-wrap:anywhere}.pm-doc-t small{display:block;color:var(--mute);font-weight:500}
.pm-docs .app-actions{margin-top:10px;display:flex;flex-wrap:wrap;gap:8px}
.pm-docs .app-actions .btn{flex:1 1 150px;min-height:42px}
.pm-docs .pm-share-docs{flex:1 0 100%;background:#16834b;border-color:#16834b;color:#fff}
.pm-docs .pm-share-docs:disabled{opacity:.7;cursor:wait}
.pm-docshare-status{margin:7px 0 0;font-size:12px;color:var(--mute);overflow-wrap:anywhere}
.pm-docshare-status:empty{display:none}
.pm-detail-actions{grid-column:1/-1;min-width:0}
.pm-detail-actions .app-actions{margin:0;display:flex;flex-wrap:wrap;gap:8px}
.pm-detail-actions .app-actions .btn{flex:1 1 190px;min-height:42px}
.pm-detail-actions .hint{margin:6px 0 0}
.pm-detail-actions .pm-copy-detail{border-color:var(--gold);color:var(--gold)}
.pm-docwrap{position:relative;min-width:0}
.pm-docx{position:absolute;top:6px;right:6px;width:30px;height:30px;border-radius:8px;border:1px solid rgba(228,119,119,.5);background:#141a1b;color:#ff9b9b;cursor:pointer;font-size:14px;line-height:1;padding:0}
.pm-docadd{margin-top:12px;border:1px dashed var(--gold);border-radius:12px;padding:12px;display:grid;gap:10px}
.pm-docadd select,.pm-docadd input[type=file]{width:100%;font-size:14px}
.pm-docadd select{background:#0b0f10;border:1px solid var(--line);border-radius:10px;padding:10px;color:var(--fg)}
.pm-docadd .hint{margin:0}
@container (max-width:680px){
  .pm-share-grid,.pm-detail{grid-template-columns:1fr}
  .pm-act>.btn{flex:1 1 calc(50% - 6px)}
  .pm-tab b{font-size:19px}
  .pm-head-act{width:100%}.pm-head-act .btn.pri{flex:1}
}
`;

const S = { phone: '', q: '' };
let app = null, ctx = {};

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const msisdn = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '6' + d; return d; };
const abeDin = () => String(ctx.publicSettings?.whatsapp_number || '').replace(/\D/g, '');

function formLink() {
  const u = new URL('/permohonan.html', location.origin); // sentiasa dari root (dashboard berada di /admin/)
  u.search = '';
  return u.href;
}
function inviteText() {
  return `Salam, ini Abe Din Auto 🚗\n\nSila isi borang permohonan di link ini:\n${formLink()}\n\nSelepas tekan "Hantar & Simpan Permohonan", maklumat direkod dalam sistem. Anda boleh kongsi salinan melalui WhatsApp.`;
}
function render() {
  if (!app) return;
  const num = abeDin();
  const link = formLink();
  const toCustomer = 'https://wa.me/' + msisdn(S.phone) + '?text=' + encodeURIComponent(inviteText());
  app.innerHTML = `
  <div class="pm-head"><div><h2>Permohonan</h2><p class="lead">Semak permohonan pelanggan dan kongsi borang.</p></div>
    <div class="pm-head-act"><button class="btn" data-act="reload" title="Muat semula">↻</button><button class="btn pri" data-act="jump-share">＋ Kongsi borang</button></div></div>
  <section class="card pm-inbox">
    <div class="pm-tabs" role="tablist">
      <button type="button" class="pm-tab on" data-app-filter="all"><span>Semua</span><b data-n="all">–</b></button>
      <button type="button" class="pm-tab" data-app-filter="unread"><span>Belum baca</span><b data-n="unread">–</b></button>
      <button type="button" class="pm-tab" data-app-filter="read"><span>Sudah baca</span><b data-n="read">–</b></button>
      <button type="button" class="pm-tab" data-app-filter="dup"><span>Pendua</span><b data-n="dup">–</b></button>
      <button type="button" class="pm-tab" data-app-filter="incomplete"><span>Tidak lengkap</span><b data-n="incomplete">–</b></button>
    </div>
    <div class="pm-search"><input id="app-q" type="search" placeholder="Cari nama, telefon atau kereta…" value="${esc(S.q || '')}" autocomplete="off"></div>
    <p class="hint" id="applications-count">Memuatkan rekod…</p>
    <p id="app-feedback" role="status" aria-live="polite" class="hint"></p>
    <div id="pm-dupbar"></div>
    <div id="applications" role="status">Memuatkan rekod…</div>
  </section>
  <section class="card pm-share" id="pm-share">
    <h3>Kongsi borang kepada pelanggan</h3>
    ${num ? `<p class="ok pm-ok">✓ Salinan borang boleh dihantar ke WhatsApp <b>+${esc(num)}</b></p>`
          : `<div class="warn">Nombor WhatsApp Abe Din belum ditetapkan. Owner perlu isi di <b>Tetapan → WhatsApp Abe Din</b>.</div>`}
    <div class="pm-share-grid">
      <div>
        <label>Link borang</label>
        <div class="link" id="link">${esc(link)}</div>
        <div class="row"><button class="btn pri" data-act="copy">Salin link</button><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Buka borang</a></div>
      </div>
      <div>
        <label for="phone">Hantar terus ke WhatsApp pelanggan</label>
        <input id="phone" type="tel" inputmode="tel" value="${esc(S.phone)}" placeholder="cth: 012-345 6789">
        <div class="row"><a class="btn wa" id="send" href="${esc(toCustomer)}" target="_blank" rel="noopener">Hantar link</a><button class="btn" data-act="copymsg">Salin mesej</button></div>
        <div class="hint">Biarkan kosong untuk pilih kenalan dalam WhatsApp.</div>
      </div>
    </div>
    <details class="pm-how"><summary>Cara ia berfungsi</summary><ol><li>Staff kongsi link borang.</li><li>Pelanggan isi maklumat pemohon, pekerjaan, waris dan kereta.</li><li>Permohonan disimpan dalam sistem dan muncul di senarai atas.</li></ol></details>
  </section>`;
}



let applications = [];
let editingId = null;
let expandedId = null;
let clipboardSnapshot = null;
let viewFilter = 'all';
let busy = false;
const fieldNames={nama:'Nama',ic:'No. IC',tel:'Telefon',alamatTetap:'Alamat tetap',alamatSekarang:'Alamat sekarang',tempoh:'Tempoh menetap',tanggungan:'Tanggungan',kahwin:'Perkahwinan',bangsa:'Bangsa',agama:'Agama',rumah:'Rumah',pendidikan:'Pendidikan',email:'Emel',jenisKerja:'Jenis pekerjaan',pencenKasar:'Pencen kasar (RM)',majikan:'Majikan / syarikat',alamatMajikan:'Alamat majikan',jawatan:'Jawatan',mulaKerja:'Mula kerja',gred:'Gred',telPejabat:'Telefon pejabat',warisNama:'Nama waris',warisTel:'Telefon waris',warisHubungan:'Hubungan waris',warisAlamat:'Alamat waris',kereta:'Kereta diminati'};
const validRecordId = id => /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(String(id||''));
const getRecord = id => applications.find(x=>x.id===id);
const detailsOf = a => a.details && typeof a.details==='object' && !Array.isArray(a.details) ? a.details : {};
const recordText = a => [
  'ABE DIN AUTO | PERMOHONAN PELANGGAN',
  'Nama: '+(a.applicant_name||'-'),
  'Telefon: '+(a.applicant_phone||'-'),
  'Emel: '+(a.applicant_email||'-'),
  'Kereta: '+(a.car_interest||'-'),
  'Status: '+(a.read_at?'Sudah Baca':'Belum Baca'),
  'Tarikh: '+new Date(a.created_at).toLocaleString('ms-MY'),
  'Rujukan: '+a.id,
  'Dokumen: '+docsOf(a).length+' fail',
  ...Object.entries(fieldNames).map(([key,label])=>label+': '+(detailsOf(a)[key]??'-')),
  ...Object.entries(detailsOf(a)).filter(([key])=>!(key in fieldNames)).map(([key,value])=>key+': '+String(value))
].join('\n');
const snapshot = a => ({
  applicant_name:a.applicant_name||'',applicant_phone:a.applicant_phone||'',
  applicant_email:a.applicant_email||'',car_interest:a.car_interest||'',
  details:detailsOf(a)
});
function notify(message, error=false){
 const node=app?.querySelector('#app-feedback');
 if(!node)return;
 node.className=error?'warn':'ok';
 node.textContent=message;
}
function editForm(a){
 const d=detailsOf(a);
 const detailKeys=[...new Set([...Object.keys(fieldNames),...Object.keys(d)])].filter(k=>/^[a-zA-Z][a-zA-Z0-9_]*$/.test(k));
 const field=(name,label,value,type='text')=>'<label class="app-edit-field"><span>'+esc(label)+'</span><input name="'+esc(name)+'" type="'+type+'" value="'+esc(value??'')+'" '+(name==='applicant_name'?'required':'')+'></label>';
 return '<form class="app-edit" data-edit-form="'+esc(a.id)+'"><h4>Edit Permohonan</h4><p class="hint">Perubahan hanya disimpan selepas tekan Simpan. Paste tidak mengubah rekod secara automatik.</p>'+
  '<div class="app-fields">'+
  field('applicant_name','Nama pelanggan',a.applicant_name)+
  field('applicant_phone','Telefon pelanggan',a.applicant_phone,'tel')+
  field('applicant_email','Emel',a.applicant_email,'email')+
  field('car_interest','Kereta diminati',a.car_interest)+
  detailKeys.map(key=>field('detail_'+key,fieldNames[key]||key,d[key])).join('')+
  '</div><div class="app-actions"><button class="btn" type="button" data-op="paste" data-id="'+esc(a.id)+'">Paste dari clipboard</button><button class="btn pri" type="submit">Simpan</button><button class="btn" type="button" data-op="cancel" data-id="'+esc(a.id)+'">Batal</button></div></form>';
}
const groups=[['Pemohon',['nama','ic','tel','email','kahwin','tanggungan','bangsa','agama','pendidikan']],['Alamat',['alamatTetap','alamatSekarang','tempoh','rumah']],['Pekerjaan',['jenisKerja','pencenKasar','majikan','jawatan','gred','mulaKerja','telPejabat','alamatMajikan']],['Waris / Rujukan',['warisNama','warisHubungan','warisTel','warisAlamat']],['Kereta',['kereta']]];
// V133: dokumen sokongan (bucket peribadi permohonan-docs). URL bertandatangan 5 minit, dicache.
const DOC_T={ic_depan:'IC (depan)',ic_belakang:'IC (belakang)',lesen_depan:'Lesen (depan)',lesen_belakang:'Lesen (belakang)',bank:'Penyata bank',slip:'Slip gaji',ssm:'SSM',kad_pencen:'Kad pencen',slip_pencen:'Slip/penyata pencen',kwsp:'Penyata KWSP/EPF',bil_utiliti:'Bil utiliti'};
const docsOf=a=>Array.isArray(a.documents)?a.documents.filter(x=>x&&typeof x.path==='string'):[];
const signedCache=new Map();
function docsSection(a){
 const list=docsOf(a),edit=docEditId===a.id,owner=ctx.profile?.role==='owner';
 if(!list.length&&!edit)return '<div class="pm-dsec pm-docs"><h5>Dokumen sokongan</h5><p class="hint" style="margin:0">Tiada dokumen dilampirkan.</p><div class="app-actions"><button type="button" class="btn" data-op="editdocs" data-id="'+esc(a.id)+'">＋ Tambah dokumen</button></div></div>';
 const categories=[['Kad pengenalan (IC)',['ic_depan','ic_belakang'],'identity'],['Lesen memandu',['lesen_depan','lesen_belakang'],'license'],['Penyata bank',['bank'],'bank'],['Slip gaji',['slip'],'salary'],['Dokumen perniagaan (SSM)',['ssm'],'business'],['Dokumen pencen',['kad_pencen','slip_pencen'],'salary'],['KWSP / EPF',['kwsp'],'salary'],['Bil utiliti',['bil_utiliti'],'identity']];
 const order=Object.keys(DOC_T);
 const items=list.slice().sort((x,y)=>order.indexOf(x.slot)-order.indexOf(y.slot)||String(x.name).localeCompare(String(y.name),undefined,{numeric:true}));
 const known=new Set(categories.flatMap(c=>c[1]));
 const sections=categories.map(([title,slots,color])=>({title,color,items:items.filter(x=>slots.includes(x.slot))}));
 sections.push({title:'Dokumen lain',color:'other',items:items.filter(x=>!known.has(x.slot))});
 const card=x=>{
  const n=/-(\d{1,2})\./.exec(String(x.name||'')),pdf=x.mime==='application/pdf';
  const label=(DOC_T[x.slot]||x.slot)+((x.slot==='bank'||x.slot==='slip'||x.slot==='ssm'||x.slot==='kad_pencen'||x.slot==='slip_pencen'||x.slot==='kwsp'||x.slot==='bil_utiliti')&&n?' '+n[1]:'');
  return '<div class="pm-docwrap"><a class="pm-doc" data-doc-path="'+esc(x.path)+'" href="#" target="_blank" rel="noopener noreferrer"><span class="pm-doc-th">'+(pdf?'PDF':'<img alt="" hidden>')+'</span><span class="pm-doc-t">'+esc(label)+'<small>'+(pdf?'PDF · ':'')+esc(Math.max(1,Math.round((x.size||0)/1024)))+' KB</small></span></a>'+(edit&&owner?'<button type="button" class="pm-docx" data-op="deldoc" data-id="'+esc(a.id)+'" data-path="'+esc(x.path)+'" aria-label="Padam '+esc(label)+'">✕</button>':'')+'</div>';
 };
 const grouped=sections.filter(g=>g.items.length).map(g=>'<section class="pm-docgroup pm-docgroup-'+g.color+'"><div class="pm-docgroup-head"><h6>'+esc(g.title)+'</h6><span>'+g.items.length+' fail</span></div><div class="pm-doclist">'+g.items.map(card).join('')+'</div></section>').join('');
 return '<div class="pm-dsec pm-docs"><h5>Dokumen sokongan ('+list.length+')</h5><div class="pm-docgroups">'+grouped+'</div>'+
 (edit?'<div class="pm-docadd"><b>Tambah dokumen</b><label><span class="hint">Jenis dokumen</span><select data-docslot>'+Object.entries(DOC_T).map(([k,t])=>'<option value="'+k+'">'+esc(t)+'</option>').join('')+'</select></label>'+
   '<input type="file" data-docfile multiple accept="image/*,application/pdf"><p class="hint">Gambar atau PDF. Gambar dikecilkan secara automatik.'+(owner?' Tekan ✕ pada dokumen untuk memadamnya.':'')+'</p>'+
   '<div class="app-actions"><button type="button" class="btn pri" data-op="adddocs" data-id="'+esc(a.id)+'">Muat naik</button><button type="button" class="btn" data-op="editdocs" data-id="'+esc(a.id)+'">Selesai</button></div></div>':'')+
 (list.length?'<div class="app-actions"><button type="button" class="btn wa pm-share-docs" data-op="sharedocs" data-id="'+esc(a.id)+'">Hantar dokumen sahaja ke WhatsApp ('+list.length+' fail)</button></div><p class="hint">Hanya dokumen sokongan asal dikongsi, tanpa teks atau PDF maklumat pemohon. Kongsi hanya dengan penerima yang dibenarkan.</p><p class="pm-docshare-status" role="status" aria-live="polite"></p>':'')+
 '<div class="app-actions">'+(list.length?'<button type="button" class="btn pri" data-op="dldocs" data-id="'+esc(a.id)+'">⬇ Muat turun semua</button>':'')+
 (edit?'':'<button type="button" class="btn" data-op="editdocs" data-id="'+esc(a.id)+'">✎ Edit / tambah dokumen</button>')+
 (owner&&list.length&&!edit?'<button type="button" class="btn app-delete" data-op="deldocs" data-id="'+esc(a.id)+'">Padam semua dokumen</button>':'')+'</div></div>';
}
let docEditId=null;
const docNum=(list,slot)=>list.filter(x=>x.slot===slot).reduce((m,x)=>{const n=/-(\d{1,2})\./.exec(String(x.name||''));return Math.max(m,n?+n[1]:0)},0);
async function toJpeg(file){
 let src;try{src=await createImageBitmap(file,{imageOrientation:'from-image'})}catch(_){
  src=await new Promise((res,rej)=>{const u=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(u);res(img)};img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('Format gambar tidak disokong: '+file.name))};img.src=u});}
 const w=src.width||src.naturalWidth,h=src.height||src.naturalHeight,k=Math.min(1,2000/Math.max(w,h));
 const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(src,0,0,c.width,c.height);if(src.close)src.close();
 const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));if(!b)throw new Error('Gambar tidak dapat diproses: '+file.name);return b;
}
async function addStaffDocs(a,slot,files){
 if(!DOC_T[slot])throw new Error('Jenis dokumen tidak sah.');
 if(!files.length)throw new Error('Pilih fail dahulu.');
 const list=docsOf(a).slice();let n=docNum(list,slot);
 for(const file of files){
  const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name||'');
  let blob=file,mime='application/pdf',ext='pdf';
  if(!pdf){blob=await toJpeg(file);mime='image/jpeg';ext='jpg'}
  if(blob.size>8*1024*1024)throw new Error((file.name||'Fail')+' melebihi 8 MB.');
  if(++n>99)throw new Error('Terlalu banyak fail untuk '+DOC_T[slot]+'.');
  const name=slot+'-'+n+'.'+ext,path=a.id+'/'+name;
  notify('Memuat naik '+(file.name||name)+'…');
  const {error}=await ctx.client.storage.from('permohonan-docs').upload(path,blob,{contentType:mime,upsert:false});
  if(error)throw new Error('Muat naik gagal: '+(error.message||''));
  list.push({slot,name,path,mime,size:blob.size,added_by:ctx.profile?.id||null,added_at:new Date().toISOString()});
 }
 await updateApplication(a,{documents:list},files.length+' dokumen ditambah.');
}
const safeName=s=>String(s||'pemohon').replace(/[^A-Za-z0-9 _-]+/g,'').trim().replace(/\s+/g,'_').slice(0,40)||'pemohon';
// Prepare original stored files only on explicit request. Never share storage URLs.
let preparedDocs=null;
function clearPreparedDocs(){if(preparedDocs){clearTimeout(preparedDocs.timer);preparedDocs=null}}
function shareStatus(button,message){const node=button.closest('.pm-docs,.pm-detail-actions')?.querySelector('.pm-docshare-status');if(node)node.textContent=message}
function shareDocName(x,used){
 const raw=String(x.name||x.path.split('/').pop()||'dokumen');
 const ext=(raw.match(/\.([a-z0-9]+)$/i)||[])[1]||({ 'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[x.mime]||'bin');
 const n=raw.match(/-(\d+)\.[^.]+$/);
 const base=String(DOC_T[x.slot]||raw.replace(/\.[^.]+$/,'')).replace(/[^a-zA-Z0-9 _-]/g,'').trim().replace(/\s+/g,'_')||'Dokumen';
 let name=base+(DOC_T[x.slot]&&n?'_'+n[1]:'')+'.'+ext,idx=2;
 while(used.has(name))name=base+(DOC_T[x.slot]&&n?'_'+n[1]:'')+'_'+idx+++'.'+ext;
 used.add(name);return name;
}
// Local, private PDF attachment: keep every field even when the share target drops text.
let applicantPdfLibPromise=null;
function applicantPdfLib(){
 if(window.PDFLib)return Promise.resolve(window.PDFLib);
 if(!applicantPdfLibPromise)applicantPdfLibPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/assets/vendor/pdf-lib.min.js';
  script.onload=()=>window.PDFLib?resolve(window.PDFLib):reject(new Error('Pustaka PDF tidak tersedia.'));
  script.onerror=()=>{script.remove();reject(new Error('Pustaka PDF gagal dimuatkan.'))};
  document.head.appendChild(script);
 }).catch(e=>{applicantPdfLibPromise=null;throw e});
 return applicantPdfLibPromise;
}
function applicantShareSections(a){
 const d=detailsOf(a),current={nama:a.applicant_name,tel:a.applicant_phone,email:a.applicant_email,kereta:a.car_interest};
 const fmt=v=>v==null||v===''?'-':typeof v==='object'?JSON.stringify(v):String(v);
 const value=k=>fmt(current[k]??d[k]);
 const labels={nama:'Nama penuh',ic:'No. kad pengenalan',tel:'No. telefon',email:'Emel',kahwin:'Status perkahwinan',mulaKerja:'Tarikh mula kerja',warisTel:'No. telefon waris'};
 const label=k=>labels[k]||fieldNames[k]||k;
 const sections=[{title:'Ringkasan permohonan',rows:[['Rujukan',fmt(a.id)],['Tarikh permohonan',new Date(a.created_at).toLocaleString('ms-MY',{timeZone:'Asia/Kuala_Lumpur'})],['Dokumen sokongan',docsOf(a).length+' fail']]}];
 const layout=[['Maklumat peribadi',['nama','ic','tel','email','kahwin','tanggungan','bangsa','agama','pendidikan']],['Maklumat alamat',['alamatTetap','alamatSekarang','tempoh','rumah']],['Maklumat pekerjaan / perniagaan',['jenisKerja','pencenKasar','majikan','jawatan','gred','mulaKerja','telPejabat','alamatMajikan']],['Maklumat waris / rujukan',['warisNama','warisHubungan','warisTel','warisAlamat']],['Maklumat kenderaan',['kereta']]];
 const known=new Set(layout.flatMap(g=>g[1]));
 for(const [title,keys] of layout)sections.push({title,rows:keys.map(k=>[label(k),value(k)])});
 const extra=Object.keys(d).filter(k=>!known.has(k));
 if(extra.length)sections.push({title:'Maklumat tambahan',rows:extra.map(k=>[label(k),value(k)])});
 const differences=Object.keys(current).filter(k=>current[k]!=null&&d[k]!=null&&String(current[k])!==String(d[k]));
 if(differences.length)sections.push({title:'Maklumat asal borang',rows:differences.map(k=>[label(k),fmt(d[k])])});
 return sections;
}
function applicantShareText(a){
 const sections=applicantShareSections(a).filter(section=>section.title!=='Ringkasan permohonan');
 return ['*ABE DIN AUTO*','*BORANG PERMOHONAN PELANGGAN*',...sections.map((section,i)=>'──────────────\n*'+String(i+1).padStart(2,'0')+'. '+section.title.toUpperCase()+'*\n\n'+section.rows.map(([label,value])=>'*'+label+':* '+value.replace(/\r\n|\r|\n/g,'\n    ')).join('\n')),'──────────────','_Sulit • Untuk urusan permohonan yang dibenarkan sahaja._'].join('\n\n');
}
async function applicantDetailsPdf(a){
 const lib=await applicantPdfLib(),pdf=await lib.PDFDocument.create();
 const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;
 const g=canvas.getContext('2d');if(!g)throw new Error('PDF maklumat pemohon tidak dapat dijana.');
 const left=72,right=1168,labelX=90,valueX=485,labelWidth=370,valueWidth=660,bottom=1610;
 const font=(size,bold=false)=>(bold?'bold ':'')+size+'px Arial,sans-serif';
 let y=0,pageNo=0;
 const start=()=>{pageNo++;g.fillStyle='#fff';g.fillRect(0,0,1240,1754);g.fillStyle='#18212b';g.fillRect(0,0,1240,140);g.fillStyle='#d8ad57';g.fillRect(0,140,1240,7);g.font=font(38,true);g.fillText('ABE DIN AUTO',left,65);g.fillStyle='#fff';g.font=font(27);g.fillText('BORANG PERMOHONAN PELANGGAN',left,108);y=185};
 const flush=async()=>{g.fillStyle='#d9dee5';g.fillRect(left,1650,right-left,2);g.fillStyle='#667085';g.font=font(22);g.fillText('SULIT  |  Untuk urusan permohonan yang dibenarkan sahaja',left,1690);g.textAlign='right';g.fillText('Halaman '+pageNo,right,1690);g.textAlign='left';const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('Gagal menjana halaman PDF.');const img=await pdf.embedPng(await blob.arrayBuffer());const page=pdf.addPage([595.28,841.89]);page.drawImage(img,{x:0,y:0,width:595.28,height:841.89})};
 function wrap(value,maxWidth,f){
  g.font=f;const lines=[];
  for(const paragraph of String(value).replace(/\r\n|\r/g,'\n').split('\n')){
   if(!paragraph){lines.push('');continue}
   let row='';
   for(const part of paragraph.split(/(\s+)/u)){
    if(!part)continue;
    if(row&&g.measureText(row+part).width>maxWidth){lines.push(row.trimEnd());row=''}
    if(!row&&!part.trim())continue;
    for(const ch of part){if(row&&g.measureText(row+ch).width>maxWidth){lines.push(row.trimEnd());row=''}row+=ch}
   }
   if(row)lines.push(row.trimEnd());
  }
  return lines.length?lines:[''];
 }
 function heading(title,index,continued=false){
  g.fillStyle='#eef1f5';g.fillRect(left,y,right-left,50);g.fillStyle='#b88a35';g.fillRect(left,y,7,50);g.fillStyle='#202b38';g.font=font(26,true);g.fillText(String(index+1).padStart(2,'0')+'  '+title+(continued?' (samb.)':''),labelX,y+34);y+=57;
 }
 start();
 const sections=applicantShareSections(a);
 for(let si=0;si<sections.length;si++){
  const section=sections[si];
  if(y+120>bottom){await flush();start()}
  heading(section.title,si);
  for(let ri=0;ri<section.rows.length;ri++){
   const [label,value]=section.rows[ri],lf=font(24,true),vf=font(25);
   const labels=wrap(label,labelWidth,lf),values=wrap(value,valueWidth,vf);
   const total=Math.max(labels.length,values.length);
   const lineH=35,pad=11;
   let offset=0;
   // Keep normal rows intact; split exceptionally long rows across pages.
   const fullHeight=total*lineH+2*pad;
   if(y+fullHeight>bottom&&fullHeight<=bottom-185-57){await flush();start();heading(section.title,si,true)}
   while(offset<total){
    if(y+lineH+2*pad>bottom){await flush();start();heading(section.title,si,true)}
    const capacity=Math.floor((bottom-y-2*pad)/lineH),count=Math.min(total-offset,capacity),h=count*lineH+2*pad;
    g.fillStyle=ri%2===0?'#f9fafb':'#ffffff';g.fillRect(left,y,right-left,h);
    g.fillStyle='#e3e7ed';g.fillRect(left,y+h-1,right-left,1);
    g.font=lf;g.fillStyle='#465467';
    for(let k=0;k<count;k++)if(labels[offset+k]!==undefined)g.fillText(labels[offset+k],labelX,y+pad+26+k*lineH);
    g.font=vf;g.fillStyle='#18212b';
    for(let k=0;k<count;k++)if(values[offset+k]!==undefined)g.fillText(values[offset+k],valueX,y+pad+26+k*lineH);
    y+=h;offset+=count;
   }
  }
  y+=19;
 }
 await flush();
 const bytes=await pdf.save();return new File([bytes],'00_Maklumat_Pemohon_'+safeName(a.applicant_name)+'.pdf',{type:'application/pdf'});
}
async function getShareFiles(a,button){
 const list=docsOf(a),client=ctx.client,used=new Set();
 const {data,error}=await client.storage.from('permohonan-docs').createSignedUrls(list.map(x=>x.path),300);
 if(error||!Array.isArray(data))throw new Error('Gagal menyediakan dokumen.');
 const urls=list.map(x=>data.find(y=>y.path===x.path)?.signedUrl);
 if(urls.some(u=>!u))throw new Error('Ada dokumen tidak dapat diakses. Tiada fail dikongsi.');
 const names=list.map(x=>shareDocName(x,used)),files=[];
 for(let i=0;i<list.length;i+=4){
  if(!button.isConnected)throw new Error('Paparan telah berubah. Cuba semula.');
  const batch=await Promise.all(list.slice(i,i+4).map(async(x,j)=>{
   const response=await fetch(urls[i+j],{cache:'no-store'});
   if(!response.ok)throw new Error('Gagal membaca '+names[i+j]+'. Tiada fail dikongsi.');
   const blob=await response.blob();
   return new File([blob],names[i+j],{type:x.mime||blob.type||'application/octet-stream'});
  }));
  files.push(...batch);
  shareStatus(button,'Menyediakan '+files.length+'/'+list.length+' fail…');
 }
 return files;
}
// Copy on an explicit staff action; do not expose private applicant details in a URL.
async function copyApplicantShareText(text){
 if(navigator.clipboard?.writeText){
  try{await navigator.clipboard.writeText(text);return true}catch(_){}
 }
 let node;
 const active=document.activeElement;
 try{
  node=document.createElement('textarea');node.value=text;node.readOnly=true;
  node.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(node);node.select();node.setSelectionRange(0,node.value.length);
  return document.execCommand('copy')===true;
 }catch(_){return false}
 finally{node?.remove();try{active?.focus({preventScroll:true})}catch(_){}}
}
async function shareAllDocs(a,button){
 const list=docsOf(a),original='Hantar dokumen sahaja ke WhatsApp ('+list.length+' fail)';
 const fallback='Peranti ini tidak menyokong perkongsian semua fail serentak. Gunakan Muat turun semua, kemudian lampirkan dokumen sokongan asal sahaja secara manual.';
 const key=JSON.stringify([a.id,ctx.profile?.id,list.map(x=>[x.path,x.name,x.size,x.added_at])]);
 if(!list.length)return;
 if(!navigator.share||!navigator.canShare||typeof File!=='function'){shareStatus(button,fallback);return}
 let files=preparedDocs?.key===key&&preparedDocs.button===button?preparedDocs.files:null;
 const alreadyReady=!!files;
 clearPreparedDocs();
 button.disabled=true;
 try{
  if(!files){button.textContent='Menyediakan dokumen…';files=await getShareFiles(a,button)}
  if(!button.isConnected||expandedId!==a.id)return;
  if(files.length!==list.length)throw new Error('Dokumen tidak lengkap. Tiada fail dikongsi.');
  if(!navigator.canShare({files})){shareStatus(button,fallback);return}
  const ready=()=>{
   const state={key,button,files};
   state.timer=setTimeout(()=>{if(preparedDocs===state){clearPreparedDocs();if(button.isConnected){button.textContent=original;shareStatus(button,'Fail sementara tamat tempoh. Tekan untuk sediakan semula.')}}},60000);
   preparedDocs=state;button.textContent='Buka WhatsApp / Kongsi ('+files.length+' fail)';
   shareStatus(button,'Semua dokumen sedia. Tekan sekali lagi, pilih WhatsApp dan penerima yang dibenarkan.');
  };
  if(navigator.userActivation?.isActive===false){ready();return}
  try{
   await navigator.share({files});
   shareStatus(button,'Fail diserahkan kepada menu perkongsian. Semak penghantaran dalam WhatsApp.');
  }catch(e){
   if(e.name==='AbortError'){shareStatus(button,'Perkongsian dibatalkan.');return}
   if(e.name==='NotAllowedError'&&!alreadyReady){ready();return}
   shareStatus(button,fallback);
  }
 }catch(e){shareStatus(button,(e.message||'Gagal menyediakan dokumen. Tiada fail dikongsi.'))}
 finally{button.disabled=false;if(preparedDocs?.button!==button)button.textContent=original}
}
async function downloadAllDocs(a,button){
 const list=docsOf(a);if(!list.length)return;
 const old=button.textContent;
 const {data,error}=await ctx.client.storage.from('permohonan-docs').createSignedUrls(list.map(x=>x.path),300);
 if(error||!Array.isArray(data))throw new Error('Pautan dokumen tidak dapat dibuat.');
 const JSZip=(await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm')).default;
 const zip=new JSZip(),used=new Set();
 const detailsPdf=await applicantDetailsPdf(a);
 zip.file(detailsPdf.name,await detailsPdf.arrayBuffer());
 for(let i=0;i<list.length;i++){
  button.textContent='Memuat turun '+(i+1)+'/'+list.length+'…';
  const x=list[i],u=data.find(r=>r.path===x.path)?.signedUrl;if(!u)throw new Error('Dokumen tidak lengkap. ZIP tidak dimuat turun.');
  const r=await fetch(u);if(!r.ok)throw new Error('Gagal memuat turun '+x.name);
  const n=/-(\d{1,2})\.([a-z]+)$/.exec(x.name||'');let fname=(DOC_T[x.slot]||x.slot).replace(/[()]/g,'').trim().replace(/\s+/g,'_')+(n?'_'+n[1]+'.'+n[2]:'_'+x.name);
  while(used.has(fname))fname='1_'+fname;used.add(fname);
  zip.file(fname,await r.blob());
 }
 button.textContent='Menyediakan ZIP…';
 const blob=await zip.generateAsync({type:'blob'});
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='Dokumen_'+safeName(a.applicant_name)+'_'+a.id.slice(0,8).toUpperCase()+'.zip';
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 notify('ZIP maklumat pemohon dan '+list.length+' dokumen dimuat turun.');
}
async function hydrateDocs(){
 if(!expandedId||!app||!ctx.client)return;
 const a=getRecord(expandedId),list=a?docsOf(a):[];if(!list.length)return;
 const now=Date.now(),need=list.map(x=>x.path).filter(p=>{const c=signedCache.get(p);return !c||c.exp<now+30000});
 if(need.length){
  const {data,error}=await ctx.client.storage.from('permohonan-docs').createSignedUrls(need,300);
  if(!error&&Array.isArray(data))data.forEach(r=>{if(r&&r.signedUrl&&r.path)signedCache.set(r.path,{url:r.signedUrl,exp:now+300000})});
 }
 app.querySelectorAll('a.pm-doc[data-doc-path]').forEach(el=>{
  const c=signedCache.get(el.dataset.docPath);if(!c)return;
  el.href=c.url;const img=el.querySelector('img');if(img&&img.getAttribute('src')!==c.url){img.src=c.url;img.hidden=false}
 });
}
function detailView(a){
 const d=detailsOf(a),known=new Set(groups.flatMap(g=>g[1]));
 const extra=Object.keys(d).filter(k=>!known.has(k)&&d[k]!==''&&d[k]!=null);
 const sec=(t,keys)=>{const rows=keys.filter(k=>d[k]!==undefined&&d[k]!==''&&d[k]!=null);if(!rows.length)return '';return '<div class="pm-dsec"><h5>'+esc(t)+'</h5><dl>'+rows.map(k=>'<div><dt>'+esc(fieldNames[k]||k)+'</dt><dd>'+esc(d[k])+'</dd></div>').join('')+'</dl></div>'};
 return '<div class="pm-detail">'+groups.map(g=>sec(g[0],g[1])).join('')+(extra.length?sec('Lain-lain',extra):'')+'<div class="pm-detail-actions"><div class="app-actions"><button type="button" class="btn pm-copy-detail" data-op="copysharetext" data-id="'+esc(a.id)+'">▣ Salin teks penuh pemohon</button><button type="button" class="btn wa" data-op="sharetextonly" data-id="'+esc(a.id)+'">WhatsApp teks sahaja</button></div><p class="hint">Salin atau kongsi teks dengan tajuk dan label tebal. Untuk lampiran, gunakan butang kongsi di bahagian dokumen sokongan.</p><p class="pm-docshare-status" role="status" aria-live="polite"></p></div>'+docsSection(a)+'<p class="hint">Rujukan: '+esc(a.id)+'</p></div>';
}
function ago(t){const s=(Date.now()-new Date(t))/1000;if(s<3600)return Math.max(1,Math.round(s/60))+' min lalu';if(s<86400)return Math.round(s/3600)+' jam lalu';if(s<172800)return 'Semalam';return new Date(t).toLocaleDateString('ms-MY',{day:'numeric',month:'short',year:'numeric'})}
// V169: kesan permohonan pendua (telefon / No. IC sama) dan tidak lengkap (tiada dokumen).
const digits=v=>String(v||'').replace(/\D/g,'');
const normPhone=v=>{let d=digits(v);if(d.startsWith('60'))d=d.slice(2);return d.replace(/^0+/,'')};
function completeness(a){const d=a.details&&typeof a.details==='object'?a.details:{};return docsOf(a).length*1000+Object.values(d).filter(x=>x!==''&&x!=null).length}
const DOC_LABEL={ic_depan:'IC (depan)',ic_belakang:'IC (belakang)',lesen_depan:'Lesen memandu (depan)',slip:'Slip gaji (3 bulan terkini)',bank:'Penyata bank (3 bulan terkini)',ssm:'Dokumen SSM / pendaftaran perniagaan',kad_pencen:'Kad pencen',slip_pencen:'Slip pencen'};
function requiredSlots(a){
 const d=a.details&&typeof a.details==='object'?a.details:{};
 const job=String(d.jenisKerja||'').toLowerCase();
 const base=['ic_depan','ic_belakang','lesen_depan'];
 if(job.includes('pencen')||(d.pencenKasar&&!d.majikan))return base.concat(['kad_pencen','slip_pencen']);
 if(job.includes('niaga')||job.includes('sendiri'))return base.concat(['ssm','bank']);
 return base.concat(['slip','bank']);
}
function missingDocs(a){const have=new Set(docsOf(a).map(x=>x.slot));return requiredSlots(a).filter(k=>!have.has(k))}
function docFollowText(a,miss){
 const car=a.car_interest?' untuk kereta '+a.car_interest:'';
 const name=String(a.applicant_name||'').trim();
 return 'Salam '+(name?name+', ':'')+'saya dari Abe Din Auto. Terima kasih kerana memohon'+car+'.\n\nUntuk kami teruskan proses permohonan, mohon hantarkan dokumen yang masih belum lengkap:\n'+miss.map(k=>'• '+(DOC_LABEL[k]||k)).join('\n')+'\n\nBoleh terus hantar gambar yang jelas di WhatsApp ini. Tak perlu isi borang semula. Terima kasih 🙏';
}
async function recordDocFollowup(id){
 const a=getRecord(id);if(!a)return;
 const at=new Date().toISOString(),cnt=(a.doc_followup_count||0)+1;
 const {error}=await ctx.client.from('buyer_applications').update({doc_followup_at:at,doc_followup_count:cnt}).eq('id',id).is('deleted_at',null);
 if(error){notify('Gagal rekod follow-up: '+error.message,true);return}
 a.doc_followup_at=at;a.doc_followup_count=cnt;renderApplications();
}
function computeFlags(list){
 const flags=new Map(list.map(a=>{const m=missingDocs(a);return [a.id,{dup:false,keep:null,incomplete:m.length>0,missing:m}]}));
 const parent=new Map(list.map(a=>[a.id,a.id]));
 const find=x=>{while(parent.get(x)!==x){parent.set(x,parent.get(parent.get(x)));x=parent.get(x)}return x};
 const seen=new Map();
 for(const a of list){
  const d=a.details&&typeof a.details==='object'?a.details:{};
  const keys=[];const ph=normPhone(a.applicant_phone||d.tel);if(ph.length>=8)keys.push('p'+ph);
  const ic=digits(d.ic);if(ic.length>=10)keys.push('i'+ic);
  for(const k of keys){if(seen.has(k))parent.set(find(a.id),find(seen.get(k)));else seen.set(k,a.id)}
 }
 const groups=new Map();
 for(const a of list){const r=find(a.id);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(a)}
 for(const g of groups.values()){
  if(g.length<2)continue;
  const best=g.slice().sort((x,y)=>completeness(y)-completeness(x)||new Date(y.created_at)-new Date(x.created_at))[0];
  for(const a of g){if(a.id!==best.id){const f=flags.get(a.id);f.dup=true;f.keep=best}}
 }
 return flags;
}
async function archiveDuplicates(btn){
 const flags=computeFlags(applications);const ids=applications.filter(a=>flags.get(a.id)?.dup).map(a=>a.id);
 if(!ids.length||busy)return;
 if(!confirm('Arkibkan '+ids.length+' permohonan pendua?\n\nYang paling lengkap bagi setiap pelanggan dikekalkan. Rekod diarkib (disembunyikan daripada senarai), bukan dipadam dari pangkalan data.'))return;
 busy=true;btn.disabled=true;let ok=0,fail='';
 try{for(const id of ids){const {error}=await ctx.client.rpc('archive_buyer_application',{p_id:id});if(error){fail=error.message;break}ok++}}
 finally{busy=false;btn.disabled=false}
 notify(fail?ok+' diarkibkan, kemudian berhenti: '+fail:ok+' permohonan pendua diarkibkan.',!!fail);
 viewFilter='all';await loadApplications();
}
function renderApplications(){
 clearPreparedDocs();
 const target=app?.querySelector('#applications');if(!target)return;
 const q=String(S.q||'').trim().toLowerCase();
 const base=q?applications.filter(a=>[a.applicant_name,a.applicant_phone,a.car_interest,a.applicant_email].some(x=>String(x||'').toLowerCase().includes(q))):applications;
 const flags=computeFlags(applications);
 const rows=base.filter(a=>{const f=flags.get(a.id)||{};return viewFilter==='all'||(viewFilter==='unread'?!a.read_at:viewFilter==='read'?!!a.read_at:viewFilter==='dup'?f.dup:viewFilter==='incomplete'?f.incomplete:true)});
 const unread=applications.filter(a=>!a.read_at).length;
 const n={all:applications.length,unread,read:applications.length-unread,dup:applications.filter(a=>flags.get(a.id)?.dup).length,incomplete:applications.filter(a=>flags.get(a.id)?.incomplete).length};
 app.querySelectorAll('[data-n]').forEach(b=>b.textContent=n[b.dataset.n]);
 const count=app.querySelector('#applications-count');if(count)count.textContent=q?rows.length+' padanan untuk "'+S.q+'"':'';
 const dupbar=app.querySelector('#pm-dupbar');if(dupbar)dupbar.innerHTML=viewFilter==='dup'&&n.dup?'<div class="pm-dupbar"><span><b>'+n.dup+' pendua</b> (telefon atau No. IC sama). Yang paling lengkap dikekalkan.</span><button type="button" class="btn pri" data-act="archive-dups">Arkib semua pendua</button></div>':'';
 app.querySelectorAll('[data-app-filter]').forEach(b=>b.classList.toggle('on',b.dataset.appFilter===viewFilter));
 target.innerHTML=rows.length?(globalThis.adaPg?globalThis.adaPg.rows('apps',rows,renderApplications):rows).map(a=>{
  const isUnread=!a.read_at,open=expandedId===a.id;
  const phone=msisdn(a.applicant_phone);
  const text='Salam '+(a.applicant_name||'')+', saya dari Abe Din Auto berkenaan permohonan kereta '+(a.car_interest||'')+'.';
  const wa=phone?'https://wa.me/'+phone+'?text='+encodeURIComponent(text):'';
  const fl=flags.get(a.id)||{};
  const ini=String(a.applicant_name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();
  return '<article class="pm-item'+(isUnread?' is-new':'')+(open?' is-open':'')+'">'+
   '<div class="pm-top"><span class="pm-av">'+esc(ini)+'</span><div class="pm-main"><div class="pm-name"><b>'+esc(a.applicant_name||'-')+'</b>'+(isUnread?'<span class="app-read unread">Baru</span>':'')+(fl.dup?'<span class="pm-flag dup">Pendua</span>':'')+(fl.incomplete?'<span class="pm-flag inc">'+(docsOf(a).length?'Dokumen kurang ('+fl.missing.length+')':'Tiada dokumen')+'</span>':'')+(fl.incomplete&&a.doc_followup_at?'<span class="pm-flag fu">Diminta '+esc(ago(a.doc_followup_at))+(a.doc_followup_count>1?' ×'+a.doc_followup_count:'')+'</span>':'')+'</div>'+
   (fl.dup&&fl.keep?'<p class="pm-dupnote">Rekod lebih lengkap: '+esc(fl.keep.applicant_name||'-')+' · '+esc(ago(fl.keep.created_at))+(docsOf(fl.keep).length?' · '+docsOf(fl.keep).length+' dokumen':'')+'</p>':'')+
   '<div class="pm-meta">'+(a.car_interest?'<span class="pm-car">🚗 '+esc(a.car_interest)+'</span>':'')+(a.applicant_phone?'<span>📞 '+esc(a.applicant_phone)+'</span>':'')+(docsOf(a).length?'<span>📎 '+docsOf(a).length+' dokumen</span>':'')+'<span>🕒 '+esc(ago(a.created_at))+'</span></div></div></div>'+
   '<div class="pm-act">'+(wa?'<a class="btn wa" href="'+esc(wa)+'" target="_blank" rel="noopener noreferrer">WhatsApp</a>':'<button class="btn" disabled>Tiada telefon</button>')+
   (fl.incomplete&&phone&&!fl.dup?'<a class="btn docwa" data-docwa="'+esc(a.id)+'" href="https://wa.me/'+phone+'?text='+encodeURIComponent(docFollowText(a,fl.missing))+'" target="_blank" rel="noopener noreferrer">📎 '+(a.doc_followup_at?'Ingatkan dokumen':'Minta dokumen')+'</a>':'')+
   '<button type="button" class="btn'+(open?' on':'')+'" data-op="view" data-id="'+esc(a.id)+'">'+(open?'Tutup':'Lihat butiran')+'</button>'+
   '<button type="button" class="btn '+(isUnread?'pri':'')+'" data-op="read" data-id="'+esc(a.id)+'">'+(isUnread?'✓ Sudah baca':'Belum baca')+'</button>'+
   '<details class="pm-more"><summary class="btn" aria-label="Lagi">⋯</summary><div class="pm-menu">'+
    '<button type="button" class="btn" data-op="edit" data-id="'+esc(a.id)+'">Edit</button>'+
    '<button type="button" class="btn" data-op="copy" data-id="'+esc(a.id)+'">Copy</button>'+
    '<button type="button" class="btn" data-op="paste" data-id="'+esc(a.id)+'">Paste</button>'+
    '<button type="button" class="btn app-delete" data-op="delete" data-id="'+esc(a.id)+'">Padam</button></div></details></div>'+
   (open?detailView(a):'')+(editingId===a.id?editForm(a):'')+'</article>';
 }).join('')+(globalThis.adaPg?globalThis.adaPg.nav('apps',rows.length):''):'<div class="pm-empty">'+(applications.length?(q?'Tiada padanan untuk carian ini.':'Tiada permohonan bagi status ini.'):'Belum ada permohonan diterima. Kongsi borang kepada pelanggan di bawah.')+'</div>';
 hydrateDocs().catch(()=>{});
}

async function loadApplications(){
 const target=app?.querySelector('#applications');
 if(!target||!ctx.client)return;
 target.textContent='Memuatkan rekod…';
 const {data,error}=await ctx.client.from('buyer_applications')
   .select('id,created_at,applicant_name,applicant_phone,applicant_email,car_interest,details,status,read_at,read_by,documents,doc_followup_at,doc_followup_count')
   .is('deleted_at',null).order('created_at',{ascending:false}).limit(300);
 if(!app?.contains(target))return;
 if(error){target.textContent='Rekod tidak dapat dimuatkan: '+(error.message||'Semak akses staff.');return;}
 applications=data||[];
 if(editingId&&!getRecord(editingId))editingId=null;
 if(expandedId&&!getRecord(expandedId))expandedId=null;
 renderApplications();
}
async function updateApplication(a,patch,message){
 const query=ctx.client.from('buyer_applications').update(patch,{count:'exact'}).eq('id',a.id).is('deleted_at',null);
 // Archived rows leave the SELECT scope immediately; do not ask PostgREST
 // to SELECT them back after a soft delete.
 const {error,count}=await query;
 if(error)throw error;
 if(count===0)throw new Error('Rekod tidak berubah. Semak kebenaran akses.');
 notify(message);
 await loadApplications();
}
async function handleApplicationAction(button){
 const op=button.dataset.op,id=button.dataset.id;
 const a=getRecord(id);if(!a||!validRecordId(id)||busy)return;
 if(op==='view'){expandedId=expandedId===id?null:id;renderApplications();return;}
 if(op==='edit'){editingId=editingId===id?null:id;renderApplications();return;}
 if(op==='cancel'){editingId=null;renderApplications();return;}
 if(op==='copy'){
  clipboardSnapshot=snapshot(a);
  await copy(recordText(a),button);
  notify('Maklumat permohonan disalin. Paste boleh digunakan untuk mengisi borang Edit.');return;
 }
 if(op==='paste'){
  editingId=id;renderApplications();
  let saved=clipboardSnapshot;
  // Clipboard permission may be unavailable on iPhone. In that case reuse the last
  // record explicitly copied inside this module, rather than altering saved data.
  if(!saved&&navigator.clipboard?.readText){
   try{
    const input=await navigator.clipboard.readText();
    const parsed=JSON.parse(input);
    if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))saved=parsed;
   }catch(_){}
  }
  if(!saved){notify('Tiada data Copy yang boleh ditampal. Tekan Copy pada rekod dahulu.',true);return;}
  const form=app.querySelector('[data-edit-form="'+id+'"]');
  if(!form)return;
  for(const [key,value] of Object.entries(saved)){
   if(key==='details'&&value&&typeof value==='object'&&!Array.isArray(value)){
    for(const [k,v] of Object.entries(value)){
     const field=form.elements.namedItem('detail_'+k);
     if(field)field.value=String(v??'');
    }
   }else{
    const field=form.elements.namedItem(key);
    if(field)field.value=String(value??'');
   }
  }
  notify('Data ditampal ke borang Edit. Semak dahulu, kemudian tekan Simpan.');
  return;
 }
 if(op==='delete'){
  if(!confirm('Padam permohonan '+a.applicant_name+' daripada senarai? Rekod akan diarkibkan untuk audit.'))return;
  if(!confirm('Sahkan sekali lagi: rekod akan hilang daripada senarai aktif. Teruskan?'))return;
 }
 if(op==='editdocs'){docEditId=docEditId===id?null:id;expandedId=id;renderApplications();return;}
 if(op==='sharetextonly'){
  busy=true;button.disabled=true;
  try{
   const text=applicantShareText(a);
   if(navigator.share&&(!navigator.canShare||navigator.canShare({text}))){
    try{await navigator.share({text});shareStatus(button,'Teks pemohon diserahkan ke menu perkongsian. Pilih WhatsApp dan penerima yang dibenarkan.');return}
    catch(e){if(e.name==='AbortError'){shareStatus(button,'Perkongsian dibatalkan.');return}}
   }
   const copied=await copyApplicantShareText(text);
   shareStatus(button,copied?'Teks penuh disalin. Buka WhatsApp, pilih penerima yang dibenarkan dan Paste.':'Perkongsian teks tidak disokong. Gunakan butang Salin teks penuh pemohon dan semak kebenaran clipboard.');
  }catch(e){shareStatus(button,'Gagal berkongsi teks. Gunakan butang Salin teks penuh pemohon.')}
  finally{busy=false;button.disabled=false}
  return;
 }
 if(op==='copysharetext'){busy=true;button.disabled=true;try{const ok=await copyApplicantShareText(applicantShareText(a));shareStatus(button,ok?'Teks lengkap pemohon disalin. Paste dalam ruang mesej WhatsApp.':'Teks tidak dapat disalin. Semak kebenaran clipboard browser atau gunakan PDF maklumat pemohon.')}finally{busy=false;button.disabled=false}return;}
 if(op==='sharedocs'){busy=true;try{await shareAllDocs(a,button)}finally{busy=false}return;}
 if(op==='dldocs'||op==='adddocs'||op==='deldoc'){
  if(op==='deldoc'&&(ctx.profile?.role!=='owner'||!confirm('Padam dokumen ini? Fail tidak boleh dipulihkan.')))return;
  busy=true;button.disabled=true;const old=button.textContent;
  try{
   if(op==='dldocs')await downloadAllDocs(a,button);
   else if(op==='adddocs'){
    const box=button.closest('.pm-docadd');button.textContent='Memuat naik…';
    await addStaffDocs(a,box.querySelector('[data-docslot]').value,[...(box.querySelector('[data-docfile]').files||[])]);
   }else{
    const path=button.dataset.path;
    const {error:re}=await ctx.client.storage.from('permohonan-docs').remove([path]);if(re)throw re;
    signedCache.delete(path);
    await updateApplication(a,{documents:docsOf(a).filter(x=>x.path!==path)},'Dokumen dipadam.');
   }
  }catch(e){notify(e.message||String(e),true)}
  finally{busy=false;button.disabled=false;if(button.isConnected)button.textContent=old}
  return;
 }
 if(op==='deldocs'){
  if(ctx.profile?.role!=='owner')return;
  if(!confirm('Padam semua dokumen sokongan '+a.applicant_name+'? Fail IC, lesen, penyata bank dan slip gaji akan dipadam terus.'))return;
  if(!confirm('Sahkan sekali lagi: dokumen tidak boleh dipulihkan. Teruskan?'))return;
 }
 if(op!=='read'&&op!=='delete'&&op!=='deldocs')return;
 busy=true;button.disabled=true;
 try{
  if(op==='read'){
   const readAt=a.read_at?null:new Date().toISOString();
   await updateApplication(a,{read_at:readAt,read_by:readAt?(ctx.profile?.id||null):null},readAt?'Ditanda Sudah Baca.':'Ditanda Belum Baca.');
  }else if(op==='deldocs'){
   const paths=docsOf(a).map(x=>x.path);
   if(paths.length){const {error:re}=await ctx.client.storage.from('permohonan-docs').remove(paths);if(re)throw re;}
   paths.forEach(p=>signedCache.delete(p));
   await updateApplication(a,{documents:[]},'Dokumen sokongan dipadam.');
  }else{
   // V168: arkib melalui RPC. UPDATE biasa + count gagal RLS kerana PostgREST
   // guna RETURNING, dan baris yang sudah diarkib keluar daripada polisi SELECT.
   const {error:ae}=await ctx.client.rpc('archive_buyer_application',{p_id:a.id});
   if(ae)throw ae;
   notify('Permohonan diarkibkan daripada senarai.');
   await loadApplications();
  }
 }catch(e){notify(e.message||String(e),true)}
 finally{busy=false;button.disabled=false}
}
async function submitApplicationEdit(form){
 const id=form.dataset.editForm,a=getRecord(id);if(!a||busy)return;
 const fd=new FormData(form);
 const name=String(fd.get('applicant_name')||'').trim();
 const phone=String(fd.get('applicant_phone')||'').trim();
 if(!name||!phone){notify('Nama dan nombor telefon pelanggan diperlukan.',true);return;}
 const updated={...detailsOf(a)};
 for(const [key] of Object.entries(fieldNames)){
  if(fd.has('detail_'+key))updated[key]=String(fd.get('detail_'+key)||'').trim();
 }
 for(const key of Object.keys(updated)){
  if(fd.has('detail_'+key))updated[key]=String(fd.get('detail_'+key)||'').trim();
 }
 const email=String(fd.get('applicant_email')||'').trim(),car=String(fd.get('car_interest')||'').trim();
 // Keep the detailed form fields in sync with the indexed summary fields.
 updated.nama=name;updated.tel=phone;updated.email=email;updated.kereta=car;
 const patch={applicant_name:name,applicant_phone:phone,applicant_email:email,
  car_interest:car,details:updated};
 busy=true;const btn=form.querySelector('button[type=submit]');if(btn)btn.disabled=true;
 try{await updateApplication(a,patch,'Permohonan pelanggan berjaya dikemas kini.');editingId=null;renderApplications()}
 catch(e){notify(e.message||String(e),true)}
 finally{busy=false;if(btn)btn.disabled=false}
}

// Kemas kini link tanpa render semula (supaya fokus input tidak hilang).
function refreshLinks() {
  const link = formLink();
  app.querySelector('#link').textContent = link;
  app.querySelector('a[target][href*="permohonan.html"]').href = link;
  app.querySelector('#send').href = 'https://wa.me/' + msisdn(S.phone) + '?text=' + encodeURIComponent(inviteText());
}

async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (_) {} t.remove();
  }
  const o = btn.textContent; btn.textContent = 'Disalin ✓'; setTimeout(() => { btn.textContent = o; }, 1600);
}

export function mountPermohonan(el, c) {
  clearPreparedDocs();
  ctx = c || {};
  const root = el.shadowRoot || el.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${CSS}</style><div class="shell"><div class="wrap" id="app"></div></div>`;
  app = root.getElementById('app');
  app.addEventListener('input', e => {
    if (e.target.id === 'app-q') { S.q = e.target.value; renderApplications(); return; }
    if (e.target.id === 'phone') S.phone = e.target.value;
    else return;
    refreshLinks();
  });
  app.addEventListener('submit',e=>{const f=e.target.closest('form[data-edit-form]');if(!f)return;e.preventDefault();submitApplicationEdit(f)});
  app.addEventListener('click', e => {
    const filter=e.target.closest('button[data-app-filter]');
    if(filter){viewFilter=filter.dataset.appFilter;renderApplications();return;}
    const dw=e.target.closest('a[data-docwa]');
    if(dw){recordDocFollowup(dw.dataset.docwa);return;}
    const action=e.target.closest('button[data-op]');
    if(action){handleApplicationAction(action);return;}
    const b=e.target.closest('button[data-act]');if(!b)return;
    if(b.dataset.act==='copy')copy(formLink(),b);
    if(b.dataset.act==='copymsg')copy(inviteText(),b);
    if(b.dataset.act==='reload')loadApplications();
    if(b.dataset.act==='archive-dups')archiveDuplicates(b);
    if(b.dataset.act==='jump-share'){const sh=app.querySelector('#pm-share');sh?.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>app.querySelector('#phone')?.focus({preventScroll:true}),450)}
  });
  render();
  loadApplications();
  window.__adaLive?.(el, ['buyer_applications'], loadApplications);
}
