// V161: Gaji Manual (Owner) — untuk bulan yang kiraan kehadiran tidak tepat (cth. mula guna sistem pertengahan bulan).
// Draf manual melalui aliran sama: pratonton → serah kepada penyemak HR → Owner luluskan di Kelulusan Payroll.
import { STATUTORY } from './payroll-review.mjs?v=2';
import { validateSnapshot } from './payroll-slip.mjs?v=5';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const EARN = [['base','Gaji asas (manual)'],['allowance','Elaun'],['ot','Kerja lebih masa (OT)'],['bonus','Komisen / bonus / insentif'],['other_in','Pendapatan lain']];
export const DEDUCT = [['advance','Potongan advance'],['other_out','Potongan lain']];
const num = v => { const s = String(v ?? '').trim(); if (!s) return 0; const n = Number(s); if (!Number.isFinite(n) || n < 0 || n > 1e6) throw Error('Amaun tidak sah: ' + s); return Math.round(n * 100); };

export function manualFormHtml({ month, monthLabel, prefill = {}, isCorrection = false }) {
  const row = ([k, l], ph) => `<div class="pm-row"><label>${esc(l)}<input class="field" type="number" inputmode="decimal" min="0" step="0.01" name="${k}" value="${esc(prefill[k] ?? '')}" placeholder="0.00"></label><input class="field" name="${k}_note" maxlength="200" placeholder="${esc(ph)}" value="${esc(prefill[k + '_note'] ?? '')}"></div>`;
  return `<form data-payroll-manual class="sec pm">
  <style>.pm{display:grid;gap:10px;border:1px solid var(--line,#3a4444);border-radius:12px;padding:12px}.pm h4{margin:0}.pm h5{margin:6px 0 0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--gold,#fbd748)}.pm-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:8px;align-items:end}.pm-row label{display:grid;gap:4px;font-size:12px}.pm-tot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:rgba(251,215,72,.08);font-weight:700}.pm-tot b{font-size:16px}.pm-act{display:flex;gap:8px;flex-wrap:wrap}@media(max-width:560px){.pm-row{grid-template-columns:1fr}}</style>
  <h4>✎ Gaji Manual · ${esc(monthLabel || month)}</h4>
  <p class="note">Untuk bulan yang kiraan kehadiran tidak tepat. Jumlah ini menggantikan anggaran sistem${isCorrection ? ' dan menjadi versi pembetulan rekod sedia ada' : ''}. Selepas pratonton, serah kepada penyemak HR, kemudian Owner luluskan di <b>Kelulusan Payroll</b>.</p>
  <h5>Pendapatan</h5>${EARN.map(e => row(e, e[0] === 'base' ? 'Nota (cth. 16–30 Nov)' : 'Nota (pilihan)')).join('')}
  <h5>Potongan</h5>${DEDUCT.map(d => row(d, 'Nota (pilihan)')).join('')}
  <h5>Statutori (potongan pekerja)</h5><p class="note">Isi RM0 jika tiada. Rujukan wajib (cth. "Jadual KWSP" atau "Tidak layak").</p>
  ${STATUTORY.map(k => `<div class="pm-row"><label>${k}<input class="field" type="number" inputmode="decimal" min="0" step="0.01" name="${k}_amount" value="${esc(prefill[k + '_amount'] ?? '0')}" required></label><input class="field" name="${k}_ref" maxlength="200" required placeholder="Rujukan ${k}" value="${esc(prefill[k + '_ref'] ?? '')}"></div>`).join('')}
  <label style="display:grid;gap:4px;font-size:12px">Sebab gaji manual (wajib)<input class="field" name="reason" maxlength="300" required placeholder="cth. Mula guna sistem pertengahan Nov 2026" value="${esc(prefill.reason ?? '')}"></label>
  <div class="pm-tot" data-pm-tot></div>
  <div class="pm-act"><button type="submit" class="btn pri">Pratonton gaji manual</button><button type="button" class="btn" data-pm-cancel>Batal</button></div>
  <div data-pm-out aria-live="polite"></div></form>`;
}

export function buildManualPayload({ staffId, month, formData }) {
  const get = k => formData.get(k);
  const reason = String(get('reason') || '').trim();
  if (!reason) throw Error('Isi sebab gaji manual');
  const lines = [];
  EARN.forEach(([k, l]) => { const a = num(get(k)); if (a > 0 || k === 'base') lines.push({ label: l, detail: [String(get(k + '_note') || '').trim(), 'Manual: ' + reason].filter(Boolean).join(' · '), amount_sen: a }); });
  DEDUCT.forEach(([k, l]) => { const a = num(get(k)); if (a > 0) lines.push({ label: l, detail: String(get(k + '_note') || '').trim() || 'Manual', amount_sen: -a }); });
  for (const k of STATUTORY) {
    const raw = get(k + '_amount'), ref = String(get(k + '_ref') || '').trim();
    if (raw == null || String(raw).trim() === '') throw Error('Isi amaun ' + k + ' (RM0 jika tiada)');
    if (!ref) throw Error('Isi rujukan ' + k);
    lines.push({ label: k, detail: ref, amount_sen: -num(raw) });
  }
  const credits_sen = lines.reduce((a, l) => a + Math.max(0, l.amount_sen), 0);
  const deductions_sen = lines.reduce((a, l) => a + Math.max(0, -l.amount_sen), 0);
  if (credits_sen <= 0) throw Error('Jumlah pendapatan mesti lebih daripada RM0');
  if (credits_sen - deductions_sen < 0) throw Error('Potongan melebihi pendapatan');
  const payload = { staff_id: staffId, pay_month: month + '-01', lines, credits_sen, deductions_sen, net_sen: credits_sen - deductions_sen, review_reference: 'Gaji manual: ' + reason, calculation_version: 'hr-review-v1' };
  validateSnapshot(payload, staffId, month);
  return payload;
}

export function bindManualForm(host, { staffId, month, onPreview, onCancel, recordHtml }) {
  const f = host.querySelector('[data-payroll-manual]'); if (!f) return;
  const out = f.querySelector('[data-pm-out]'), tot = f.querySelector('[data-pm-tot]');
  const rm = s => 'RM ' + (s / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const paint = () => { try { const fd = new FormData(f); const inc = EARN.reduce((a, [k]) => a + num(fd.get(k)), 0), ded = DEDUCT.reduce((a, [k]) => a + num(fd.get(k)), 0) + STATUTORY.reduce((a, k) => a + num(fd.get(k + '_amount')), 0); tot.innerHTML = `<span>Pendapatan <b>${rm(inc)}</b></span><span>Potongan <b>${rm(ded)}</b></span><span>Bersih <b>${rm(inc - ded)}</b></span>`; } catch (e) { tot.textContent = e.message; } };
  paint();
  f.oninput = e => { if (!e.target.closest('[data-pm-out]')) { out.textContent = ''; paint(); } };
  f.querySelector('[data-pm-cancel]').onclick = () => onCancel?.();
  f.onsubmit = async e => {
    e.preventDefault(); const inner = document.createElement('div'); out.replaceChildren(inner);
    try { const p = buildManualPayload({ staffId, month, formData: new FormData(f) }); inner.innerHTML = recordHtml(p, { preview: true }); if (onPreview) await onPreview(inner, p); }
    catch (err) { inner.innerHTML = `<p class="msg err">${esc(err.message || String(err))}</p>`; }
  };
}
