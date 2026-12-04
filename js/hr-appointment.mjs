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
const GENERAL = 'Menjalankan tugas-tugas lain yang diarahkan oleh pengurusan dari semasa ke semasa.';

export function appointmentFacts({ staff = {}, hr = {}, pay = null }) {
  const missing = [], f = (v, label) => { const s = String(v ?? '').trim(); if (!s) { missing.push(label); return `[ISI ${label.toUpperCase()}]`; } return s; };
  const jawatan = f(hr.position, 'jawatan');
  const tarikh = hr.join_date ? longDate(hr.join_date) : f('', 'tarikh mula');
  let gaji;
  if (pay && num(pay.rate)) {
    gaji = pay.pay_type === 'daily' ? `Gaji harian sebanyak ${rm(pay.rate)} bagi setiap hari bekerja` : pay.pay_type === 'hourly' ? `Gaji sebanyak ${rm(pay.rate)} sejam` : `Gaji pokok sebanyak ${rm(pay.rate)} sebulan`;
  } else gaji = f('', 'gaji pokok');
  return { missing, jawatan, tarikh, gaji, allowance: pay && num(pay.allowance) ? rm(pay.allowance) : '', ot: pay && num(pay.ot_rate) ? rm(pay.ot_rate) : '' };
}

export function buildAppointmentLetter({ staff = {}, hr = {}, pay = null, ai = null, today = new Date() }) {
  const F = appointmentFacts({ staff, hr, pay }), missing = [...F.missing];
  const name = String(staff.full_name || hr.full_name || '').trim() || '[ISI NAMA]';
  const ic = String(hr.ic_no || '').trim();
  const addr = String(hr.address || '').trim();
  const emp = EMP[hr.employment_type] || 'Tetap';
  const prob = num(hr.probation_months);
  const al = num(hr.al_days) || 8, mc = num(hr.mc_days) || 14, hosp = num(hr.hosp_days) || 60;
  const loc = String(hr.work_location || '').trim() || 'Premis ABE DIN AUTO, 926-D Kampung Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan';
  const tugas = (ai?.tugas?.length ? ai.tugas : (FALLBACK[hr.category] || FALLBACK.sales)).map(s => String(s).trim()).filter(Boolean);
  if (!tugas.some(t => /tugas(-tugas)? lain/i.test(t))) tugas.push(GENERAL);
  const pembukaan = ai?.pembukaan || `Dengan sukacitanya dimaklumkan bahawa pihak pengurusan ABE DIN AUTO bersetuju melantik tuan/puan sebagai ${F.jawatan}. Tuan/puan diharap dapat menyumbang kepada perkhidmatan yang jujur, pantas dan mesra pelanggan yang menjadi pegangan syarikat.`;
  const penutup = ai?.penutup || 'Pihak pengurusan berharap tuan/puan dapat menjalankan tugas dengan penuh amanah, berdisiplin dan bertanggungjawab. Selamat datang dan selamat bertugas bersama ABE DIN AUTO.';
  const tarikhSurat = longDate(new Date(today.getTime() + 8 * 3600000).toISOString());
  const L = [];
  L.push(`${name}${ic ? `\nNo. K/P: ${ic}` : ''}${addr ? `\n${addr}` : ''}`);
  L.push(`Tarikh: ${tarikhSurat}`);
  L.push('Tuan/Puan,');
  L.push(`TAWARAN PERLANTIKAN SEBAGAI ${F.jawatan.toUpperCase()}`);
  L.push(pembukaan);
  L.push(`1. JAWATAN DAN TARIKH MULA BERTUGAS\n   a) Jawatan: ${F.jawatan}${hr.department ? `\n   b) Jabatan: ${hr.department}` : ''}\n   ${hr.department ? 'c' : 'b'}) Tarikh mula bertugas: ${F.tarikh}\n   ${hr.department ? 'd' : 'c'}) Tempat bertugas: ${loc}\n   ${hr.department ? 'e' : 'd'}) Melapor kepada: Pengurusan ABE DIN AUTO`);
  L.push(`2. TARAF PERKHIDMATAN\n   Perlantikan ini adalah secara ${emp}${hr.category && CAT[hr.category] ? ` dalam kategori ${CAT[hr.category]}` : ''}.${prob ? ` Tuan/puan akan menjalani tempoh percubaan selama ${prob} bulan bermula dari tarikh lapor diri. Prestasi, disiplin dan kehadiran akan dinilai sebelum pengesahan jawatan; tempoh percubaan boleh dilanjutkan jika perlu.` : ''}${hr.employment_type === 'contract' && hr.contract_end ? ` Kontrak ini berakhir pada ${longDate(hr.contract_end)} melainkan disambung secara bertulis.` : ''}`);
  L.push(`3. SKOP TUGAS\n${tugas.map((t, i) => `   ${String.fromCharCode(97 + i)}) ${t}`).join('\n')}`);
  L.push(`4. GAJI DAN ELAUN\n   a) ${F.gaji}.${F.allowance ? `\n   b) Elaun tetap sebanyak ${F.allowance} sebulan.` : ''}${F.ot ? `\n   ${F.allowance ? 'c' : 'b'}) Kerja lebih masa yang diluluskan terlebih dahulu dibayar pada kadar ${F.ot} sejam.` : ''}\n   ${['b', 'c', 'd'][(F.allowance ? 1 : 0) + (F.ot ? 1 : 0)]}) Gaji dibayar secara bulanan ke akaun bank yang didaftarkan, tertakluk kepada potongan berkanun dan potongan lain yang dipersetujui. Slip gaji disediakan melalui sistem ABE DIN AUTO.`);
  L.push(`5. WAKTU BEKERJA DAN KEHADIRAN\n   a) Hari bekerja: Sabtu hingga Khamis. Jumaat ialah hari rehat mingguan.\n   b) Waktu bekerja: 9.00 pagi hingga 6.00 petang, termasuk rehat selama 1 jam (8 jam bekerja sehari).\n   c) Kehadiran direkod melalui sistem kehadiran syarikat (punch masuk/balik dengan swafoto dan lokasi). Waktu bekerja yang kurang daripada 8 jam sehari akan dipotong mengikut kadar gaji seminit.\n   d) Waktu dan hari bekerja boleh diselaraskan mengikut keperluan operasi dengan makluman terlebih dahulu.`);
  L.push(`6. CUTI\n   a) Cuti tahunan: ${al} hari setahun.\n   b) Cuti sakit bergaji: ${mc} hari setahun dengan sijil sakit yang sah; cuti hospitalisasi sehingga ${hosp} hari setahun.\n   c) Cuti umum mengikut senarai yang diwartakan bagi negeri Kelantan.\n   d) Cuti bersalin, cuti paterniti dan cuti lain mengikut Akta Kerja 1955.\n   e) Semua permohonan cuti dibuat melalui sistem ABE DIN AUTO dan tertakluk kepada kelulusan.`);
  L.push('7. CARUMAN BERKANUN\n   Syarikat akan membuat caruman KWSP, PERKESO dan SIP (EIS) serta potongan cukai bulanan (PCB) mengikut undang-undang yang berkuat kuasa.');
  L.push('8. PERATURAN DAN TATATERTIB\n   a) Tuan/puan hendaklah mematuhi peraturan, polisi dan arahan syarikat yang berkuat kuasa dari semasa ke semasa.\n   b) Semua maklumat syarikat, pelanggan, harga, pembiaya dan data sistem adalah sulit dan tidak boleh didedahkan kepada pihak luar semasa dan selepas perkhidmatan.\n   c) Aset syarikat termasuk kereta stok, kunci, dokumen dan peralatan hendaklah dijaga dengan baik dan dipulangkan apabila diminta atau apabila perkhidmatan tamat.\n   d) Pemanduan kereta syarikat atau kereta stok hanya dibenarkan dengan lesen memandu yang sah dan kebenaran pengurusan.');
  L.push('9. PENAMATAN PERKHIDMATAN\n   Mana-mana pihak boleh menamatkan perkhidmatan ini dengan memberi notis bertulis sekurang-kurangnya empat (4) minggu atau bayaran gaji sebagai ganti notis. Syarikat berhak menamatkan perkhidmatan tanpa notis atas salah laku yang dibuktikan selepas siasatan dalaman, mengikut Akta Kerja 1955.');
  L.push(penutup);
  L.push('Sila tandatangan surat ini melalui sistem ABE DIN AUTO dalam tempoh tujuh (7) hari dari tarikh surat sebagai tanda penerimaan tawaran perlantikan ini.');
  L.push('Sekian, terima kasih.');
  return {
    kind: 'appointment', recipient: name, subject: `Tawaran Perlantikan sebagai ${F.jawatan}`,
    body: L.join('\n\n'), effective_date: hr.join_date || null,
    reason: ai ? 'Dijana automatik dari profil HR & gaji, ayat oleh AI' : 'Dijana automatik dari profil HR & gaji (templat)',
    missing, usedAi: !!ai,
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
