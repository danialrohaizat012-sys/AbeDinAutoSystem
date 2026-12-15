// Kiraan caruman statutori PEKERJA (KWSP, PERKESO, SIP/EIS) mengikut gaji.
// Kadar semasa (2026): KWSP 11% (Jadual Ketiga), PERKESO Kategori 1 0.5%, SIP/EIS 0.2%, siling PERKESO & SIP RM6,000.
// Hanya warganegara/PR di bawah 60 tahun dikira penuh. Selain itu (warga asing) sistem minta isi manual.
// Nilai ini DRAF untuk disemak HR — borang masih boleh diedit. PCB tidak dikira di sini.
// SKBBK / Lindung 24 Jam (0.75%) TIDAK termasuk; tambah manual pada PERKESO jika terpakai.

const CEIL = 6000;
const rm = n => "RM" + n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ageOf(dob, now = new Date()) {
  if (!dob) return null; const d = new Date(dob); if (isNaN(d)) return null;
  let a = now.getFullYear() - d.getFullYear(); const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--; return a;
}

// Gaji layak: KWSP tidak termasuk OT; PERKESO/SIP termasuk OT. Tuntutan (claim) dan potongan advance tidak mengubah gaji layak.
export function wageBases(lines) {
  let epf = 0, ot = 0;
  for (const l of lines || []) {
    const label = String(l[0] || ""), amt = +l[2] || 0;
    if (/^tuntutan/i.test(label) || /^potongan advance/i.test(label)) continue;
    if (/\bOT\b|lebih masa/i.test(label)) ot += amt; else epf += amt;
  }
  return { epf: Math.max(0, epf), socso: Math.max(0, epf + ot) };
}

export function epfEmployee(w) { // Jadual Ketiga: jalur RM20 hingga RM5,000, RM100 hingga RM20,000; amaun dibundar ke ringgit seterusnya
  if (!(w > 0)) return 0; const c = Math.round(w * 100);
  if (w > 20000) return Math.ceil(w * 0.11 - 1e-9);
  const upper = (w <= 5000 ? Math.ceil(c / 2000) * 2000 : Math.ceil(c / 10000) * 10000) / 100;
  return Math.ceil(upper * 0.11 - 1e-9);
}
function assumedWage(w) { // gaji andaian jadual PERKESO / SIP
  if (!(w > 0)) return 0; if (w > CEIL) return CEIL - 50;
  for (const [max, a] of [[30, 15], [50, 40], [70, 60], [100, 85], [140, 120], [200, 170], [300, 250]]) if (w <= max) return a;
  return Math.ceil(w / 100) * 100 - 50;
}
const up5 = sen => Math.ceil(sen / 5 - 1e-9) * 5;
export const socsoEmployee = w => up5(assumedWage(w) / 2) / 100;   // 0.5%, bundar ke atas 5 sen
export const eisEmployee = w => up5(assumedWage(w) / 5) / 100;      // 0.2%, bundar ke atas 5 sen

// hr = baris staff_hr; bases = { epf, socso }. Pulang { KWSP, PERKESO, SIP } = { amount (RM) | null, ref } (null = isi manual).
export function calcStatutory(hr, bases, now = new Date()) {
  hr = hr || {}; const custom = hr.statutory_mode === "custom", age = ageOf(hr.dob, now);
  const foreign = !!String(hr.citizenship || "").trim() && !/malaysia/i.test(hr.citizenship);
  const manual = why => ({ amount: null, ref: why });
  const out = {};
  const takeEpf = !(custom && hr.deduct_epf === false);
  const takeSocso = hr.socso_type !== "tiada" && !(custom && hr.deduct_socso === false);
  const takeSip = hr.socso_type !== "tiada" && !(custom && hr.deduct_sip === false);
  if (foreign) { for (const k of ["KWSP", "PERKESO", "SIP"]) out[k] = manual("Warga asing: isi manual mengikut jadual"); }
  else {
    out.KWSP = !takeEpf ? { amount: 0, ref: "Tidak ambil KWSP" }
      : age != null && age >= 60 ? { amount: 0, ref: "Umur 60+: bahagian pekerja 0%" }
      : { amount: epfEmployee(bases.epf), ref: `Jadual Ketiga KWSP 11% · gaji layak ${rm(bases.epf)} (tanpa OT)` };
    out.PERKESO = !takeSocso ? { amount: 0, ref: "Tidak ambil PERKESO" }
      : (age != null && age >= 60) || hr.socso_type === "jenis2" ? { amount: 0, ref: "Kategori 2 (60+): pekerja tiada caruman" }
      : { amount: socsoEmployee(bases.socso), ref: `PERKESO Kategori 1 0.5% · gaji ${rm(Math.min(bases.socso, CEIL))} (siling RM6,000) · tanpa SKBBK` };
    out.SIP = !takeSip ? { amount: 0, ref: "Tidak ambil SIP/EIS" }
      : age != null && (age >= 60 || age < 18) ? { amount: 0, ref: "SIP/EIS hanya umur 18-59" }
      : { amount: eisEmployee(bases.socso), ref: `SIP/EIS 0.2% · gaji ${rm(Math.min(bases.socso, CEIL))} (siling RM6,000)` };
  }
  return out;
}

// Letak butang "Kira auto" pada borang gaji (semakan / manual) dan isi sekali jika masih kosong/0.
export function mountAutoCalc(form, { hr, getBases }) {
  const first = form?.querySelector('[name="KWSP_amount"]'); if (!first || form.querySelector("[data-stat-auto]")) return;
  const anchor = first.closest("div"); if (!anchor) return;
  const box = document.createElement("div"); box.setAttribute("data-stat-auto", "");
  box.style.cssText = "margin:8px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap";
  box.innerHTML = `<button type="button" class="btn sm pri">⚙ Kira KWSP / PERKESO / SIP ikut gaji</button><span class="note"></span>`;
  anchor.parentNode.insertBefore(box, anchor);
  const note = box.querySelector(".note");
  const fill = () => {
    const r = calcStatutory(hr, getBases()), missing = [];
    for (const k of ["KWSP", "PERKESO", "SIP"]) {
      const a = form.elements[k + "_amount"], f = form.elements[k + "_ref"]; if (!a || !f) continue;
      if (r[k].amount == null) { missing.push(k); f.value = r[k].ref; continue; }
      a.value = r[k].amount.toFixed(2); f.value = r[k].ref;
    }
    note.textContent = missing.length ? `${missing.join(", ")}: isi manual.` : "Draf kiraan — semak dan ubah jika perlu. PCB isi sendiri.";
    form.dispatchEvent(new Event("input", { bubbles: true }));
  };
  box.querySelector("button").onclick = fill;
  const blank = ["KWSP", "PERKESO", "SIP"].every(k => { const a = form.elements[k + "_amount"], f = form.elements[k + "_ref"]; return a && f && (+a.value || 0) === 0 && !String(f.value).trim(); });
  if (blank) fill();
}
