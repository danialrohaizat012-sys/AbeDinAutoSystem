// Abe Din Auto – penjana PDF Invois / Resit Servis Kenderaan (V176.1). Guna pdf-lib (/assets/vendor/pdf-lib.min.js).
// Susun atur ikut dokumen HTML dalam servis.js; berbilang muka surat bila item panjang.
const num = v => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const rm = v => Number(v || 0).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = d => { if (!d) return "-"; const [y, m, dd] = String(d).slice(0, 10).split("-"); return y ? `${dd}/${m}/${y}` : "-"; };
const km = v => v ? Number(v).toLocaleString("en-MY") + " KM" : "-";

let libP = null;
export function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return libP || (libP = new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = "/assets/vendor/pdf-lib.min.js";
    s.onload = () => window.PDFLib ? ok(window.PDFLib) : no(new Error("pdf-lib gagal dimuat"));
    s.onerror = () => { libP = null; no(new Error("pdf-lib gagal dimuat")); };
    document.head.appendChild(s);
  }));
}

export function serviceTotals(j) {
  const parts = (j.items || []).reduce((a, i) => a + num(i.qty) * num(i.price), 0);
  const labour = (j.labour || []).reduce((a, i) => a + num(i.amount), 0);
  const disc = Math.min(num(j.discount), parts + labour);
  const total = parts + labour - disc;
  const paid = (j.payments || []).reduce((a, p) => a + num(p.amount), 0);
  return { parts, labour, disc, total, paid, bal: Math.max(0, +(total - paid).toFixed(2)), over: Math.max(0, +(paid - total).toFixed(2)) };
}

export async function buildServicePdf(r, kind, company) {
  const PDFLib = await loadPdfLib();
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const isR = kind === "resit", t = serviceTotals(r);
  const clean = s => String(s ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "").trim();
  const doc = await PDFDocument.create();
  const W = 595.28, H = 841.89, M = 36;
  const f = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.07), mut = rgb(0.38, 0.38, 0.4), y = rgb(0.96, 0.77, 0.0), grid = rgb(0.3, 0.3, 0.3), head = rgb(0.94, 0.94, 0.94), soft = rgb(0.98, 0.98, 0.98);
  let logo = null, qr = null;
  try { logo = await doc.embedPng(await (await fetch(company.logo)).arrayBuffer()); } catch (_) {}
  if (!isR && t.bal > 0) try { qr = await doc.embedJpg(await (await fetch(company.qr)).arrayBuffer()); } catch (_) {}

  let page, top;
  const txt = (s, x, yy, o = {}) => {
    s = clean(s); const font = o.bold ? fb : f, size = o.size || 9.5;
    if (o.max) while (s.length > 1 && font.widthOfTextAtSize(s, size) > o.max) s = s.slice(0, -2) + "…";
    const w = font.widthOfTextAtSize(s, size);
    page.drawText(s, { x: o.right ? x - w : o.center ? x - w / 2 : x, y: yy, size, font, color: o.color || ink });
    return w;
  };
  const wrap = (s, max, size, font = f) => {
    const out = [];
    String(s || "").split(/\n/).forEach(par => {
      const words = clean(par).split(/\s+/).filter(Boolean); let cur = "";
      words.forEach(w => { const n = cur ? cur + " " + w : w; if (font.widthOfTextAtSize(n, size) > max && cur) { out.push(cur); cur = w; } else cur = n; });
      if (cur) out.push(cur);
    });
    return out;
  };
  const rect = (x, yy, w, h, o = {}) => page.drawRectangle({ x, y: yy, width: w, height: h, color: o.fill, borderColor: o.border, borderWidth: o.border ? (o.bw || 0.8) : 0 });
  let pageNo = 0;
  const newPage = () => {
    page = doc.addPage([W, H]); pageNo++;
    // Kepala syarikat
    let lx = M;
    if (logo) { const h = 62, w = logo.width * h / logo.height; rect(M, H - M - h, w, h, { fill: rgb(0, 0, 0) }); page.drawImage(logo, { x: M, y: H - M - h, width: w, height: h }); lx = M + w + 14; }
    txt(company.name, lx, H - M - 14, { bold: true, size: 16 });
    txt("No. Pendaftaran: " + company.reg, lx, H - M - 29, { size: 8.5, color: mut });
    txt(company.addr, lx, H - M - 41, { size: 8.5, color: mut, max: W - lx - M });
    txt("Tel / WhatsApp: " + company.tel, lx, H - M - 53, { size: 8.5, color: mut });
    rect(M, H - M - 74, W - 2 * M, 2.5, { fill: y });
    top = H - M - 92;
    if (pageNo > 1) { txt((isR ? "RESIT " : "INVOIS ") + r.job_no + " (sambungan)", M, top, { bold: true, size: 10 }); top -= 18; }
  };
  const need = h => { if (top - h < 60) newPage(); };
  newPage();

  // Tajuk + cop status
  const title = isR ? "RESIT BAYARAN" : "INVOIS SERVIS";
  const tw = fb.widthOfTextAtSize(title, 17);
  const stamp = t.total > 0 && t.bal <= 0 ? ["LUNAS", rgb(0.1, 0.54, 0.27)] : t.paid > 0 ? ["BAYARAN SEBAHAGIAN", rgb(0.76, 0.48, 0)] : isR ? null : ["BELUM DIBAYAR", rgb(0.75, 0.22, 0.17)];
  const sw = stamp ? fb.widthOfTextAtSize(stamp[0], 10) + 16 : 0;
  const tx = W / 2 - (tw + (stamp ? sw + 12 : 0)) / 2;
  txt(title, tx, top, { bold: true, size: 17 });
  if (stamp) { rect(tx + tw + 12, top - 6, sw, 22, { border: stamp[1], bw: 1.8 }); txt(stamp[0], tx + tw + 12 + sw / 2, top + 1, { bold: true, size: 10, color: stamp[1], center: true }); }
  top -= 26;

  // Maklumat
  const lastPay = (r.payments || []).length ? r.payments[r.payments.length - 1].date : r.job_date;
  const meta = [
    [isR ? "No. Resit" : "No. Invois", r.job_no, true], ["Tarikh", dmy(isR ? lastPay : r.job_date)],
    ["Nama Pelanggan", r.cust_name], ["No. Telefon", r.cust_phone || "-"],
    ["No. Kenderaan", r.plate, true], ["Servis Terakhir", km(r.odo_in), true],
    ["Servis Akan Datang", km(r.odo_next), true], ["Jangkaan Tarikh", r.next_date ? dmy(r.next_date) : "-", true],
    ["Diservis oleh", r.mechanic || "-"], ["Tarikh Servis", dmy(r.job_date)],
  ];
  const cw = (W - 2 * M) / 2;
  meta.forEach(([k, v, b], i) => {
    const x = M + (i % 2) * cw, yy = top - Math.floor(i / 2) * 15;
    txt(k, x, yy, { bold: true, size: 9.5 }); txt(":", x + 108, yy, { size: 9.5 }); txt(v, x + 116, yy, { size: 9.5, bold: !!b, max: cw - 122 });
  });
  top -= 5 * 15 + 6;

  // Jadual kenderaan
  const vcols = [M, M + 100, M + 175, M + 255, M + 395, M + 475, W - M];
  const vh = ["No. Kenderaan", "Jenama", "Model", "No. Chassis", "No. Enjin", "CC"], vv = [r.plate, r.make, r.model, r.chassis, r.engine_no, r.cc].map(x => x || "-");
  rect(M, top - 17, W - 2 * M, 17, { fill: head, border: grid });
  rect(M, top - 35, W - 2 * M, 18, { border: grid });
  for (let i = 0; i < 6; i++) {
    if (i) page.drawLine({ start: { x: vcols[i], y: top }, end: { x: vcols[i], y: top - 35 }, thickness: 0.8, color: grid });
    const cx = (vcols[i] + vcols[i + 1]) / 2, mw = vcols[i + 1] - vcols[i] - 6;
    txt(vh[i], cx, top - 12, { bold: true, size: 8.5, center: true, max: mw });
    txt(vv[i], cx, top - 30, { size: 9, center: true, bold: i === 0, max: mw });
  }
  top -= 47;

  // Jadual item
  const c = [M, M + 28, M + 95, W - M - 230, W - M - 160, W - M - 82, W - M];
  const drawHead = () => {
    rect(M, top - 24, W - 2 * M, 24, { fill: head, border: grid });
    ["No.", "No. Part", "Keterangan", "Kuantiti", "Harga Seunit (RM)", "Jumlah Harga (RM)"].forEach((h, i) => {
      if (i) page.drawLine({ start: { x: c[i], y: top }, end: { x: c[i], y: top - 24 }, thickness: 0.8, color: grid });
      const lines = wrap(h, c[i + 1] - c[i] - 6, 8, fb);
      lines.forEach((ln, k) => txt(ln, (c[i] + c[i + 1]) / 2, top - (lines.length > 1 ? 10 : 15) - k * 9, { bold: true, size: 8, center: true }));
    });
    top -= 24;
  };
  const row = (cells, o = {}) => {
    const lines = wrap(cells[2], c[3] - c[2] - 8, 9);
    const h = Math.max(17, 6 + lines.length * 11);
    if (top - h < 60) { newPage(); drawHead(); }
    rect(M, top - h, W - 2 * M, h, { border: grid, fill: o.sec ? soft : undefined });
    for (let i = 1; i < 6; i++) if (!o.sec || i === 1) page.drawLine({ start: { x: c[i], y: top }, end: { x: c[i], y: top - h }, thickness: 0.8, color: grid });
    if (o.sec) { const w = txt(cells[2], c[1] + 5, top - 12, { bold: true, size: 9.5 }); page.drawLine({ start: { x: c[1] + 5, y: top - 14 }, end: { x: c[1] + 5 + w, y: top - 14 }, thickness: 0.8, color: ink }); }
    else {
      txt(cells[0], (c[0] + c[1]) / 2, top - 12, { size: 9, center: true });
      txt(cells[1], c[1] + 4, top - 12, { size: 8.5, max: c[2] - c[1] - 8 });
      lines.forEach((ln, k) => txt(ln, c[2] + 4, top - 12 - k * 11, { size: 9 }));
      txt(cells[3], (c[3] + c[4]) / 2, top - 12, { size: 9, center: true });
      txt(cells[4], c[5] - 5, top - 12, { size: 9, right: true });
      txt(cells[5], c[6] - 5, top - 12, { size: 9, right: true });
    }
    top -= h;
  };
  need(60); drawHead();
  const items = r.items || [], lab = r.labour || [];
  if (items.length) { row(["", "", "ITEM BARANG"], { sec: true }); items.forEach((i, n) => row([n + 1 + ".", i.part, i.desc, num(i.qty).toFixed(2) + " PC", rm(i.price), rm(num(i.qty) * num(i.price))])); }
  if (lab.length) { row(["", "", "CAJ UPAH"], { sec: true }); lab.forEach((i, n) => row([n + 1 + ".", "", i.desc, "", "", rm(i.amount)])); }
  top -= 10;

  // Jumlah
  need(110);
  const tl = [["Jumlah Harga Barang (RM)", rm(t.parts)], ["Jumlah Caj Upah (RM)", rm(t.labour)], ["Jumlah Diskaun (RM)", rm(t.disc)], ["Jumlah Keseluruhan (RM)", rm(t.total), "big"], ["Jumlah Telah Dibayar (RM)", rm(t.paid)], [(t.over ? "Lebihan Bayaran" : "Jumlah Baki") + " (RM)", rm(t.over || t.bal), "b"]];
  const tx0 = W - M - 230;
  tl.forEach(([k, v, s]) => {
    if (s === "big") { top -= 6; page.drawLine({ start: { x: tx0, y: top + 2 }, end: { x: W - M, y: top + 2 }, thickness: 1.4, color: ink }); top -= 2; }
    txt(k, tx0 + 4, top - 10, { size: s === "big" ? 11 : 9.5, bold: !!s }); txt(v, W - M - 5, top - 10, { size: s === "big" ? 11 : 9.5, bold: !!s, right: true });
    top -= s === "big" ? 19 : 15;
  });
  top -= 8;

  const block = (title, body) => {
    const lines = wrap(String(body).split(/\n/).map(x => x.trim()).filter(Boolean).map(x => x.startsWith("-") ? x : "- " + x).join("\n"), W - 2 * M - 20, 9.5);
    const h = 12 + lines.length * 13;
    need(h + 24);
    txt(title, M, top - 10, { bold: true, size: 10.5 }); top -= 18;
    rect(M, top - h, W - 2 * M, h, { border: rgb(0.75, 0.75, 0.75) });
    lines.forEach((ln, k) => txt(ln, M + 10, top - 14 - k * 13, { size: 9.5 }));
    top -= h + 12;
  };
  if (r.diagnosis) block("Catatan Diagnos Mekanik & Kerja Dibuat (Servis Semasa)", r.diagnosis);
  if (r.next_notes) block("Keterangan Servis Seterusnya / Catatan", r.next_notes);

  const pays = r.payments || [];
  if (pays.length) {
    need(40 + Math.min(pays.length, 6) * 17);
    txt("Transaksi / Sejarah Pembayaran", M, top - 10, { bold: true, size: 10.5 }); top -= 18;
    const pc = [M, M + 30, M + 120, W - M - 110, W - M];
    const prow = (cells, hd) => {
      need(17);
      rect(M, top - 17, W - 2 * M, 17, { border: grid, fill: hd ? head : undefined });
      for (let i = 1; i < 4; i++) page.drawLine({ start: { x: pc[i], y: top }, end: { x: pc[i], y: top - 17 }, thickness: 0.8, color: grid });
      txt(cells[0], (pc[0] + pc[1]) / 2, top - 12, { size: 9, center: true, bold: hd });
      txt(cells[1], pc[1] + 5, top - 12, { size: 9, bold: hd });
      txt(cells[2], pc[2] + 5, top - 12, { size: 9, bold: hd, max: pc[3] - pc[2] - 10 });
      txt(cells[3], hd ? (pc[3] + pc[4]) / 2 : pc[4] - 5, top - 12, { size: 9, bold: hd, right: !hd, center: hd });
      top -= 17;
    };
    prow(["No.", "Tarikh", "Kaedah", "Jumlah"], true);
    pays.forEach((p, n) => prow([n + 1 + ".", dmy(p.date), p.method + (p.ref ? " · " + p.ref : ""), "RM " + rm(p.amount)]));
    top -= 12;
  }

  if (qr) {
    need(110);
    rect(M, top - 96, W - 2 * M, 96, { border: rgb(0.6, 0.6, 0.6) });
    const qh = 82, qw = qr.width * qh / qr.height; page.drawImage(qr, { x: M + 8, y: top - 89, width: qw, height: qh });
    const x = M + qw + 22;
    txt("Cara pembayaran", x, top - 18, { bold: true, size: 10 });
    txt("Imbas DuitNow QR atau bayar tunai di kaunter.", x, top - 33, { size: 9.5 });
    txt("Sila nyatakan no. kenderaan " + r.plate + " sebagai rujukan.", x, top - 46, { size: 9.5 });
    txt("Baki perlu dibayar: RM " + rm(t.bal), x, top - 68, { bold: true, size: 11 });
    top -= 108;
  }

  const terms = ["Tiada jaminan dan waranti diberikan untuk barangan yang dibawa oleh pelanggan sendiri.",
    "Apabila kenderaan telah siap dibaiki sepenuhnya, pelanggan perlu mengambil kenderaan secepat mungkin dalam tempoh seminggu. Jika tiada sebarang tindakan dibuat, pihak kami tidak akan bertanggungjawab ke atas segala kerosakan dan kehilangan terhadap kenderaan tersebut.",
    "Kenderaan yang telah siap diselenggara / dibaiki hanya dibenarkan diambil / dibawa balik oleh pelanggan setelah pembayaran telah selesai dibuat.",
    "Penjelasan bayaran segera adalah amat dihargai oleh kami."];
  const tlines = terms.map(s => wrap(s, W - 2 * M - 16, 8.5));
  need(24 + tlines.reduce((a, l) => a + l.length * 11 + 3, 0));
  txt("Terma & Syarat", M, top - 10, { bold: true, size: 10.5 }); top -= 22;
  tlines.forEach((ls, i) => { txt(i + 1 + ".", M, top, { size: 8.5 }); ls.forEach(ln => { txt(ln, M + 14, top, { size: 8.5, color: rgb(0.2, 0.2, 0.22) }); top -= 11; }); top -= 3; });

  need(80); top -= 40;
  const sw2 = (W - 2 * M - 40) / 2;
  [["Tandatangan pelanggan", M], ["Disahkan oleh " + company.name, M + sw2 + 40]].forEach(([s, x]) => {
    page.drawLine({ start: { x, y: top }, end: { x: x + sw2, y: top }, thickness: 0.8, color: ink });
    txt(s, x + sw2 / 2, top - 12, { size: 9, center: true });
  });

  const pages = doc.getPages();
  pages.forEach((p, i) => { page = p; txt(`Dokumen ini dijana oleh sistem ${company.name}${isR ? " dan sah tanpa tandatangan" : ""}.  Muka surat ${i + 1}/${pages.length}`, W / 2, 30, { size: 7.5, color: mut, center: true }); });

  const bytes = await doc.save();
  const fname = `${isR ? "Resit" : "Invois"}-${r.job_no}-${r.plate}.pdf`.replace(/[^\w.-]+/g, "-");
  return { bytes, fname, file: new File([bytes], fname, { type: "application/pdf" }) };
}
