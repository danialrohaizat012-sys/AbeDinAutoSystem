// V165: Surat Perlantikan automatik — fakta dari sistem (profil HR, gaji, cuti) + ayat dari AI (pembuka, skop tugas, penutup).
// Maklumat yang tiada dalam profil dibiarkan sebagai [ISI …] supaya Owner wajib lengkapkan sebelum terbit.
const EMP = { permanent: 'Tetap', probation: 'Percubaan', contract: 'Kontrak', part_time: 'Sambilan', intern: 'Latihan Industri' };
const CAT = { pengurusan: 'Pengurusan', supervisor: 'Supervisor', staff_biasa: 'Staff Biasa', sales: 'Sales', mekanik: 'Mekanik / Teknikal', runner: 'Runner / Driver', part_time: 'Part-time', pelatih: 'Pelatih / Intern' };
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || '')); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };
const rm = v => 'RM' + Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => Number.isFinite(+v) && +v > 0 ? +v : 0;

// Skop tugas lalai jika AI tidak tersedia
const FALLBACK = {
  sales: ['Melayan dan memberi penerangan kepada pelanggan yang hadir ke premis, melalui WhatsApp dan media sosial.', 'Mengurus prospek (lead) jualan termasuk susulan, temu janji dan pandu uji kereta.', 'Membantu pelanggan menyediakan dokumen permohonan pinjaman dan urusan jualan tunai.', 'Merekod jualan, bayaran dan maklumat pelanggan dengan tepat dalam sistem ABE DIN AUTO.', 'Memastikan kereta dalam paparan sentiasa bersih, teratur dan bermaklumat lengkap.', 'Menjaga hubungan baik dengan pelanggan selepas jualan.'],
  mekanik: ['Menjalankan pemeriksaan kereta stok mengikut senarai semak syarikat.', 'Melaksanakan kerja baik pulih, servis dan penyediaan kereta sebelum dijual.', 'Merekod kos alat ganti dan kerja baik pulih dalam sistem dengan resit yang sah.', 'Menyediakan kereta untuk pemeriksaan Puspakom apabila diperlukan.', 'Menjaga keselamatan, kebersihan dan peralatan bengkel.'],
  runner: ['Menghantar dan mengambil kereta antara premis, pelanggan, bengkel dan Puspakom.', 'Menguruskan urusan dokumen di JPJ, bank dan agensi berkaitan.', 'Memastikan kereta yang dipandu berada dalam keadaan selamat dan merekod perjalanan dalam sistem.', 'Mematuhi undang-undang jalan raya serta menjaga aset syarikat.'],
  pengurusan: ['Merancang dan memantau operasi harian, jualan dan stok kereta.', 'Menyelia staff serta memastikan prosedur syarikat dipatuhi.', 'Menyemak laporan kewangan, jualan dan prestasi.', 'Mewakili syarikat dalam urusan dengan pembiaya, pembekal dan pelanggan.'],
};
// Rujukan undang-undang (semak semula bila undang-undang berubah)
export const LAW = { minWageMonthly: 1700, minWageNote: 'Perintah Gaji Minimum 2024 (RM1,700 sebulan; dijadual naik ke RM2,000 mulai Jun 2027)', otExemptAbove: 4000 };
const GENERAL = 'Menjalankan tugas-tugas lain yang diarahkan oleh pengurusan dari semasa ke semasa.';

export function appointmentFacts({ staff = {}, hr = {}, pay = null }) {
  const missing = [], f = (v, label) => { const s = String(v ?? '').trim(); if (!s) { missing.push(label); return `[ISI ${label.toUpperCase()}]`; } return s; };
  const jawatan = f(hr.position, 'jawatan');
  const tarikh = hr.join_date ? longDate(hr.join_date) : f('', 'tarikh mula');
  let gaji;
  if (pay && num(pay.rate)) {
    gaji = pay.pay_type === 'daily' ? `Gaji harian sebanyak ${rm(pay.rate)} bagi setiap hari bekerja` : pay.pay_type === 'hourly' ? `Gaji sebanyak ${rm(pay.rate)} sejam` : `Gaji pokok sebanyak ${rm(pay.rate)} sebulan`;
  } else gaji = f('', 'gaji pokok');
  const warnings = [];
  if (pay && num(pay.rate)) {
    const monthly = pay.pay_type === 'daily' ? +pay.rate * 26 : pay.pay_type === 'hourly' ? +pay.rate * 8 * 26 : +pay.rate;
    if (monthly < LAW.minWageMonthly && !['part_time', 'intern'].includes(hr.employment_type)) warnings.push(`Gaji (anggaran ${rm(monthly)} sebulan) di bawah gaji minimum ${rm(LAW.minWageMonthly)} — ${LAW.minWageNote}.`);
    const hourly = monthly / 26 / 8;
    if (num(pay.ot_rate) && +pay.ot_rate + 0.005 < hourly * 1.5 && monthly <= LAW.otExemptAbove) warnings.push(`Kadar OT ${rm(pay.ot_rate)}/jam kurang daripada 1.5 kali kadar sejam (minimum ${rm(hourly * 1.5)}/jam) mengikut seksyen 60A(3) Akta Kerja 1955.`);
  }
  return { missing, warnings, jawatan, tarikh, gaji, allowance: pay && num(pay.allowance) ? rm(pay.allowance) : '', ot: pay && num(pay.ot_rate) ? rm(pay.ot_rate) : '' };
}

// V160: mode 'appointment' | 'offer' | 'contract' — tajuk, terma tempoh & ayat penerimaan berbeza
export function buildAppointmentLetter({ staff = {}, hr = {}, pay = null, ai = null, today = new Date(), mode = 'appointment', input = {} }) {
  const F = appointmentFacts({ staff, hr, pay }), missing = [...F.missing], warnings = [...F.warnings];
  const name = String(staff.full_name || hr.full_name || '').trim() || '[ISI NAMA]';
  const ic = String(hr.ic_no || '').trim();
  const addr = String(hr.address || '').trim();
  const emp = EMP[hr.employment_type] || 'Tetap';
  const prob = num(hr.probation_months);
  const loc = String(hr.work_location || '').trim() || 'Premis ABE DIN AUTO, 926-D Kampung Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan';
  const tugas = (ai?.tugas?.length ? ai.tugas : (FALLBACK[hr.category] || FALLBACK.sales)).map(s => String(s).trim()).filter(Boolean);
  if (!tugas.some(t => /tugas(-tugas)? lain/i.test(t))) tugas.push(GENERAL);
  const pembukaan = ai?.pembukaan || (mode === 'offer'
    ? `Merujuk kepada temu duga dan proses pemilihan yang telah dijalankan, pihak pengurusan ABE DIN AUTO dengan sukacitanya menawarkan jawatan ${F.jawatan} kepada tuan/puan tertakluk kepada terma dan syarat di bawah.`
    : mode === 'contract'
    ? `Kontrak ini mengandungi terma dan syarat pekerjaan yang dipersetujui bersama antara ABE DIN AUTO dan tuan/puan bagi jawatan ${F.jawatan}.`
    : `Dengan sukacitanya dimaklumkan bahawa pihak pengurusan ABE DIN AUTO bersetuju melantik tuan/puan sebagai ${F.jawatan}. Tuan/puan diharap dapat menyumbang kepada perkhidmatan yang jujur, pantas dan mesra pelanggan yang menjadi pegangan syarikat.`);
  const penutup = ai?.penutup || (mode === 'offer'
    ? 'Pihak pengurusan menantikan kehadiran tuan/puan untuk bersama-sama ABE DIN AUTO.'
    : mode === 'contract'
    ? 'Kedua-dua pihak bersetuju untuk mematuhi terma dan syarat kontrak ini sepanjang tempoh perkhidmatan.'
    : 'Pihak pengurusan berharap tuan/puan dapat menjalankan tugas dengan penuh amanah, berdisiplin dan bertanggungjawab. Selamat datang dan selamat bertugas bersama ABE DIN AUTO.');
  const kontrakMula = input.mula || hr.join_date || '', kontrakAkhir = input.akhir || hr.contract_end || '';
  if (mode === 'contract' && !kontrakAkhir) missing.push('tarikh tamat kontrak');
  const sahHari = Math.max(1, Math.min(60, num(input.sah_hari) || 7));
  const tarikhSurat = longDate(new Date(today.getTime() + 8 * 3600000).toISOString());
  const L = [];
  L.push(`${name}${ic ? `\nNo. K/P: ${ic}` : ''}${addr ? `\n${addr}` : ''}`);
  L.push(`Tarikh: ${tarikhSurat}`);
  L.push('Tuan/Puan,');
  L.push(mode === 'offer' ? `TAWARAN PEKERJAAN SEBAGAI ${F.jawatan.toUpperCase()}` : mode === 'contract' ? `KONTRAK PEKERJAAN: ${F.jawatan.toUpperCase()}` : `TAWARAN PERLANTIKAN SEBAGAI ${F.jawatan.toUpperCase()}`);
  L.push(pembukaan);
  L.push(`1. JAWATAN DAN TARIKH MULA BERTUGAS\n   a) Jawatan: ${F.jawatan}${hr.department ? `\n   b) Jabatan: ${hr.department}` : ''}\n   ${hr.department ? 'c' : 'b'}) Tarikh mula bertugas: ${F.tarikh}\n   ${hr.department ? 'd' : 'c'}) Tempat bertugas: ${loc}\n   ${hr.department ? 'e' : 'd'}) Melapor kepada: Pengurusan ABE DIN AUTO`);
  if (mode === 'contract') L.push(`2. TEMPOH KONTRAK\n   a) Kontrak ini bermula pada ${kontrakMula ? longDate(kontrakMula) : '[ISI TARIKH MULA]'} dan berakhir pada ${kontrakAkhir ? longDate(kontrakAkhir) : '[ISI TARIKH TAMAT KONTRAK]'}.\n   b) Kontrak ini tamat secara automatik pada tarikh tersebut melainkan disambung secara bertulis oleh kedua-dua pihak.\n   c) Hak dan faedah di bawah Akta Kerja 1955 terpakai sepanjang tempoh kontrak.`);
  else L.push(`2. TARAF PERKHIDMATAN\n   Perlantikan ini adalah secara ${emp}${hr.category && CAT[hr.category] ? ` dalam kategori ${CAT[hr.category]}` : ''}.${prob ? ` Tuan/puan akan menjalani tempoh percubaan selama ${prob} bulan bermula dari tarikh lapor diri. Prestasi, disiplin dan kehadiran akan dinilai sebelum pengesahan jawatan; tempoh percubaan boleh dilanjutkan jika perlu.` : ''}${hr.employment_type === 'contract' && hr.contract_end ? ` Kontrak ini berakhir pada ${longDate(hr.contract_end)} melainkan disambung secara bertulis.` : ''}`);
  L.push(`3. SKOP TUGAS\n${tugas.map((t, i) => `   ${String.fromCharCode(97 + i)}) ${t}`).join('\n')}`);
  L.push(`4. GAJI DAN ELAUN\n   a) ${F.gaji}.${F.allowance ? `\n   b) Elaun tetap sebanyak ${F.allowance} sebulan.` : ''}\n   ${F.allowance ? 'c' : 'b'}) Kerja lebih masa hendaklah diluluskan terlebih dahulu dan dibayar tidak kurang daripada 1.5 kali kadar gaji sejam pada hari bekerja biasa, 2 kali pada hari rehat dan 3 kali pada hari cuti am${F.ot ? ` (kadar OT hari biasa: ${F.ot} sejam)` : ''}, mengikut seksyen 60, 60A dan 60D Akta Kerja 1955.\n   ${F.allowance ? 'd' : 'c'}) Tempoh gaji ialah satu (1) bulan kalendar. Gaji dibayar ke akaun bank yang didaftarkan tidak lewat daripada hari ketujuh (7) selepas tamat tempoh gaji (seksyen 19 Akta Kerja 1955).\n   ${F.allowance ? 'e' : 'd'}) Potongan gaji hanya dibuat setakat yang dibenarkan oleh undang-undang (seksyen 24 Akta Kerja 1955), termasuk caruman berkanun dan bayaran balik pendahuluan gaji. Slip gaji disediakan melalui sistem ABE DIN AUTO.`);
  L.push(`5. WAKTU BEKERJA DAN KEHADIRAN\n   a) Hari bekerja: Sabtu hingga Khamis. Jumaat ialah hari rehat mingguan (seksyen 59 Akta Kerja 1955).\n   b) Waktu bekerja: 9.00 pagi hingga 6.00 petang dengan rehat selama 1 jam. Waktu bekerja biasa tidak melebihi 8 jam sehari dan 45 jam seminggu (seksyen 60A Akta Kerja 1955); jam bekerja melebihi had ini dikira sebagai kerja lebih masa dan dibayar mengikut perkara 4.\n   c) Kehadiran direkod melalui sistem kehadiran syarikat (punch masuk/balik dengan swafoto dan lokasi). Masa tidak bekerja tanpa cuti yang diluluskan adalah tidak bergaji.\n   d) Jadual kerja boleh diselaraskan mengikut keperluan operasi dengan makluman terlebih dahulu, tertakluk kepada had di atas.`);
  L.push(`6. CUTI (Akta Kerja 1955)\n   a) Cuti tahunan bergaji (seksyen 60E): 8 hari setahun bagi perkhidmatan kurang 2 tahun; 12 hari bagi 2 hingga kurang 5 tahun; 16 hari bagi 5 tahun ke atas${num(hr.al_days) > 8 ? `. Kelayakan tuan/puan: ${num(hr.al_days)} hari setahun` : ''}.\n   b) Cuti sakit bergaji (seksyen 60F) dengan sijil sakit yang sah: 14 hari setahun bagi perkhidmatan kurang 2 tahun; 18 hari bagi 2 hingga kurang 5 tahun; 22 hari bagi 5 tahun ke atas. Cuti hospitalisasi sehingga 60 hari setahun (termasuk cuti sakit).\n   c) Cuti kelepasan am bergaji sekurang-kurangnya 11 hari setahun termasuk lima (5) hari wajib, mengikut seksyen 60D dan senarai yang diwartakan bagi negeri Kelantan.\n   d) Cuti bersalin 98 hari berturut-turut bagi pekerja wanita yang layak, dan cuti paterniti 7 hari berturut-turut bagi pekerja lelaki yang telah berkahwin dan layak (seksyen 37 dan 60FA).\n   e) Semua permohonan cuti dibuat melalui sistem ABE DIN AUTO dan tertakluk kepada kelulusan, kecuali cuti yang menjadi hak di bawah undang-undang.`);
  L.push('7. CARUMAN BERKANUN\n   Syarikat akan membuat caruman KWSP (Akta KWSP 1991), PERKESO (Akta Keselamatan Sosial Pekerja 1969), SIP (Akta Sistem Insurans Pekerjaan 2017) serta potongan cukai bulanan (PCB) mengikut kadar yang berkuat kuasa.');
  L.push('8. PERATURAN DAN TATATERTIB\n   a) Tuan/puan hendaklah mematuhi peraturan, polisi dan arahan syarikat yang berkuat kuasa dari semasa ke semasa.\n   b) Semua maklumat syarikat, pelanggan, harga, pembiaya dan data sistem adalah sulit dan tidak boleh didedahkan kepada pihak luar semasa dan selepas perkhidmatan.\n   c) Aset syarikat termasuk kereta stok, kunci, dokumen dan peralatan hendaklah dijaga dengan baik dan dipulangkan apabila diminta atau apabila perkhidmatan tamat.\n   d) Pemanduan kereta syarikat atau kereta stok hanya dibenarkan dengan lesen memandu yang sah dan kebenaran pengurusan.');
  L.push('9. PENAMATAN PERKHIDMATAN\n   a) Mana-mana pihak boleh menamatkan perkhidmatan ini dengan notis bertulis atau bayaran gaji sebagai ganti notis, mengikut tempoh yang sama bagi kedua-dua pihak (seksyen 12 dan 13 Akta Kerja 1955): empat (4) minggu bagi perkhidmatan kurang 2 tahun; enam (6) minggu bagi 2 hingga kurang 5 tahun; lapan (8) minggu bagi 5 tahun ke atas.\n   b) Syarikat boleh menamatkan perkhidmatan tanpa notis atas salah laku yang dibuktikan selepas siasatan wajar dijalankan (seksyen 14 Akta Kerja 1955).\n   c) Semua aset syarikat hendaklah dipulangkan dan baki gaji dibayar mengikut seksyen 20 Akta Kerja 1955.');
  L.push('10. GANGGUAN SEKSUAL DAN DISKRIMINASI\n   Syarikat tidak bertolak ansur dengan gangguan seksual dan diskriminasi. Sebarang aduan boleh dibuat kepada pengurusan dan akan disiasat mengikut Bahagian XVA dan seksyen 69F Akta Kerja 1955.');
  L.push(penutup);
  L.push(mode === 'offer'
    ? `Tawaran ini sah selama ${sahHari} hari dari tarikh surat ini. Sila tandatangan surat ini melalui sistem ABE DIN AUTO dalam tempoh tersebut sebagai tanda penerimaan. Tawaran ini terbatal secara automatik jika tidak diterima dalam tempoh yang ditetapkan.`
    : mode === 'contract'
    ? 'Dengan menandatangani kontrak ini melalui sistem ABE DIN AUTO, tuan/puan mengakui telah membaca, memahami dan bersetuju dengan semua terma dan syarat di atas.'
    : 'Sila tandatangan surat ini melalui sistem ABE DIN AUTO dalam tempoh tujuh (7) hari dari tarikh surat sebagai tanda penerimaan tawaran perlantikan ini.');
  L.push('Sekian, terima kasih.');
  return {
    kind: mode, recipient: name, subject: mode === 'offer' ? `Tawaran Pekerjaan sebagai ${F.jawatan}` : mode === 'contract' ? `Kontrak Pekerjaan sebagai ${F.jawatan}` : `Tawaran Perlantikan sebagai ${F.jawatan}`,
    body: L.join('\n\n'), effective_date: (mode === 'contract' ? kontrakMula : hr.join_date) || null,
    reason: ai ? 'Dijana automatik dari profil HR & gaji, ayat oleh AI' : 'Dijana automatik dari profil HR & gaji (templat)',
    missing, warnings, usedAi: !!ai,
  };
}

export async function generateAppointment(ctx, staff) {
  const client = ctx.client;
  const [h, p] = await Promise.all([
    client.from('staff_hr').select('*').eq('staff_id', staff.id).maybeSingle(),
    client.from('staff_pay').select('*').eq('staff_id', staff.id).maybeSingle(),
  ]);
  if (h.error) throw h.error; if (p.error) throw p.error;
  const hr = h.data || {}, pay = p.data || null;
  let ai = null, aiErr = '';
  if (String(hr.position || '').trim()) {
    try {
      const { data, error } = await client.functions.invoke('hr-letter-ai', { body: { jawatan: hr.position, jabatan: hr.department || '', kategori: CAT[hr.category] || '', jenis: EMP[hr.employment_type] || '' } });
      if (error) throw error; if (data?.error) throw Error(data.error);
      if (data?.pembukaan && Array.isArray(data.tugas)) ai = data;
    } catch (e) { aiErr = e?.message || String(e); }
  } else aiErr = 'Jawatan belum diisi';
  return { ...buildAppointmentLetter({ staff, hr, pay, ai }), aiErr };
}
