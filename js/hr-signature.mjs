// V164: Tandatangan digital (lukisan). Setiap pengguna daftar SATU tandatangan dan guna semula
// pada slip gaji, surat perlantikan, surat penamatan dan dokumen HR lain. Data: V164_TANDATANGAN_DIGITAL.sql
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const err = e => e?.message || String(e);
export const ROLE_LABEL = { owner: 'Owner · ABE DIN AUTO', hr: 'HR', staff: 'Staff' };
const dt = v => { const d = new Date(v); return Number.isFinite(d.getTime()) ? d.toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : ''; };
const SIG_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
export const safeSigSrc = v => (typeof v === 'string' && SIG_RE.test(v)) ? v : '';

export async function loadMySignature(client, uid) {
  const { data, error } = await client.from('hr_my_signatures').select('image,updated_at,redraw_allowed').eq('user_id', uid).maybeSingle();
  if (error) throw error; return data;
}
export async function loadRecordSignatures(client, recordId) {
  const { data, error } = await client.from('payroll_record_signatures').select('role,signer_name,image,signed_at').eq('record_id', recordId);
  if (error) throw error; const o = {}; (data || []).forEach(s => o[s.role] = s); return o;
}
export async function signRecord(client, recordId, role) {
  const { data, error } = await client.rpc('payroll_sign', { p_record: recordId, p_role: role });
  if (error) throw new Error(error.message || 'Gagal menandatangani'); return data;
}

const CSS = `.sg{display:grid;gap:10px}.sg-box{position:relative;border:1.5px dashed var(--line,#c9c2ad);border-radius:14px;background:#fff;touch-action:none;overflow:hidden}
.sg-box canvas{display:block;width:100%;height:190px;cursor:crosshair}.sg-box:before{content:"";position:absolute;left:18px;right:18px;bottom:46px;border-bottom:1px solid #d9d2bf;pointer-events:none}
.sg-box:after{content:"Tandatangan di sini";position:absolute;left:18px;bottom:24px;font:11px Arial;color:#a39b84;pointer-events:none}.sg-box.drawn:after{content:""}
.sg-prev{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px;border:1px solid var(--line,#ddd);border-radius:14px;background:#fff}.sg-prev img{height:70px;max-width:240px;object-fit:contain}
.sg-prev .sg-meta{flex:1;min-width:140px;font-size:12.5px;color:#555}.sg-row{display:flex;gap:8px;flex-wrap:wrap}.sg-ok{color:#11643a;font-weight:700}
.sgs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sgs>div{border:1px solid var(--line,#ddd);border-radius:12px;padding:10px;display:grid;gap:6px;align-content:start;background:var(--card2,#fafafa)}
.sgs small{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut,#888)}.sgs .im{height:54px;display:flex;align-items:center;justify-content:center;background:#fff;border-radius:8px}.sgs img{max-height:50px;max-width:100%}
.sgs .pend{font-size:12px;color:#b45309}.sgs .done{font-size:11.5px;color:#11643a}@media(max-width:560px){.sgs{grid-template-columns:1fr}}`;

function trimToPng(canvas) {
  const ctx = canvas.getContext('2d'), { width: w, height: h } = canvas, d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0 || (x1 - x0) < 30 || (y1 - y0) < 8) return null;
  const pad = 8, sw = x1 - x0 + 1 + pad * 2, sh = y1 - y0 + 1 + pad * 2, scale = Math.min(1, 600 / sw, 200 / sh);
  const out = document.createElement('canvas'); out.width = Math.round(sw * scale); out.height = Math.round(sh * scale);
  out.getContext('2d').drawImage(canvas, x0 - pad, y0 - pad, sw, sh, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

// Pad lukis + simpan tandatangan sendiri
export function mountSignaturePad(host, ctx, { title = 'Tandatangan digital saya', note = '', onSaved } = {}) {
  const client = ctx.client, uid = ctx.profile?.id; let mine = null, drawing = false;
  host.innerHTML = `<style>${CSS}</style><section class="sec sg"><h4>✍️ ${esc(title)}</h4><p class="note">${esc(note || 'Tandatangan ini disimpan sekali dan digunakan semula pada slip gaji, surat perlantikan, surat penamatan dan dokumen HR lain. Setiap dokumen tetap perlu anda sahkan sendiri dengan satu ketikan.')}</p><div data-sg-body>Memuatkan…</div><p class="note" data-sg-msg role="status"></p></section>`;
  const body = host.querySelector('[data-sg-body]'), msg = t => host.querySelector('[data-sg-msg]').textContent = t;
  const canRedraw = () => !mine || ctx.profile?.role === 'owner' || mine.redraw_allowed === true;
  const showPreview = () => {
    if (!mine) return showPad();
    body.innerHTML = `<div class="sg-prev"><img src="${safeSigSrc(mine.image)}" alt="Tandatangan saya"><div class="sg-meta"><span class="sg-ok">✔ Tandatangan berdaftar</span><br>Dikemas kini ${esc(dt(mine.updated_at))}</div>${canRedraw() ? '<button type="button" class="btn sm" data-sg-redo>Lukis semula</button>' : '<span class="sg-meta">🔒 Dikunci. Minta kebenaran Owner untuk lukis semula.</span>'}<button type="button" class="btn sm" data-sg-refresh>Muat semula status</button></div>`;
    const redo = body.querySelector('[data-sg-redo]'); if (redo) redo.onclick = showPad;
    body.querySelector('[data-sg-refresh]').onclick = async e => { const b=e.currentTarget; b.disabled=true; try { mine=await loadMySignature(client,uid); msg(''); showPreview(); } catch(x) { msg('Gagal semak: '+err(x)); b.disabled=false; } };
  };
  function showPad() {
    if (!canRedraw()) return showPreview();
    body.innerHTML = `<div class="sg-box"><canvas aria-label="Ruang tandatangan"></canvas></div><label style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px"><input type="checkbox" data-sg-ok> <span>Saya mengesahkan ini tandatangan saya sendiri dan membenarkan ia digunakan pada dokumen HR yang saya sahkan.</span></label><div class="sg-row"><button type="button" class="btn pri" data-sg-save>Simpan tandatangan</button><button type="button" class="btn" data-sg-clear>Padam</button>${mine ? '<button type="button" class="btn" data-sg-cancel>Batal</button>' : ''}</div>`;
    const box = body.querySelector('.sg-box'), cv = box.querySelector('canvas'), c2 = cv.getContext('2d');
    const size = () => { const r = cv.getBoundingClientRect(), dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1)); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.lineWidth = 2.6; c2.lineCap = 'round'; c2.lineJoin = 'round'; c2.strokeStyle = '#0f172a'; };
    requestAnimationFrame(size);
    let last = null; const pt = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.onpointerdown = e => { e.preventDefault(); cv.setPointerCapture?.(e.pointerId); drawing = true; last = pt(e); c2.beginPath(); c2.arc(last.x, last.y, 1.2, 0, Math.PI * 2); c2.fillStyle = '#0f172a'; c2.fill(); box.classList.add('drawn'); };
    cv.onpointermove = e => { if (!drawing) return; e.preventDefault(); const p = pt(e); c2.beginPath(); c2.moveTo(last.x, last.y); const mx = (last.x + p.x) / 2, my = (last.y + p.y) / 2; c2.quadraticCurveTo(last.x, last.y, mx, my); c2.lineTo(p.x, p.y); c2.stroke(); last = p; };
    cv.onpointerup = cv.onpointercancel = cv.onpointerleave = () => { drawing = false; };
    body.querySelector('[data-sg-clear]').onclick = () => { c2.clearRect(0, 0, cv.width, cv.height); box.classList.remove('drawn'); };
    const cancel = body.querySelector('[data-sg-cancel]'); if (cancel) cancel.onclick = showPreview;
    body.querySelector('[data-sg-save]').onclick = async e => {
      const b = e.currentTarget; if (!body.querySelector('[data-sg-ok]').checked) return msg('Tandakan pengesahan dahulu.');
      const image = trimToPng(cv); if (!image) return msg('Tandatangan terlalu kecil atau kosong. Lukis semula.');
      b.disabled = true; msg('Menyimpan…');
      try { const { data, error } = await client.rpc('hr_save_my_signature', { p_image: image }); if (error) throw error; mine = data; msg(ctx.profile?.role === 'owner' ? 'Tandatangan disimpan.' : 'Tandatangan disimpan dan dikunci.'); showPreview(); onSaved?.(mine); }
      catch (x) { msg('Gagal simpan: ' + err(x)); if (x?.code === '42501') { try { mine=await loadMySignature(client,uid); if(mine) showPreview(); } catch {} } b.disabled = false; }
    };
  }
  (async () => { try { mine = await loadMySignature(client, uid); if (host.isConnected) showPreview(); } catch (x) { body.textContent = 'Gagal memuatkan: ' + err(x) + ' (pastikan V167 telah dijalankan)'; } })();
}

// Status 3 tandatangan slip gaji + butang tandatangan untuk peranan yang dibenarkan
export function slipSignaturesHtml(sigs = {}, canSign = []) {
  return `<style>${CSS}</style><div class="sec"><h4>Tandatangan slip</h4><div class="sgs">${['owner', 'hr', 'staff'].map(r => { const s = sigs[r]; return `<div><small>${ROLE_LABEL[r]}</small><div class="im">${s ? `<img src="${safeSigSrc(s.image)}" alt="">` : '<span class="pend">Belum ditandatangani</span>'}</div>${s ? `<span class="done">✔ ${esc(s.signer_name)} · ${esc(dt(s.signed_at))}</span>` : canSign.includes(r) ? `<button type="button" class="btn sm pri" data-sign-role="${r}">${r === 'staff' ? 'Tandatangan (terima slip)' : 'Tandatangan'}</button>` : ''}</div>`; }).join('')}</div><p class="note" data-sign-msg role="status"></p></div>`;
}
export function bindSlipSignatures(host, ctx, recordId, onDone) {
  host.querySelectorAll('[data-sign-role]').forEach(b => b.onclick = async () => {
    const role = b.dataset.signRole, m = host.querySelector('[data-sign-msg]');
    if (!confirm(role === 'staff' ? 'Tandatangan slip ini sebagai pengesahan anda telah menerima dan menyemak slip gaji?' : 'Letak tandatangan anda pada slip ini?')) return;
    b.disabled = true; if (m) m.textContent = 'Menandatangani…';
    try { await signRecord(ctx.client, recordId, role); onDone?.(); }
    catch (x) { if (m) m.textContent = err(x) + (/Daftar tandatangan/.test(err(x)) ? ' → buka tab ✍️ Tandatangan.' : ''); b.disabled = false; }
  });
}

// Senarai slip yang menunggu tandatangan HR
export async function mountHrPendingSignatures(host, ctx) {
  const client = ctx.client; host.innerHTML = `<style>${CSS}</style>`;
  const sec = document.createElement('section'); sec.className = 'sec'; host.append(sec);
  sec.innerHTML = '<h4>✍️ Slip menunggu tandatangan HR</h4><p class="note">Memuatkan…</p>';
  try {
    const { data, error } = await client.rpc('payroll_hr_pending_signatures'); if (error) throw error;
    if (!host.isConnected) return;
    const list = data || [], rm = s => 'RM ' + (s / 100).toLocaleString('en-MY', { minimumFractionDigits: 2 });
    sec.innerHTML = `<h4>✍️ Slip menunggu tandatangan HR (${list.length})</h4>${list.length ? list.map(r => `<div class="row" style="border-top:1px solid var(--line,#ddd);padding:8px 0"><div class="grow"><b>${esc(r.staff_name)}</b><div class="note">${esc(String(r.pay_month).slice(0, 7))} · Versi ${esc(r.revision)} · Bersih ${rm(r.net_sen)}</div></div><button type="button" class="btn sm pri" data-hr-sign="${esc(r.record_id)}">Tandatangan</button></div>`).join('') : '<p class="note">Tiada slip menunggu.</p>'}<p class="note" data-sign-msg role="status"></p>`;
    sec.querySelectorAll('[data-hr-sign]').forEach(b => b.onclick = async () => { b.disabled = true; try { await signRecord(client, b.dataset.hrSign, 'hr'); mountHrPendingSignatures(host, ctx); } catch (x) { sec.querySelector('[data-sign-msg]').textContent = err(x); b.disabled = false; } });
  } catch (x) { if (/Penyemak HR diperlukan/.test(err(x))) host.replaceChildren(); else sec.innerHTML = '<p class="note">Gagal memuatkan tandatangan: ' + esc(err(x)) + '</p>'; }
}

// Owner grants one replacement; staff must draw and save their own signature.
export async function mountSignatureAccess(host, ctx, staffId) {
  if(ctx.profile?.role !== 'owner') { host.replaceChildren(); return; }
  host.innerHTML='<p class="note">Memuatkan status tandatangan…</p>';
  try {
    const { data,error }=await ctx.client.from('hr_my_signatures').select('redraw_allowed').eq('user_id',staffId).maybeSingle();
    if(error) throw error; if(!host.isConnected) return;
    if(!data) {host.innerHTML='<p class="note">Staff belum mendaftar tandatangan. Pendaftaran pertama dibenarkan.</p>';return;}
    const allowed=data.redraw_allowed===true;
    host.innerHTML=`<div class="row"><span class="grow chip ${allowed?'c-on':'c-off'}">${allowed?'Dibenarkan sekali':'Dikunci'}</span><button type="button" class="btn sm ${allowed?'bad':'pri'}" data-sign-toggle>${allowed?'Tarik balik kebenaran':'Benarkan lukis semula'}</button></div><p class="note">Kebenaran habis selepas satu simpanan berjaya. Dokumen terdahulu tidak berubah.</p><p role="status" class="note" data-sign-access-msg></p>`;
    const b=host.querySelector('[data-sign-toggle]'); b.onclick=async()=>{
      if(!allowed && !confirm('Benarkan Staff ini menggantikan tandatangan sekali sahaja?')) return;
      b.disabled=true;
      try { const {error}=await ctx.client.rpc('hr_set_signature_redraw',{p_staff:staffId,p_allowed:!allowed});if(error)throw error;await mountSignatureAccess(host,ctx,staffId); }
      catch(x){host.querySelector('[data-sign-access-msg]').textContent=err(x);b.disabled=false;}
    };
  } catch(x) {host.textContent='Gagal semak akses tandatangan: '+err(x);}
}
