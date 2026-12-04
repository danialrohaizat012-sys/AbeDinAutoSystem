// V160: Jana surat HR mengikut JENIS — setiap jenis ada struktur, fakta sistem dan ayat AI sendiri.
// Fakta (gaji, tarikh, notis) daripada profil HR/gaji atau input Owner. AI hanya menulis ayat (pembukaan, isi, tindakan, penutup)
// dan tidak menerima nama/IC/gaji. Maklumat yang tiada ditanda [ISI …] supaya Owner wajib lengkapkan sebelum terbit.
import { buildAppointmentLetter } from './hr-appointment.mjs?v=3';

const EMP = { permanent: 'Tetap', probation: 'Percubaan', contract: 'Kontrak', part_time: 'Sambilan', intern: 'Latihan Industri' };
const CAT = { pengurusan: 'Pengurusan', supervisor: 'Supervisor', staff_biasa: 'Staff Biasa', sales: 'Sales', mekanik: 'Mekanik / Teknikal', runner: 'Runner / Driver', part_time: 'Part-time', pelatih: 'Pelatih / Intern' };
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };
const rm = v => 'RM' + Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => Number.isFinite(+v) && +v > 0 ? +v : 0;
const abc = (items) => items.map((t, i) => `   ${String.fromCharCode(97 + i)}) ${t}`).join('\n');
const addMonths = (iso, n) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); if (!m) return ''; const d = new Date(Date.UTC(+m[1], +m[2] - 1 + n, +m[3])); return d.toISOString().slice(0, 10); };
const yearsBetween = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return Number.isFinite(x) && Number.isFinite(y) ? (y - x) / (365.25 * 864e5) : null; };
const payText = (pay, rate) => { const r = num(rate); if (!r) return ''; const t = pay?.pay_type; return t === 'daily' ? `${rm(r)} sehari` : t === 'hourly' ? `${rm(r)} sejam` : `${rm(r)} sebulan`; };

// Ruangan input bagi setiap jenis (dipaparkan dalam kotak "Jana")
export const KIND_FIELDS = {
  appointment: [],
  offer: [{ k: 'sah_hari', t: 'number', l: 'Tawaran sah (hari)', ph: '7' }],
  contract: [{ k: 'mula', t: 'date', l: 'Tarikh mula kontrak', from: 'join_date' }, { k: 'akhir', t: 'date', l: 'Tarikh tamat kontrak', from: 'contract_end' }],
  confirmation: [{ k: 'tarikh', t: 'date', l: 'Tarikh pengesahan berkuat kuasa' }, { k: 'butiran', t: 'area', l: 'Catatan prestasi (pilihan)', ph: 'cth. kehadiran baik, capai sasaran jualan, mudah diajar' }],
  increment: [{ k: 'gaji_baru', t: 'number', l: 'Gaji baharu (RM)', req: 1 }, { k: 'tarikh', t: 'date', l: 'Tarikh berkuat kuasa', req: 1 }, { k: 'elaun_baru', t: 'number', l: 'Elaun baharu sebulan (RM, pilihan)' }, { k: 'butiran', t: 'area', l: 'Sebab pelarasan (pilihan)', ph: 'cth. prestasi jualan baik sepanjang 2026' }],
  show_cause: [{ k: 'butiran', t: 'area', l: 'Perkara / dakwaan (fakta sahaja)', ph: 'cth. Lewat hadir 5 kali pada November 2026 tanpa makluman. Kunci kereta stok WWU1078 hilang pada 2 Dis.', req: 1 }, { k: 'tarikh_kejadian', t: 'text', l: 'Tarikh kejadian (pilihan)', ph: 'cth. 3–28 November 2026' }, { k: 'hari_jawab', t: 'number', l: 'Tempoh jawapan (hari)', ph: '3' }],
  warning: [{ k: 'tahap', t: 'select', l: 'Tahap amaran', opts: [['Pertama', 'Amaran pertama'], ['Kedua', 'Amaran kedua'], ['Terakhir', 'Amaran terakhir']] }, { k: 'butiran', t: 'area', l: 'Kesalahan (fakta sahaja)', ph: 'cth. Tidak hadir kerja 2 hari tanpa cuti diluluskan pada 1–2 Dis 2026.', req: 1 }, { k: 'penjelasan', t: 'text', l: 'Penjelasan pekerja (jika ada)', ph: 'cth. Jawapan surat tunjuk sebab bertarikh 4 Dis tidak memuaskan' }],
  termination: [{ k: 'jenis', t: 'select', l: 'Jenis penamatan', opts: [['notis', 'Dengan notis (seksyen 12)'], ['salah_laku', 'Salah laku selepas siasatan wajar (seksyen 14)'], ['kontrak', 'Tamat tempoh kontrak'], ['letak_jawatan', 'Penerimaan letak jawatan'], ['percubaan', 'Tidak disahkan selepas tempoh percubaan']] }, { k: 'tarikh_akhir', t: 'date', l: 'Tarikh akhir bertugas', req: 1 }, { k: 'ganti_notis', t: 'check', l: 'Bayar gaji sebagai ganti notis' }, { k: 'butiran', t: 'area', l: 'Sebab (fakta sahaja, pilihan)', ph: 'cth. Didapati bersalah selepas siasatan dalaman bertarikh 10 Dis 2026' }],
  general: [{ k: 'tajuk', t: 'text', l: 'Tajuk surat', ph: 'cth. Pertukaran waktu bekerja', req: 1 }, { k: 'butiran', t: 'area', l: 'Isi utama', ph: 'Tulis fakta dan perkara yang perlu dimaklumkan', req: 1 }],
};
// V161: kotak fakta tambahan untuk semua jenis surat (dihantar ke AI sebagai fakta; jika AI tiada, dimasukkan sebagai seksyen)
export const FAKTA_FIELD = { k: 'fakta', t: 'area', l: '📝 Fakta untuk AI (pilihan)', ph: 'Tulis fakta yang perlu ada dalam surat. AI hanya guna fakta ini dan tidak akan reka fakta lain. Cth. bertanggungjawab ke atas cawangan Pasir Mas; perlu ada lesen D; laporan kepada Encik Aiman.' };
for (const k of Object.keys(KIND_FIELDS)) KIND_FIELDS[k] = [...KIND_FIELDS[k], FAKTA_FIELD];
export const KIND_HELP = {
  appointment: 'Data diambil dari profil HR & gaji staff. AI menulis perenggan pembuka, skop tugas dan penutup.',
  offer: 'Tawaran sebelum perlantikan: terma dari profil HR & gaji, tempoh sah tawaran, AI menulis ayat tawaran & skop tugas.',
  contract: 'Kontrak bertempoh: tarikh mula & tamat, terma dari profil HR & gaji. AI menulis tanggungjawab di bawah kontrak.',
  confirmation: 'Pengesahan selepas tempoh percubaan. Tarikh dikira dari tarikh mula + tempoh percubaan jika tidak diisi.',
  increment: 'Gaji asal diambil dari rekod gaji. Isi gaji baharu & tarikh. Ingat kemas kini rekod gaji selepas terbit.',
  show_cause: 'Minta penjelasan bertulis — bukan keputusan. Tulis fakta sahaja; AI tidak akan menambah fakta.',
  warning: 'Amaran bertulis selepas perkara disemak. AI menulis tindakan pembetulan berdasarkan kesalahan.',
  termination: 'Notis, bayaran akhir dan pemulangan aset diisi oleh sistem ikut jenis penamatan & tempoh perkhidmatan.',
  general: 'Surat bebas: tulis tajuk & isi utama, AI susun dalam format surat rasmi.',
};

function head(staff, hr, today, title) {
  const name = String(staff.full_name || hr.full_name || '').trim() || '[ISI NAMA]';
  const ic = String(hr.ic_no || '').trim(), addr = String(hr.address || '').trim();
  return { name, L: [`${name}${ic ? `\nNo. K/P: ${ic}` : ''}${addr ? `\n${addr}` : ''}`, `Tarikh: ${longDate(new Date(today.getTime() + 8 * 3600000).toISOString())}`, 'Tuan/Puan,', title] };
}
const need = (missing, v, label) => { const s = String(v ?? '').trim(); if (!s) { missing.push(label); return `[ISI ${label.toUpperCase()}]`; } return s; };

function addFakta(res, ai, input) {
  const fakta = String(input.fakta || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (ai || !fakta.length) return res;
  const parts = res.body.split('\n\n');
  const nums = parts.map(b => +(/^(\d+)\.\s+[A-Z]/.exec(b)?.[1] || 0));
  const last = nums.lastIndexOf(Math.max(0, ...nums));
  const n = Math.max(0, ...nums) + 1;
  parts.splice(last >= 0 && nums[last] ? last + 1 : parts.length - 1, 0, `${n}. MAKLUMAT TAMBAHAN\n${abc(fakta)}`);
  return { ...res, body: parts.join('\n\n') };
}
export function buildKindLetter(kind, opts) { return addFakta(buildKindLetterCore(kind, opts), opts.ai, opts.input || {}); }
function buildKindLetterCore(kind, { staff = {}, hr = {}, pay = null, ai = null, input = {}, today = new Date() }) {
  if (['appointment', 'offer', 'contract'].includes(kind)) return buildAppointmentLetter({ staff, hr, pay, ai, today, mode: kind, input });
  const missing = [], warnings = [], jawatan = need(missing, hr.position, 'jawatan');
  const isi = (ai?.isi || []).filter(Boolean), tindakan = (ai?.tindakan || []).filter(Boolean);
  const raw = String(input.butiran || '').split(/\n+|(?<=\.)\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean);
  let subject = '', title = '', eff = null, body = [], closing = 'Sekian, terima kasih.';

  if (kind === 'confirmation') {
    const tarikh = input.tarikh || (hr.join_date && num(hr.probation_months) ? addMonths(hr.join_date, num(hr.probation_months)) : '');
    eff = tarikh || null; subject = `Pengesahan Jawatan sebagai ${jawatan}`; title = `PENGESAHAN DALAM JAWATAN ${jawatan.toUpperCase()}`;
    body.push(ai?.pembukaan || `Dengan sukacitanya dimaklumkan bahawa pihak pengurusan ABE DIN AUTO telah menilai prestasi, disiplin dan kehadiran tuan/puan sepanjang tempoh percubaan dan bersetuju mengesahkan tuan/puan dalam jawatan ${jawatan}.`);
    body.push(`1. BUTIRAN PENGESAHAN\n${abc([`Jawatan: ${jawatan}`, `Tarikh mula bertugas: ${hr.join_date ? longDate(hr.join_date) : need(missing, '', 'tarikh mula bertugas')}`, `Tarikh pengesahan berkuat kuasa: ${tarikh ? longDate(tarikh) : need(missing, '', 'tarikh pengesahan')}`, 'Taraf perkhidmatan: Tetap'])}`);
    body.push(`2. HARAPAN PENGURUSAN\n${abc(isi.length ? isi : ['Mengekalkan prestasi kerja dan disiplin yang baik.', 'Terus meningkatkan pengetahuan dan kemahiran berkaitan tugas.', 'Mematuhi peraturan dan polisi syarikat pada setiap masa.'])}`);
    body.push('3. TERMA LAIN\n   Semua terma dan syarat lain dalam surat perlantikan tuan/puan kekal berkuat kuasa melainkan dipinda secara bertulis.');
    body.push(ai?.penutup || 'Pihak pengurusan mengucapkan tahniah dan berharap tuan/puan terus memberi sumbangan yang cemerlang kepada ABE DIN AUTO.');
  } else if (kind === 'increment') {
    const lama = num(pay?.rate), baru = num(input.gaji_baru);
    eff = input.tarikh || null; subject = 'Pelarasan Gaji'; title = 'PELARASAN GAJI';
    if (!lama) missing.push('gaji asal (rekod gaji)');
    if (lama && baru && baru <= lama) warnings.push('Gaji baharu tidak lebih tinggi daripada gaji asal — semak semula jika ini bukan pelarasan menurun.');
    const beza = lama && baru ? baru - lama : 0;
    body.push(ai?.pembukaan || 'Dengan sukacitanya dimaklumkan bahawa pihak pengurusan ABE DIN AUTO telah meluluskan pelarasan gaji tuan/puan sebagai penghargaan atas sumbangan dan prestasi kerja.');
    const items = [`Jawatan: ${jawatan}`, `Gaji asal: ${lama ? payText(pay, lama) : '[ISI GAJI ASAL]'}`, `Gaji baharu: ${baru ? payText(pay, baru) : need(missing, '', 'gaji baharu')}`];
    if (beza > 0) items.push(`Kenaikan: ${rm(beza)} (${(beza / lama * 100).toFixed(1)}%)`);
    if (num(input.elaun_baru)) items.push(`Elaun tetap baharu: ${rm(input.elaun_baru)} sebulan`);
    items.push(`Tarikh berkuat kuasa: ${input.tarikh ? longDate(input.tarikh) : need(missing, '', 'tarikh berkuat kuasa')}`);
    body.push(`1. BUTIRAN PELARASAN\n${abc(items)}`);
    if (isi.length) body.push(`2. ASAS PELARASAN\n${abc(isi)}`);
    body.push(`${isi.length ? 3 : 2}. TERMA LAIN\n   Kadar kerja lebih masa akan dikira berdasarkan gaji baharu mengikut Akta Kerja 1955. Semua terma dan syarat perkhidmatan lain kekal tidak berubah.${tindakan.length ? `\n${abc(tindakan)}` : ''}`);
    body.push(ai?.penutup || 'Pihak pengurusan merakamkan penghargaan dan berharap tuan/puan terus komited dalam menjalankan tugas.');
    warnings.push('Selepas surat diterbitkan, kemas kini kadar gaji staff dalam rekod gaji supaya slip gaji betul.');
  } else if (kind === 'show_cause') {
    const hari = Math.max(1, Math.min(14, num(input.hari_jawab) || 3));
    subject = 'Surat Tunjuk Sebab'; title = 'SURAT TUNJUK SEBAB';
    if (!raw.length) missing.push('perkara / dakwaan');
    body.push(ai?.pembukaan || 'Pihak pengurusan ABE DIN AUTO telah menerima maklumat berkaitan perkara di bawah yang melibatkan tuan/puan. Tuan/puan diminta memberikan penjelasan bertulis berhubung perkara tersebut.');
    body.push(`1. PERKARA YANG DIBANGKITKAN\n${abc(isi.length ? isi : raw.length ? raw : ['[ISI PERKARA / DAKWAAN]'])}${input.tarikh_kejadian ? `\n   Tarikh kejadian: ${String(input.tarikh_kejadian).trim()}` : ''}`);
    body.push(`2. JAWAPAN BERTULIS\n${abc([`Tuan/puan dikehendaki mengemukakan penjelasan bertulis dalam tempoh ${hari} hari dari tarikh surat ini diterima, melalui sistem ABE DIN AUTO atau diserahkan terus kepada pengurusan.`, 'Tuan/puan boleh menyertakan sebarang bukti, dokumen atau nama saksi yang menyokong penjelasan.'])}`);
    body.push(`3. PERHATIAN\n${abc(['Surat ini bukan keputusan tindakan tatatertib. Tiada keputusan akan dibuat sebelum penjelasan tuan/puan dipertimbangkan.', 'Sekiranya penjelasan tidak memuaskan, pihak syarikat boleh menjalankan siasatan wajar (siasatan dalaman) mengikut seksyen 14 Akta Kerja 1955.', 'Sekiranya tiada penjelasan diterima dalam tempoh yang ditetapkan, pihak syarikat akan mempertimbangkan perkara ini berdasarkan maklumat yang sedia ada.'])}`);
    body.push(ai?.penutup || 'Pihak pengurusan akan mempertimbangkan penjelasan tuan/puan secara adil sebelum sebarang keputusan dibuat.');
  } else if (kind === 'warning') {
    const tahap = ['Pertama', 'Kedua', 'Terakhir'].includes(input.tahap) ? input.tahap : 'Pertama';
    subject = `Surat Amaran ${tahap}`; title = `SURAT AMARAN ${tahap.toUpperCase()}`;
    if (!raw.length) missing.push('kesalahan');
    body.push(ai?.pembukaan || 'Pihak pengurusan ABE DIN AUTO telah meneliti perkara di bawah dan memutuskan untuk mengeluarkan amaran bertulis kepada tuan/puan.');
    body.push(`1. KESALAHAN\n${abc(isi.length ? isi : raw.length ? raw : ['[ISI KESALAHAN]'])}`);
    body.push(`2. PERTIMBANGAN\n   ${String(input.penjelasan || '').trim() ? `Pihak pengurusan telah mempertimbangkan penjelasan tuan/puan: ${String(input.penjelasan).trim().replace(/\.?$/, '.')}` : 'Pihak pengurusan telah mempertimbangkan maklumat yang ada berhubung perkara ini.'}`);
    body.push(`3. TINDAKAN PEMBETULAN\n${abc(tindakan.length ? tindakan : ['Mematuhi peraturan dan arahan syarikat pada setiap masa.', 'Memastikan kesalahan yang sama tidak berulang.'])}`);
    body.push(`4. AKIBAT\n${abc([tahap === 'Terakhir' ? 'Ini ialah amaran terakhir. Sebarang pengulangan kesalahan atau salah laku lain boleh menyebabkan tindakan tatatertib termasuk penamatan perkhidmatan selepas siasatan wajar dijalankan (seksyen 14 Akta Kerja 1955).' : 'Pengulangan kesalahan yang sama atau salah laku lain boleh menyebabkan tindakan tatatertib yang lebih berat, termasuk penamatan perkhidmatan selepas siasatan wajar dijalankan (seksyen 14 Akta Kerja 1955).', 'Salinan surat ini akan disimpan dalam fail peribadi tuan/puan.', 'Tuan/puan boleh memberikan maklum balas bertulis berhubung surat ini dalam tempoh tujuh (7) hari dari tarikh surat diterima.'])}`);
    body.push(ai?.penutup || 'Pihak pengurusan berharap tuan/puan mengambil iktibar dan memperbaiki diri.');
  } else if (kind === 'termination') {
    const jenis = ['notis', 'salah_laku', 'kontrak', 'letak_jawatan', 'percubaan'].includes(input.jenis) ? input.jenis : 'notis';
    eff = input.tarikh_akhir || null; subject = 'Penamatan Perkhidmatan'; title = 'PENAMATAN PERKHIDMATAN';
    const akhir = input.tarikh_akhir ? longDate(input.tarikh_akhir) : need(missing, '', 'tarikh akhir bertugas');
    const yrs = hr.join_date && input.tarikh_akhir ? yearsBetween(hr.join_date, input.tarikh_akhir) : null;
    const minggu = yrs === null ? null : yrs < 2 ? 4 : yrs < 5 ? 6 : 8;
    const JEN = { notis: 'Penamatan dengan notis', salah_laku: 'Penamatan atas salah laku selepas siasatan wajar', kontrak: 'Tamat tempoh kontrak', letak_jawatan: 'Penerimaan notis letak jawatan', percubaan: 'Tidak disahkan dalam jawatan selepas tempoh percubaan' };
    if (jenis === 'salah_laku' && !raw.length) warnings.push('Penamatan atas salah laku hendaklah dibuat hanya selepas siasatan wajar (seksyen 14). Nyatakan rujukan siasatan dalam ruang sebab.');
    body.push(ai?.pembukaan || (jenis === 'letak_jawatan' ? 'Pihak pengurusan ABE DIN AUTO merujuk kepada notis letak jawatan tuan/puan dan dengan ini memaklumkan penerimaannya.' : jenis === 'kontrak' ? 'Dengan ini dimaklumkan bahawa kontrak perkhidmatan tuan/puan dengan ABE DIN AUTO akan tamat mengikut tempoh yang dipersetujui.' : 'Dengan ini dimaklumkan bahawa pihak pengurusan ABE DIN AUTO telah memutuskan untuk menamatkan perkhidmatan tuan/puan.'));
    body.push(`1. BUTIRAN PENAMATAN\n${abc([`Jawatan: ${jawatan}`, `Jenis penamatan: ${JEN[jenis]}`, `Tarikh akhir bertugas: ${akhir}`])}`);
    if (isi.length || raw.length) body.push(`2. SEBAB\n${abc(isi.length ? isi : raw)}`);
    const n = isi.length || raw.length ? 3 : 2;
    const notis = jenis === 'salah_laku' ? 'Penamatan ini berkuat kuasa tanpa notis kerana salah laku yang dibuktikan selepas siasatan wajar dijalankan (seksyen 14 Akta Kerja 1955).'
      : jenis === 'kontrak' ? 'Kontrak ini tamat secara automatik pada tarikh tamat tempoh yang dipersetujui.'
      : jenis === 'letak_jawatan' ? 'Tarikh akhir bertugas adalah mengikut tempoh notis yang dipersetujui, atau tarikh lain yang dipersetujui bersama secara bertulis.'
      : `${minggu ? `Berdasarkan tempoh perkhidmatan tuan/puan, tempoh notis ialah ${minggu} minggu` : 'Tempoh notis adalah mengikut tempoh perkhidmatan: 4 minggu (kurang 2 tahun), 6 minggu (2 hingga kurang 5 tahun) atau 8 minggu (5 tahun ke atas)'} mengikut seksyen 12 Akta Kerja 1955.${input.ganti_notis ? ' Syarikat akan membayar gaji sebagai ganti notis bagi tempoh tersebut (seksyen 13).' : ''}`;
    body.push(`${n}. NOTIS\n   ${notis}`);
    body.push(`${n + 1}. BAYARAN AKHIR\n${abc(['Baki gaji sehingga tarikh akhir bertugas akan dibayar mengikut Akta Kerja 1955.', jenis === 'salah_laku' ? 'Bayaran lain yang menjadi hak di bawah undang-undang akan dijelaskan mengikut peruntukan berkaitan.' : 'Bayaran bagi cuti tahunan yang belum diambil, mengikut kelayakan, akan dijelaskan bersama gaji akhir.', ...(jenis === 'notis' ? ['Faedah penamatan akan dibayar jika tuan/puan layak di bawah Peraturan-Peraturan Kerja (Faedah Penamatan dan Rentikan Kerja Sentara) 1980.'] : [])])}`);
    body.push(`${n + 2}. PEMULANGAN ASET DAN KERAHSIAAN\n${abc(['Semua aset syarikat termasuk kunci, kereta stok, dokumen, peralatan dan akaun sistem hendaklah dipulangkan pada atau sebelum tarikh akhir bertugas.', 'Kewajipan menjaga kerahsiaan maklumat syarikat dan pelanggan kekal berkuat kuasa selepas perkhidmatan tamat.'])}`);
    body.push(ai?.penutup || (jenis === 'salah_laku' ? 'Sekian dimaklumkan.' : 'Pihak pengurusan mengucapkan terima kasih atas perkhidmatan tuan/puan dan semoga berjaya pada masa hadapan.'));
  } else { // general
    const tajuk = need(missing, input.tajuk, 'tajuk');
    subject = tajuk; title = tajuk.toUpperCase();
    body.push(ai?.pembukaan || 'Dengan hormatnya perkara di atas adalah dirujuk.');
    const pts = isi.length ? isi : raw.length ? raw : ['[ISI KANDUNGAN]'];
    body.push(`1. PERKARA\n${abc(pts)}`);
    if (tindakan.length) body.push(`2. TINDAKAN\n${abc(tindakan)}`);
    body.push(ai?.penutup || 'Kerjasama tuan/puan amatlah dihargai.');
  }
  const h = head(staff, hr, today, title);
  return { kind, recipient: h.name, subject, body: [...h.L, ...body, closing].join('\n\n'), effective_date: eff, reason: ai ? `Dijana automatik (${subject}), ayat oleh AI` : `Dijana automatik (${subject}), templat`, missing, warnings, usedAi: !!ai };
}

export async function generateLetter(ctx, staff, kind, input = {}) {
  const client = ctx.client;
  const [h, p] = await Promise.all([
    client.from('staff_hr').select('*').eq('staff_id', staff.id).maybeSingle(),
    client.from('staff_pay').select('*').eq('staff_id', staff.id).maybeSingle(),
  ]);
  if (h.error) throw h.error; if (p.error) throw p.error;
  const hr = h.data || {}, pay = p.data || null;
  const req = (KIND_FIELDS[kind] || []).filter(f => f.req && !String(input[f.k] ?? '').trim());
  if (req.length) throw Error('Isi dahulu: ' + req.map(f => f.l).join(', '));
  let ai = null, aiErr = '';
  if (kind === 'general' || String(hr.position || '').trim()) {
    try {
      const { data, error } = await client.functions.invoke('hr-letter-ai', { body: { kind, jawatan: hr.position || '', jabatan: hr.department || '', kategori: CAT[hr.category] || '', jenis: EMP[hr.employment_type] || '', tajuk: input.tajuk || '', butiran: [input.butiran, input.tarikh_kejadian ? 'Tarikh kejadian: ' + input.tarikh_kejadian : '', input.tahap ? 'Tahap amaran: ' + input.tahap : ''].filter(Boolean).join('. '), fakta: input.fakta || '' } });
      if (error) throw error; if (data?.error) throw Error(data.error);
      if (data?.pembukaan) ai = data;
    } catch (e) { aiErr = e?.message || String(e); }
  } else aiErr = 'Jawatan belum diisi';
  return { ...buildKindLetter(kind, { staff, hr, pay, ai, input }), aiErr, hr };
}
