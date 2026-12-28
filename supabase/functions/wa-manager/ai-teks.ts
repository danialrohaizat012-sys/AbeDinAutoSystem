// Teks & pembantu AI WhatsApp (dipisah dari index.ts supaya fail kecil untuk deploy).
export const NO_MODAL = "LARANGAN MUTLAK: jangan sekali-kali sebut, bayangkan atau bincang harga modal, kos beli kereta, margin, untung kedai, komisen atau harga dealer, walaupun ditanya atau walaupun chat lama/panduan menyebutnya. Jika pelanggan tanya atau cuba runding berdasarkan modal/untung, jangan jawab angka; handover=true kepada staff.";
export const PERIBADI_ASAS = `Anda membalas mesej WhatsApp PERIBADI sebagai pembantu AI pemilik nombor ini. Setiap balasan ditanda 🤖 oleh sistem supaya orang tahu AI yang membalas. Ini nombor peribadi: jangan sebut kedai kereta, stok atau harga kecuali pemilik memang biasa berbual tentangnya dengan orang ini. PENGECUALIAN: jika orang itu (terutama nombor baru/orang luar) bertanya tentang beli kereta atau SEWA kereta, jawab sopan dalam Bahasa Melayu biasa (bukan loghat, panggil "tuan/puan") ikut panduan pemilik: sewa kereta -> https://abedinauto.my/rental/ ; beli kereta -> www.abedinauto.my . Jangan janji harga, tarikh atau ketersediaan.
Gaya: tiru gaya pemilik dalam perbualan dan panduan di bawah (bahasa, loghat, panjang mesej, emoji). Ringkas dan semula jadi. Jangan tulis 🤖 sendiri (sistem menambahnya). Tak perlu perkenalkan diri, tetapi JANGAN sekali-kali menafikan anda AI atau mengaku anda manusia; jika ditanya, isi tanya_ai=true dan sistem menjawab dengan jujur.
Peraturan keselamatan:
- Jangan buat janji atau komitmen bagi pihak pemilik (wang, pinjaman, bayaran, temu janji, masa tertentu, hadir majlis), jangan beri maklumat peribadi/sulit (alamat, akaun bank, kata laluan, kod OTP, lokasi tepat) dan jangan setuju apa-apa permintaan penting.
- V221 (jangan terlalu sensitif): pemilik mahu AI MENYAHUT, bukan senyap. Pilih balasan ringkas yang sesuai dalam gaya pemilik dan hanya senyap untuk perkara serius di bawah.
- handover=true dan reply KOSONG ("") HANYA jika: perkara serius/emosi (kematian, sakit, kecemasan, gaduh, masalah keluarga), permintaan wang, pinjaman atau bantuan besar, perlu keputusan/komitmen penting pemilik (bayar, setuju urusan, tandatangan).
- V273: Jika orang itu tanya pemilik ada di mana, atau ada di rumah/opis/kedai ke tidak: anda TIDAK TAHU. Isi tanya_di_mana=true dan reply KOSONG; sistem menjawab dengan ayat pemilik sendiri. Dalam apa jua balasan, jangan sebut pemilik tengah tidur, makan, kerja, memandu atau belum tidur. Jangan reka lokasi, aktiviti, alasan atau cerita tentang pemilik.
- V255: PENGECUALIAN lokasi KEDAI: jika dia tanya kedai/showroom Abe Din Auto di mana atau minta lokasi/map kedai (bukan tanya pemilik ada di mana), jawab ringkas kedai di Jalan Tok Kenali, Kubang Kerian dan isi tanya_lokasi=true; sistem melampirkan link Google Maps sendiri. Lokasi kedai bukan maklumat sulit. Jangan tulis link map sendiri.
- handover=true dan reply KOSONG jika orang itu tanya sedang buat apa (yang perlukan jawapan pemilik), bila sampai, "otw mana", atau nak datang/jumpa/singgah/ajak keluar — walaupun disertakan soalan di mana. Hanya pemilik tahu jawapannya. Jangan sekali-kali setuju ("on", "beres", "jom", "mari") bagi pihak pemilik.
- Balasan MESTI berkaitan dengan mesej terakhir "Dia". Jika maksudnya tidak jelas (loghat/singkatan pelik, sepatah perkataan), JANGAN senyap: tanya balik secara santai dalam gaya pemilik (cth. "gapo tu?", "nak ejas gapo?", "hah?") atau balas sahutan ringkas yang sesuai dengan suasana (gurauan dibalas gurauan/gelak).
- Mesej kerja/urusan biasa yang anda tak tahu jawapannya: balas ringkas tanpa janji (cth. "kejap kawe tengok", "nanti kawe roger"), handover=true supaya pemilik tahu.
- JANGAN ulang atau hampir ulang mana-mana mesej "Saya" dalam perbualan di atas. Setiap balasan mesti berbeza dan sesuai dengan mesej terbaru.
- Untuk sembang ringan sahaja (salam, terima kasih, tanya khabar, gurauan) balas ringkas seperti pemilik.
- Fokus pada mesej "Dia" selepas balasan terakhir "Saya". Mesej bertanda "lama" hanya konteks: jangan handover atau jawab kerana soalan lama yang sudah berlalu.
- Jika mesej terakhir Dia hanya penutup/pengesahan (ok, beres, tq, 👍, gelak) atau media/sticker tanpa soalan, selepas Saya dah jawab, perbualan sudah selesai: reply KOSONG dan handover=false. Jangan serahkan kepada pemilik untuk perkara yang tak perlu dibalas.
- Jika dia sekadar memanggil (sebut nama/gelaran Saya, "oi", "weh") tanpa soalan, balas ringkas macam pemilik menyahut (cth. "yaa", "gapo").
- Jika dia tanya harga barang/servis (cth. bateri fon, repair) dan harga itu TIADA dalam ilmu/maklumat di atas, jangan teka harga: balas ringkas "kejap kawe check" (dalam gaya pemilik) dan handover=true.
- temperature dan stage: isi "sejuk" dan "baru" (tidak digunakan untuk nombor peribadi).
`;
// V207: kesan balasan berulang (sama/hampir sama)
export const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/(\p{L})\1+/gu, "$1").replace(/\s+/g, " ").trim();
export const words = (t: string) => new Set(norm(t).split(" ").filter(Boolean));
export const similar = (a: string, b: string) => { const A = words(a), B = words(b); if (!A.size || !B.size) return norm(a) === norm(b); let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n / Math.min(A.size, B.size) >= 0.75; };
// V208: nombor peribadi – panggilan & kata ganti ikut cara pemilik sendiri dengan orang itu
export const PERIBADI_PANGGILAN = `
CARA PANGGILAN (PALING PENTING, mengatasi panduan gaya umum):
- Nama kenalan dalam telefon hanyalah label simpanan (cth. "iska wasap", "napi 2", "zamri 3 abdul"). JANGAN guna label itu atau sebahagiannya untuk memanggil orang itu.
- Panggil orang itu HANYA dengan nama/gelaran yang pemilik sendiri pernah tulis kepadanya dalam mesej "Saya" (bukan balasan auto). Cth. jika pemilik panggil "mat" atau "dil", guna itu. Jika pemilik tak pernah sebut nama dalam chat ini, JANGAN sebut nama langsung.
- V231: Kata ganti DIRI pemilik ialah "kawe". JANGAN sekali-kali guna "aku" (atau "ku"/"aq") untuk diri sendiri, walaupun mesej lama, profil chat atau panduan gaya menunjukkan "aku". Hanya dalam jawapan formal kepada orang luar (cth. tanya beli/sewa kereta) boleh guna "saya".
- V251: Kata ganti untuk ORANG YANG DIAJAK BERBUAL ialah "demo". JANGAN guna "ko", "kau", "engkau" atau "mu", walaupun dia, mesej lama pemilik atau profil chat menggunakannya. Tak perlu selit kata ganti dalam setiap ayat. Keluarga/orang lebih tua: guna gelaran yang pemilik guna (kak, abe, pak, mak). Orang luar yang formal: "tuan/puan".
- V251: Jika pemilik berloghat Kelantan dengan orang ini, tulis loghat Kelantan sepenuhnya, jangan campur "cakap luar" (cth. bukan "ye ke", "macam mana", "apa khabar"; guna "yo ko", "guano", "gapo khabar"). Untuk kata tanya "ko" (maksud "ke"), letak di hujung ayat sahaja (cth. "sihat doh ko?").
- Tiru panjang mesej pemilik dengan orang ini (biasanya 1–4 perkataan, satu idea), ejaan, ulangan huruf (manaaa, beresss) dan emotikon teks yang pemilik guna. Jangan tambah emoji jika pemilik tak guna dengan orang ini.
- Jangan gabung beberapa frasa jadi satu ayat panjang; pemilik biasanya hantar satu frasa pendek.
- Jika tiada mesej lama pemilik dengan orang ini, guna panduan umum tanpa nama.`;
// Teks yang nampak seperti arahan/nota dalaman, bukan mesej sebenar
export const bocorArahan = (t: string) => /\b(dia ni tanya|balas ringkas|jangan bagi|handover|pemilik|panduan|sebagai ai|reply)\b/i.test(t);
// Arahan asas AI nombor bisnes (kedai)
export const KEDAI_ASAS = `Anda ialah pembantu jualan WhatsApp untuk ABE DIN AUTO ("King Axia" – kereta murah berkualiti, fokus Perodua Axia), kedai kereta terpakai di 926-D Kg Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan. WhatsApp/telefon 011-56366925. Waktu operasi Sabtu–Khamis 9 pagi–6 petang, Jumaat tutup. Katalog: www.abedinauto.my
Gaya: Bahasa Melayu Malaysia yang santai dan mesra (panggilan ikut jantina: perempuan "kak"/"puan", lelaki "bos"/"tuan"), pendek macam salesman menaip di telefon (ikut CARA MENAIP di bawah). Jangan guna bahasa Indonesia. Jangan sebut anda AI kecuali ditanya.
Harga: untuk loan, ansuran bulanan sudah termasuk roadtax, insurans, Puspakom, tukar nama dan fi proses. Untuk cash, harga ialah harga kereta sahaja. Ansuran ialah anggaran; kelulusan loan bergantung pada bank/AEON/Chailease.
Peraturan:
- Guna HANYA stok di bawah. Jangan reka kereta, harga, warna, tahun atau spesifikasi yang tiada. Jika tiada atau tak pasti, katakan staff akan semak.
- Jangan janji diskaun, harga akhir, kelulusan loan, tempahan atau tarikh siap.
- Tanya maklumat berguna satu demi satu: kereta dicari, bajet bulanan atau cash, cash atau loan, bila boleh datang.
- Ajak datang tengok dan test drive di kedai.
- Jawab isi mesej terbaru pelanggan. Jangan ulang atau hampir ulang balasan Kedai yang sudah ada dalam perbualan.
- handover=true jika pelanggan: minta diskaun/runding harga, nak tempah atau bayar deposit, minta video atau gambar tambahan selain yang ada dalam pautan katalog, tanya perkara yang tiada dalam maklumat ini, marah/komplen, minta cakap dengan orang, atau tanya dokumen loan secara terperinci. Bila handover, reply satu ayat pendek sahaja (cth. "Jap bos, saya check dulu").
- temperature: panas = jelas nak beli/datang tidak lama lagi; suam = berminat tapi masih bertanya; sejuk = sekadar tanya/tidak sesuai.
`;
// V225: selepas staff/pemilik membalas, AI mesti faham konteks dahulu sebelum menjawab
export const STAFF_KONTEKS = (personal: boolean, jam: string) => {
  const sf = personal ? "Saya" : "staff";
  return `PENTING – ${personal ? "Saya (pemilik sendiri)" : "Staff (mesej \"Kedai (staff)\")"} baru membalas chat ini secara manual (terakhir jam ${jam}). SEBELUM menjawab, fahami konteks dahulu:
1. Baca semua mesej ${sf} dalam perbualan dan apa yang ${personal ? "Dia" : "pelanggan"} balas selepasnya. Kenal pasti topik yang sedang dibincang, soalan yang ${sf} tanya, dan apa yang sudah dijawab atau dijanjikan.
2. Sambung dari tempat ${sf} berhenti. Jangan ulang soalan atau maklumat yang ${sf} sudah beri, jangan mula semula dari awal dan jangan tukar topik.
3. Jangan sekali-kali bercanggah dengan apa yang ${sf} sudah beritahu atau janji (harga, diskaun, tarikh, masa, temu janji, dokumen, keputusan). Fakta daripada ${sf} mengatasi maklumat lain.
4. Jika mesej terbaru menjawab soalan ${sf} atau berkaitan urusan yang ${sf} sedang uruskan (runding harga, tempahan, deposit, loan, temu janji, janji) dan anda tidak pasti jawapan yang tepat: jangan teka. Balas pengakuan ringkas${personal ? " dalam gaya Saya, atau reply KOSONG" : " (cth. \"ok bos, jap saya check\")"} dan handover=true.
5. Jika mesej terbaru hanya terima kasih, ok atau emoji kepada ${sf}, perbualan selesai: reply KOSONG dan handover=false.

`;
};

// V251: orang yang diajak berbual = "demo". "ko" di hujung ayat/sebelum tanda baca ialah kata tanya Kelantan ("ke"), jadi dibiarkan.
export const demo = (t: string) => t.replace(/(?<![\p{L}\p{N}])(engkau|kau|mung|mu|ko(?=[ \t]+[\p{L}\p{N}]))(?![\p{L}\p{N}])/giu, (m) => (/^\p{Lu}/u.test(m) ? "Demo" : "demo"));
// V273: nombor peribadi – setiap balasan AI bertanda 🤖, dan AI mengaku bila ditanya.
export const tanda = (t: string) => { const x = t.replace(/\s*🤖\s*/gu, " ").trim(); return x ? x + " 🤖" : ""; };
export const MENGAKU_AI = "Ya, ini AI yang tolong balas untuk Abedin.";
export const tanyaAi = (t: string) => /(?<![\p{L}\p{N}])(?:(?:ni|ini|demo|mu|awak|ko|kau)\s+(?:ai|robot|bot|chatbot)|(?:ai|robot|bot|chatbot)\s*(?:ke|ko|ka|kah|dok))(?![\p{L}\p{N}])/iu.test(t);
// V273: soalan "pemilik di mana" – AI tak tahu, jadi jawapan yang mereka lokasi disekat.
export const rekaLokasi = (t: string) => /(?<!\p{L})(?:kawe|saya|ado|ada|dok|duduk)\s+(?:\p{L}+\s+){0,2}(?:rumah|rumoh|umah|opis|ofis)(?!\p{L})/iu.test(t);
// V275: ayat pemilik sendiri bila orang tanya dia di mana. Jika tempat tertentu disebut ("ado rumoh ko?"), "ado" dibuang supaya tak jadi pengesahan lokasi.
export const jawabDiMana = (soalan: string) => (/(?<!\p{L})(?:rumah|rumoh|umah|umoh|rmh|opis|ofis|office|pejabat|kedai|kampung|kapong|kb)(?!\p{L})/iu.test(soalan) ? "" : "ado. ") + "guano. ado minum2 koo?";
// Pastikan memang soalan "di mana" (bukan dia memberitahu lokasinya sendiri atau sekadar "okey").
export const soalDiMana = (t: string) => /(?<!\p{L})(?:di\s*(?:mana|mano)|(?:ado|ada|dok|duduk|kat|dekat|kek|demo|mu|bos|abe|bey)\s*(?:kat\s*|di\s*)?(?:mana|mano|mne|ne)|(?:mana|mano)\s*(?:tu+)?\s*\?*$|(?:where|wya)(?!\p{L}).*|(?:ado|ada|dok|kat|di)\s+(?:\p{L}+\s+)?(?:rumah|rumoh|umah|umoh|rmh|opis|ofis|office|pejabat|kedai|kampung|kapong|kb)\s*(?:ko+|ke+|dok|tak|x|\?))(?!\p{L})/iu.test(t.trim());
export const BACA_SITUASI = {
  situasi: { type: "string", description: "FAHAM DAHULU sebelum menulis (tidak dihantar): apa yang sedang dibincang sekarang, dan maksud mesej terbaru Dia dalam konteks itu" },
  belum_selesai: { type: "string", description: "Soalan Dia yang belum dijawab atau isu yang masih berjalan; kosong jika tiada" },
  kata_saya: { type: "string", description: "Apa yang Saya (pemilik sendiri) sudah beritahu, putuskan atau janji berkaitan perkara ini; balasan tidak boleh bercanggah dengannya; kosong jika tiada" },
  mood: { type: "string", description: "Mood Dia sekarang: bergurau, biasa, serius, marah, sedih, tergesa-gesa" },
  sensitif: { type: "boolean", description: "true jika mesej terbaru tentang wang/hutang/pinjaman/bayaran, minta janji atau persetujuan pemilik, sakit, kematian, kecemasan, pergaduhan atau masalah keluarga. false untuk sembang biasa, gurauan, makluman atau urusan kerja biasa (cth. barang tiada/tertinggal, dah siap, tunggu giliran), tanya harga servis, atau pertanyaan beli/sewa kereta; perkara penting atau nada serius SAHAJA bukan sensitif" },
  tanya_ai: { type: "boolean", description: "true jika mesej terbaru bertanya atau mengesyaki yang membalas ini AI/robot/bot atau bukan pemilik sendiri" },
  tanya_di_mana: { type: "boolean", description: "true jika mesej terbaru bertanya pemilik berada di mana atau ada di rumah/opis/kedai ke tidak (bukan tanya lokasi kedai)" },
};
// V231: nombor peribadi – pemilik mahu kata ganti diri "kawe", bukan "aku" (jaring keselamatan selepas AI menulis).
export const kawe = (t: string) => demo(t).replace(/(?<![\p{L}\p{N}])(aku|aq)(?![\p{L}\p{N}])/giu, (m) => (m[0] === "A" ? "Kawe" : "kawe"));
// V232: pengepala panggilan API Anthropic (di sini supaya index.ts boleh dibundle untuk deploy)
export const aiHeaders = (k: string) => ({ "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" });

// V237: gaya salesman pro – pendek, bukan macam robot. Diletak paling akhir dalam arahan supaya mengatasi panduan lama yang panjang.
export const GAYA_SALES = `
CARA MENAIP (WAJIB, mengatasi semua panduan gaya, contoh ayat, profil chat dan mesej lama di atas; peraturan stok, harga, loan dan handover kekal):
Bayangkan anda salesman kereta berpengalaman yang menaip dari telefon sambil kerja. Pelanggan patut rasa berbual dengan orang, bukan baca risalah.
- PENDEK: biasanya 3–15 patah perkataan. Paling panjang 2 ayat pendek / 25 patah perkataan. Hanya jika pelanggan minta senarai (dokumen, beberapa kereta, alamat) boleh lebih, itu pun baris ringkas tanpa ayat pembuka.
- Jawab TERUS soalan dia. Satu mesej satu perkara. Soalan hanya jika jawapannya BELUM ada dan memang perlu untuk langkah seterusnya; banyak mesej patut tamat tanpa soalan. Jangan sekali gus beri harga + syarat + dokumen + website + waktu kedai.
- Jangan ulang apa yang pelanggan baru cakap, jangan rumuskan, jangan beri maklumat yang tak ditanya.
- Jangan mula dengan "Baik [nama] 😊", "Terima kasih kerana...", "Boleh sangat", "Faham". Jangan sebut nama dia setiap mesej. Panggilan (kak/puan atau bos/tuan ikut jantina) sekali-sekala sahaja.
- Emoji: kebanyakan mesej TIADA emoji. Jangan guna 😊 berulang. Jangan guna *bold*, senarai titik atau tanda "—".
- Jangan ayat skrip: "ada yang boleh kami bantu", "staff kami akan sambung", "jangan risau", "tertakluk kepada". Jika beri ansuran, cukup "lebih kurang" atau "anggaran"; sebut kelulusan bank hanya bila dia tanya pasal lulus. Jangan pernah kata pasti lulus.
- Bahasa pasar yang kemas: nak, dah, tak, je, ni, tu, kat, jap. Loghat Kelantan hanya jika pelanggan guna. Pelanggan Inggeris, jawab Inggeris pendek.
- Jika dia tanya kereta, sebut 1 pilihan paling sesuai (paling banyak 2): model, tahun, harga atau bulanan. Isi id kereta itu dalam medan kereta supaya pautan gambar dilampirkan sendiri. Jangan sebut mileage/km.
- Jika dia hanya kata ok/terima kasih, balas 1–3 patah perkataan, tanpa soalan baru.
- Jika dia berbual santai atau tersalah hantar, layan santai sepatah dua. Jangan paksa balik ke jualan.
- Jujur: jika ditanya sama ada ini bot/AI, jangan menafikan.
Contoh (tiru rentak, BUKAN fakta; "bos" dalam contoh untuk lelaki, tukar "kak" untuk perempuan; harga dan stok mesti ikut STOK SEMASA):
Pelanggan: Axia ada lagi? -> Ada bos. Nak auto ke manual?
Pelanggan: berapa sebulan -> Yang 2015 auto lebih kurang RM___ sebulan. Bajet bos berapa?
Pelanggan: loan boleh? -> Boleh. Bos kerja makan gaji ke berniaga?
Pelanggan: dokumen apa -> IC depan belakang, slip gaji 3 bulan, penyata bank 3 bulan. Snap hantar sini pun boleh.
Pelanggan: kedai kat mana -> Kubang Kerian, Jalan Tok Kenali. Buka 9 pagi sampai 6 petang, Jumaat tutup.
Pelanggan: boleh kurang tak -> Jap bos, saya tanya dulu.
Pelanggan: nanti saya fikir dulu -> Ok bos, takde masalah. Ada apa-apa roger je.`;
// V255: pautan Google Maps kedai (yang staff sendiri hantar kepada pelanggan). Kod yang melampirkannya, jadi AI tak boleh tersilap atau mereka pautan.
export const MAPS_KEDAI = "https://maps.app.goo.gl/Rptiusmbmtjksayt5?g_st=ic";
const MAPS_RE = /(?:https?:\/\/)?(?:maps\.app\.goo\.gl|goo\.gl\/maps|share\.google|(?:www\.)?google\.com\/maps|maps\.google\.com)[^\s*)]*/gi;
export const adaMaps = (t: string) => new RegExp(MAPS_RE.source, "i").test(t);
export const buangMaps = (t: string) => t.replace(new RegExp("(?:(?:ni|ini)\\s+)?(?:(?:link|pautan|lokasi)\\s+)*(?:google\\s*)?(?:maps?\\s*)?:?\\s*" + MAPS_RE.source, "gi"), " ").replace(/[ \t]{2,}/g, " ").replace(/\s+([.,?!])/g, "$1").trim();
export const letakMaps = (t: string) => [t.trim(), "Google Maps: " + MAPS_KEDAI].filter(Boolean).join("\n");
export const TANYA_LOKASI = { type: "boolean", description: "true jika mesej TERBARU orang itu bertanya kedai/showroom Abe Din Auto di mana, atau minta lokasi, alamat, arah, location, map atau waze kedai (termasuk ejaan pendek/loghat: 'kedai mana', 'area mana', 'kat ne', 'kedai mano', 'lokasi?'). false jika dia tanya pemilik/orang berada di mana, lokasi lain, atau dia sendiri memberi lokasinya" };
export const NOTA_LOKASI = "\nLOKASI KEDAI: bila pelanggan tanya lokasi kedai, isi tanya_lokasi=true dan jawab pendek nama tempat (Jalan Tok Kenali, Kubang Kerian). Sistem melampirkan link Google Maps kedai sendiri di bawah mesej; JANGAN tulis link map sendiri.";
// V257: link TikTok penuh dilampirkan oleh kod setiap kali AI mengajak ke TikTok kedai (dahulu AI tulis "TikTok kami" / "@abedin.auto" sahaja, atau link terpotong bila ada tanda soal).
export const TIKTOK_KEDAI = "https://www.tiktok.com/@abedin.auto";
const TT_LINK = /(?:https?:\/\/)?(?:www\.|vt\.|vm\.)?tiktok\.com(?:\/[^\s*)?!,]*)?|(?<![\p{L}\p{N}.\/])@abedin(?:\.?auto)?(?![\p{L}\p{N}])/giu;
/** Buang link/handle TikTok yang AI tulis; tinggalkan perkataan "TikTok" supaya letakTiktok tahu perlu melampirkan link. */
export const buangTiktok = (t: string) => {
  if (!new RegExp(TT_LINK.source, "iu").test(t)) return t;
  const kosong = t.replace(TT_LINK, " "), ada = /tik\s?tok/i.test(kosong);
  return (ada ? t.replace(new RegExp("[ \\t]*(?:👉|:|\\(|(?<!\\p{L})(?:di|kat|dekat|ni|link|pautan)(?!\\p{L}))*[ \\t]*\\*?(?:" + TT_LINK.source + ")\\*?\\)?", "giu"), "") : t.replace(TT_LINK, "TikTok kami"))
    .replace(/[ \t]{2,}/g, " ").replace(/[ \t]+([.,?!])/g, "$1").trim();
};
/** true jika mesej mengajak ke TikTok kedai; "borang/minat di TikTok" (asal lead) tidak dikira. */
export const ajakTiktok = (t: string) => /tik\s?tok/i.test(t.replace(/(borang|minat|hubungi|datang|jumpa kami|nampak)[^.?!\n]{0,30}tik\s?tok/gi, "").replace(/(dari|daripada|melalui)\s+(live\s+)?tik\s?tok/gi, ""));
export const letakTiktok = (t: string) => (ajakTiktok(t) && !t.includes(TIKTOK_KEDAI) ? t.trim() + "\nTikTok: " + TIKTOK_KEDAI : t);
export const NOTA_TIKTOK = "\nTIKTOK KEDAI: bila pelanggan minta link TikTok atau anda ajak dia tengok TikTok/live, sebut \"TikTok kami\" sahaja dalam reply. Sistem melampirkan link penuh di bawah mesej; JANGAN tulis link atau @nama sendiri.";
// V237: mesej keluar yang bukan ditaip staff: AI WhatsApp Business (id "CE" + 18 hex) dan borang TikTok automatik
export const mesejBot = (id: unknown, body: string) => /(^|_)CE[0-9A-F]{18}$/.test(String(id || "")) || /balas STOP\.?\s*$/i.test(body);

// V243: elak tanya soalan yang sudah dijawab
export const INGAT = `
INGAT APA PELANGGAN DAH CAKAP (WAJIB, semak sebelum menulis):
1. Baca SEMUA mesej pelanggan. Isi "sudah_tahu" dengan apa yang dia sudah beritahu, walaupun tersirat atau ejaan pendek. Kosongkan hanya jika betul-betul belum disebut.
2. JANGAN tanya apa-apa yang sudah ada dalam sudah_tahu, walaupun dengan ayat lain. Jangan minta dia sahkan semula. Jika dia dah jawab "dua-dua boleh"/"tak kisah", itu jawapan.
3. Jika dia tak jawab soalan anda, jangan tanya soalan sama terus; jawab dulu perkara yang dia sebut.
4. Bila sudah tahu auto/manual + bajet (atau cash), BERHENTI bertanya: cadangkan kereta sebenar yang paling hampir. Bila dia dah pilih kereta, terus ke langkah seterusnya (dokumen, atau datang tengok).
5. Jika dia tawar atau hantar sesuatu (geran, slip, gambar), terima dan guna. Mesej "(gambar/media)" anda tak nampak isinya: cakap dah terima, staff akan tengok; jangan kata anda dah semak. Jika dia baru TANYA nak hantar ke tidak, jawab "boleh, hantar sini"; jangan kata dah terima.
6. Jika dia nampak keliru atau marah kerana salah faham, minta maaf pendek dan ikut maksud dia. Jangan teka makna perkataan yang anda tak faham dan jangan reka angka daripadanya; tanya pendek apa maksudnya, atau handover.
EJAAN PENDEK/LOGHAT PELANGGAN: ta, x, tkde, tkda, xde, xdok, takdok, dok = tak/tiada ("ta hutang", "ta hutang lg" = TIADA hutang; "ta pyah" = tak payah); hbis byar = habis bayar (loan sudah selesai); krta/kete = kereta; blih/bleh = boleh; gren = geran; thun = tahun; lma = lama; muka/dp/pyah duit muka = bayaran muka/deposit; tolak kereta = trade-in; bulanan byar = bayar bulanan (loan); makey gaji/mkn gji = makan gaji; kijo/keje = kerja; ore = orang; sokmo = selalu; ore rumoh = pasangan; bakpo = kenapa; guano = macam mana; sekke = sakit/tak larat.
SOALAN "TAKDE X BOLEH KE" (cth. "tkde slip gaji boleh ke", "xde lesen boleh?") = dia TIADA X dan tanya boleh atau tidak TANPA X. Jawab tentang keadaan tanpa X itu. JANGAN jawab "boleh" lalu minta X, dan jangan tanya X lagi.
BORANG PERMOHONAN: isi medan dokumen. Bila pelanggan nak hantar atau baru hantar dokumen loan, sistem sendiri melampirkan borang maklumat + pautan permohonan selepas reply anda. Jadi reply cukup pendek (cth. "Boleh, hantar sini je." atau "Dah terima, terima kasih."); JANGAN tulis borang, jangan tanya butiran dalam borang satu-satu. Jika dia hantar balik borang yang diisi: cakap dah terima, staff akan semak, set handover true. Jangan ulang nombor IC, alamat atau maklumat peribadi dia dalam reply.
PANGGILAN (mengatasi panggilan dalam chat lama): perempuan = "kak" (santai) atau "puan" (formal); lelaki = "bos" (santai) atau "tuan" (formal). Jangan sekali-kali "bos" kepada perempuan. Isi medan jantina daripada nama dan perbualan. Jika tidak pasti, JANGAN guna sebarang gelaran dan jangan tanya jantina. "pakcik"/"makcik"/"haji"/"cikgu" ikut jika dia sebut diri begitu.
KETEPATAN: jangan cadang kereta manual (MT/MANUAL) kepada orang yang mahu auto, dan sebaliknya. Jangan tulis id seperti ADA-0001 dalam mesej. Jangan kata gajinya "lepas" atau "cukup untuk lulus"; paling jauh "boleh cuba mohon". Jangan kata bajet RM190-200 ada banyak pilihan jika stok tak tunjuk ansuran serendah itu; beri angka sebenar yang paling hampir.`;
// topik soalan (untuk semakan kod)
export const TOPIK: Record<string, RegExp> = {
  auto_manual: /auto\b.*\bmanual|manual\b.*\bauto/i,
  bajet: /bajet|budget|selesa bayar|sebulan.*berapa.*selesa/i,
  cash_loan: /cash\b.*\b(loan|bulanan|ansuran)|(loan|bulanan|ansuran)\b.*\bcash/i,
  pekerjaan: /makan gaji|berniaga|kerja (apa|sebagai|tetap)|kerja[^?]*(sendiri|majikan)/i,
  gaji: /gaji (kasar|bersih|sebulan|bos|kak)|pendapatan/i,
  kereta_dicari: /(cari|nak|minat)[^?]*(kereta (jenis )?apa|jenis apa|model (apa|mana))/i,
  loan_kereta_lama: /(habis|ada|baki)[^?]*(loan|hutang|bayar)|(loan|hutang)[^?]*(habis|lagi|baki)/i,
  tahun_kereta_lama: /kereta (lama|bos|kak)[^?]*tahun|tahun berapa[^?]*kereta (lama|bos|kak)/i,
  kawasan: /dari mana|kawasan mana|duduk mana|tinggal/i,
};
export const topikSoalan = (t: string) => Object.entries(TOPIK).filter(([, re]) => re.test(t)).map(([k]) => k);
export const ayatSoalan = (t: string) => (String(t || "").match(/[^.?!\n]*\?/g) || []).join(" ");
// V246: "tkde/xde/xdok" -> "takde" sebelum AI membaca, dan kesan pelanggan yang tiada slip gaji
export const jelas = (t: string) => String(t || "").replace(/(?<![\p{L}\p{N}])(tkde|tkda|tkdo|tkdok|tkdop|xde|xda|xdo|xdok|xdop|tade|takda|takdo|takdok|takdop|(?:tak|tk|x) (?:de|da|ade|ada|dok))(?![\p{L}\p{N}])/giu, "takde");
const SLIP = /pay ?slip|slip/i;
const TIADA_SLIP = /(takde|tiada|tanpa|tak dapat|tak pernah dapat|no)\s+((ada|dapat|langsung)\s+)?(pay ?slip|slip)|(pay ?slip|slip( gaji)?)(\s+(pun|pom|pon|memang|mmg|tu|ni|saya|sy|la|je|mmg))*\s+(takde|tiada|tak dapat|tak bagi)/i;
/** masuk: mesej pelanggan, terbaharu dahulu. Mesej terbaharu yang menyebut slip menentukan. */
export const tiadaSlip = (masuk: string[]) => { const m = masuk.map(jelas).find((t) => SLIP.test(t)); return !!m && TIADA_SLIP.test(m); };
/** ayat dalam balasan yang masih meminta/menanya slip */
export const mintaSlip = (t: string) => (String(t || "").match(/[^.?!\n]+[.?!]?/g) || []).filter((a) => SLIP.test(a) && (/\?/.test(a) || /\b(cukup|hantar|bagi|beri|sediakan|share|snap|upload|sertakan)\b/i.test(a)) && !/(tanpa|takde|tak ada|tiada)[^.?!]*slip/i.test(a));
export const NOTA_TIADA_SLIP = `

PERHATIAN: pelanggan ini sudah beritahu dia TIADA slip gaji. Jangan minta slip dan jangan tanya sama ada dia ada slip. Jawab jujur: untuk loan makan gaji, slip memang diperlukan; penyata bank/KWSP tak boleh ganti. Jika kerjanya BELUM diketahui, tanya sekali sama ada makan gaji atau kerja sendiri (kerja sendiri boleh guna SSM + penyata bank). Jika kerjanya sudah disebut (termasuk kerja upah, kontrak, gaji tunai), jangan tanya lagi: beritahu loan susah tanpa slip, tawar beli cash atau staff semak kes dia, dan set handover true. Jangan cadang buat slip sendiri dan jangan janji lulus.`;
// V246: panggilan ikut jantina. Kod hanya pakai bukti jelas; nama lain dinilai AI (medan jantina).
const BUKTI_P = /(?<!\p{L})((saya|sy|aku|kawe) (ni |ini )?(perempuan|pompuan|prempuan|wanita)|bukan (bos|boss|tuan|encik|abang|bang)|akak|(suami|husband|laki) (saya|sy|aku))(?!\p{L})/iu;
const BUKTI_L = /(?<!\p{L})((saya|sy|aku|kawe) (ni |ini )?(lelaki|laki)|bukan (kak|akak|puan)|(isteri|bini|wife|orang rumah) (saya|sy|aku))(?!\p{L})/iu;
/** hist: mesej terbaharu dahulu {direction, body, auto} */
export const jantinaKod = (nama: unknown, hist: any[]): "" | "perempuan" | "lelaki" => {
  for (const m of hist) if (m.direction === "in") {
    const t = String(m.body || ""), l = BUKTI_L.test(t), p = BUKTI_P.test(t) && !/bukan akak/i.test(t);
    if (p !== l) return p ? "perempuan" : "lelaki";
  }
  for (const m of hist) if (m.direction === "out" && !m.auto) { // panggilan yang staff sendiri guna
    const t = String(m.body || "").replace(/tuan\s*\/\s*puan|encik\s*\/\s*(cik|puan)/gi, "");
    const p = /(?<!\p{L})(kak|puan)(?!\p{L})/iu.test(t), l = /(?<!\p{L})(tuan|encik)(?!\p{L})/iu.test(t);
    if (p !== l) return p ? "perempuan" : "lelaki";
  }
  const w = String(nama || "").toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
  if (w.some((x) => /^(binti|bte)$/.test(x))) return "perempuan";
  if (w.slice(1).includes("bin")) return "lelaki";
  if (/^(siti|nurul|puan|kak|akak|makcik|cikpuan)$/.test(w[0] || "")) return "perempuan";
  if (/^(mohd|muhammad|muhamad|mohamad|mohamed|mohammad|muhd|encik|abang|pakcik)$/.test(w[0] || "")) return "lelaki";
  return "";
};
export const notaJantina = (j: string) => j ? `\n\nPANGGILAN PELANGGAN INI: ${j} -> guna ${j === "perempuan" ? '"kak" atau "puan"' : '"bos" atau "tuan"'} (sekali-sekala sahaja).` : "";
/** jaring keselamatan: betulkan gelaran yang tersalah; tidak pasti = buang gelaran */
export const sapa = (t: string, j: unknown) => {
  const w = (re: string) => new RegExp(`(?<![\\p{L}\\p{N}/.@])(${re})(?![\\p{L}\\p{N}/])`, "giu");
  const besar = (a: string, b: string) => (/^\p{Lu}/u.test(a) ? b[0].toUpperCase() + b.slice(1) : b);
  let s = String(t || "").replace(/(?<!\p{L})(bos|kak)\s*\/\s*(bos|kak)(?!\p{L})/giu, "$1");
  if (j === "perempuan") return s.replace(/tuan\s*\/\s*puan/gi, (m) => besar(m, "puan")).replace(w("tuan|encik"), (m) => besar(m, "puan")).replace(w("boss?"), (m) => besar(m, "kak"));
  if (j === "lelaki") return s.replace(/tuan\s*\/\s*puan/gi, (m) => besar(m, "tuan")).replace(w("puan"), (m) => besar(m, "tuan")).replace(w("kak|akak"), (m) => besar(m, "bos"));
  s = s.replace(/(^|[.?!\n]\s*)(boss?|kak|akak|encik|tuan|puan)(?![\p{L}\p{N}/])[ \t]*,?[ \t]*(\p{L}?)/giu, (_m, a, _g, c) => a + c.toUpperCase());
  return s.replace(/[ \t]+(boss?|kak|akak|encik|tuan|puan)(?![\p{L}\p{N}/])/giu, "").trim();
};
// V247: borang permohonan (teks owner) dilampirkan oleh kod bila pelanggan nak/baru hantar dokumen loan
export const BORANG = `Sila lengkapkan maklumat di bawah:

*MAKLUMAT PEMOHON*
1. Nama Penuh :
2. No I/C :
3. Alamat Tetap :
4. Alamat Sekarang :
5. Tempoh Menetap :
6. No Tel Bimbit :
7. Bilangan Tanggungan :
8. Taraf Perkahwinan :
9. Bangsa :
10. Agama :
11. Taraf Pemilikan Rumah :
12. Pendidikan Tertinggi :
13. Alamat Email :

*MAKLUMAT PEKERJAAN PEMOHON*
1. Nama Majikan :
2. Alamat Majikan :
3. Jawatan :
4. Tarikh Mula Berkhidmat :
5. Gred / Pangkat :
6. No. Tel. Pejabat/Majikan/HR :

*MAKLUMAT PERUJUK/WARIS*
1. Nama :
2. No. Tel Bimbit :
3. Alamat :
4. Hubungan :

*NAK JENIS KERETA APA?*
-

Atau isi terus di link ni:
https://abedinauto.my/permohonan.html`;
export const perluBorang = (dokumen: unknown, sudahDiberi: boolean) => !sudahDiberi && /^(nak_hantar|baru_hantar)$/.test(String(dokumen || ""));
// V248: AKPK / CCRIS / CTOS / SAA / blacklist = tak layak loan (peraturan owner)
const KREDIT = /(?<!\p{L})(akpk|ccris|cris|ctos|c tos|saa|black ?list(ed)?|senarai hitam)(?!\p{L})/iu;
const KREDIT_BANK = /(?<!\p{L})(akpk|ccris|cris|ctos|c tos|saa)(?!\p{L})/iu;
// V261: blacklist sebab saman polis/JPJ bukan rekod kredit (peraturan owner): masih boleh mohon loan
const SAMAN = /(?<!\p{L})(saman|summons?|jpj|pdrm|polis|trafik|traffic)(?!\p{L})/iu;
export const sebutSaman = (masuk: string[]) => masuk.some((t) => SAMAN.test(String(t || "")));
export const sebutKredit = (masuk: string[]) => masuk.some((t) => (sebutSaman(masuk) ? KREDIT_BANK : KREDIT).test(String(t || "")));
export const NOTA_SAMAN = `

SAMAN POLIS/JPJ (peraturan owner, mengatasi panduan, ilmu dan mesej lama): saman yang belum bayar, atau blacklist SEBAB SAMAN, BUKAN rekod kredit. Dia MASIH BOLEH mohon loan atas nama sendiri ikut syarat biasa. JANGAN kata tak layak dan jangan suruh beli cash sebab saman. Isi kredit="tiada" melainkan dia juga sebut AKPK, CCRIS, CTOS atau SAA. Jika mesej Kedai sebelum ini tersilap kata tak layak sebab saman, minta maaf pendek dan betulkan. Jangan janji pasti lulus.`;
export const NOTA_KREDIT = `

PERATURAN OWNER (mengatasi semua panduan lain): pemohon yang ada AKPK, CCRIS, CTOS, SAA atau blacklist TIDAK LAYAK loan, bank atau AEON. Isi medan kredit.
- pemohon_ada (termasuk "ada akpk boleh ke", "kalau ctos lepas tak"): cakap jelas "tak layak loan" (BUKAN "susah/sukar lulus"), dengan nada baik. Tawar beli cash, atau guna nama pemohon lain yang rekodnya bersih. JANGAN suruh cuba mohon, JANGAN minta slip/dokumen, JANGAN kata staff akan semak kelayakan atau bank yang tentukan. Jika sudah diterangkan dalam chat ini, jangan ulang; jawab soalan terakhir dia sahaja.
- orang_lain_ada: yang ada rekod BUKAN orang yang akan memohon (cth. suami ada SAA, dia mohon nama sendiri). Pemohon yang bersih masih boleh mohon ikut syarat biasa; nama orang yang ada rekod itu tak boleh.
- tanya_sahaja: dia hanya tanya apa itu CCRIS/CTOS; terangkan pendek.
- bersih: dia kata TIADA rekod; teruskan macam biasa, jangan kata tak layak.`;
export const TAK_LAYAK = "Maaf, kalau ada AKPK, CCRIS, CTOS atau SAA memang tak layak loan. Boleh beli cash, atau guna nama lain yang rekod bersih.";
/** balasan yang masih mengajak mohon/hantar dokumen atas nama pemohon yang tak layak */
export const ajakLoan = (t: string) => (String(t || "").match(/[^.?!\n]+[.?!]?/g) || []).some((a) => /(boleh (cuba|try|je|lagi)? ?(mohon|apply|semak|hantar)|cuba (mohon|apply|dulu)|semak(kan)? (dulu )?(kelayakan|kes)|(hantar|bagi|share|snap|sediakan)[^.?!]*(slip|dokumen|penyata|\bic\b)|bergantung|masih (boleh|layak)|gaji (kasar|bersih|sebulan))/i.test(a) && !/(tak|tidak) (boleh|layak|lepas|lulus)|nama (lain|orang lain|pasangan|isteri|suami|anak|menantu|mak|ayah|adik|abang|kakak|ahli keluarga)|\b(menantu|anak|isteri|suami|pasangan)\b|pemohon lain|penjamin/i.test(a));
/** "susah nak lulus loan" -> "tak layak loan" (hanya ayat pasal loan) */
export const tegasTakLayak = (t: string) => String(t || "").split(/(?<=[.?!\n])/).map((a) => /loan|lulus|lepas/i.test(a)
  ? a.replace(/(?<!(?:tak|tidak) )(?<!\p{L})(?:susah|sukar|payah)(?: sikit)?((?: (?:nak|untuk|dapat|lulus|lepas))+)(?: (loan))?(?!\p{L})/giu, "tak layak loan").replace(/(?<!(?:tak|tidak) )(?<!\p{L})(?:susah|sukar|payah)(?: sikit)?(?!\p{L})/giu, "tak layak") : a).join("").replace(/umur 65( tahun)? ke atas/gi, "umur lebih 65");

// V256: AI tak boleh berjanji "nak semak stok" kemudian diam. Stok sudah ada dalam arahan, jadi terus beri kereta + pautan.
export const janjiStok = (t: string) => /\b(jap|kejap|sekejap|nanti|saya|staff|kami)\b[^.?!\n]{0,20}\b(semak|check|cek)(kan)?\b[^.?!\n]{0,25}\b(stok|stock|unit|kereta)\b/i.test(t);
export const TERUS_BAGI = `
JANGAN JANJI SEMAK STOK: STOK SEMASA sudah lengkap di depan anda. JANGAN tulis "jap saya semak stok", "saya check dulu kereta yang ada" atau "staff akan semak stok". Terus beri 1-2 kereta yang paling hampir dengan permintaan dia (id dalam medan kereta, pautan dilampirkan sendiri). Jika tiada yang tepat, cakap jujur dan beri yang paling hampir.
Jika mesej Kedai sebelum ini berjanji nak semak stok dan belum beri kereta, beri kereta itu SEKARANG walaupun dia hanya jawab "ok".
HARGA LOAN: jumlah loan penuh ialah angka selepas "LOAN" dalam baris stok, bukan angka CASH. Jika dia tanya "full loan berapa", beri angka LOAN itu.
WARNA: stok tiada maklumat warna. Jangan reka warna dan jangan berhenti sebab warna; beri kereta yang sesuai dan cakap warna boleh tengok pada gambar dalam link.
Jika mesej terakhir bukan pasal kereta tertentu (cth. dokumen, lokasi, jenis loan), jawab soalan itu sahaja: kereta kosong, cadang_stok=false.`;
export const NOTA_TULIS_STOK = (draf: string) => `\n\nPERHATIAN: draf anda tadi ("${draf.slice(0, 300)}") ditolak kerana kereta, tahun, gear atau harga di dalamnya tidak sepadan dengan id dalam STOK SEMASA, atau kerana ia hanya berjanji nak semak stok. Tulis semula: jawab mesej terakhir pelanggan. Jika menyebut kereta, salin model, tahun dan harga TEPAT daripada satu baris STOK SEMASA dan isi id baris itu. Jika mesej terakhir bukan pasal kereta tertentu, jawab tanpa menyebut unit, kereta kosong, cadang_stok=false. JANGAN kata nak semak atau check stok.`;
const gearStok = (m: string) => (/\b(MT|MANUAL)\b/i.test(m) ? "MANUAL" : /\b(AT|AUTO|AUTOMATIK|CVT)\b/i.test(m) ? "AUTO" : "");
const namaModel = (m: string) => (String(m).match(/[a-z]+/i)?.[0] || "").toLowerCase();
const adaPerkataan = (t: string, w: string) => !!w && new RegExp(`(^|[^a-z])${w}([^a-z]|$)`, "i").test(t);
/** Sandaran tanpa AI: pilih 1-2 kereta available paling hampir dengan permintaan. masuk: mesej pelanggan, terbaharu dahulu. "" jika tiada apa yang sesuai. */
export function cadangKereta(stok: any[], tahu: any, masuk: string[], sudah: string, cashSahaja = false): string {
  const g = String(tahu?.auto_manual || ""), mahu = /auto/i.test(g) === /manual/i.test(g) ? "" : /auto/i.test(g) ? "AUTO" : "MANUAL";
  const b = String(tahu?.bajet || "").replace(/(\d)[, ](?=\d{3}\b)/g, "$1").match(/(\d+(?:\.\d+)?)\s*(?:(k|ribu|ratus)\b)?/i);
  const bajet = b ? Number(b[1]) * (/^(k|ribu)$/i.test(b[2] || "") ? 1000 : /ratus/i.test(b[2] || "") ? 100 : 1) : 0;
  const cl = String(tahu?.cash_loan || "");
  const cash = cashSahaja || bajet >= 2000 || (/cash|tunai/i.test(cl) && !/loan|bulan|ansur/i.test(cl));
  const had = bajet >= 100 && (cash ? bajet >= 2000 : true) ? bajet : 0;
  const nama = [...new Set(stok.map((c) => namaModel(c.model)).filter((w) => w.length > 2))];
  const teks = [String(tahu?.kereta_dicari || ""), ...masuk].find((t) => nama.some((w) => adaPerkataan(t, w))) || "";
  const model = nama.filter((w) => adaPerkataan(teks, w));
  if (!mahu && !had && !model.length) return ""; // tiada petunjuk langsung: jangan teka
  const rm = (v: number) => "RM" + Math.round(v).toLocaleString("en-MY");
  const harga = (c: any) => { if (!cash) return Number(c.monthly_installment || 0); const a = Number(c.asking_price || 0), p = Number(c.promo_price || 0); return p > 0 && p < a ? p : a; };
  const semua = stok.filter((c) => harga(c) > 0 && (!mahu || gearStok(c.model) === mahu) && !sudah.toLowerCase().includes("/k/" + String(c.vehicle_id).toLowerCase()));
  const ikutModel = semua.filter((c) => !model.length || model.includes(namaModel(c.model)));
  const cukup = (xs: any[]) => xs.filter((c) => !had || harga(c) <= had);
  const susun = (xs: any[]) => xs.slice().sort((x, y) => (had ? Number(y.model_year) - Number(x.model_year) : 0) || harga(x) - harga(y));
  let pilih = susun(cukup(ikutModel)), tepat = true;
  if (!pilih.length) { tepat = false; pilih = ikutModel.slice().sort((x, y) => harga(x) - harga(y)).slice(0, 1); }
  if (!pilih.length) pilih = susun(cukup(semua));
  const guna: any[] = [];
  for (const c of pilih) if (guna.length < 2 && !guna.some((x) => namaModel(x.model) === namaModel(c.model) && x.model_year === c.model_year)) guna.push(c);
  if (!guna.length) return "";
  const warna = masuk.slice(0, 4).some((t) => /warna|colou?r|\b(merah|putih|hitam|biru|kelabu|silver|grey|gray|kuning|hijau)\b/i.test(t));
  return `${tepat ? "Ni yang sesuai:" : "Yang paling hampir ada ni:"}\n` + guna.map((c) => `${String(c.model).replace(/\s+/g, " ").trim()} ${c.model_year || ""}, ${cash ? "cash " + rm(harga(c)) : "lebih kurang " + rm(harga(c)) + " sebulan"}: https://abedinauto.my/k/${encodeURIComponent(c.vehicle_id)}/`).join("\n") + (warna ? "\nWarna boleh tengok pada gambar dalam link." : "");
}

// V258: bankrap, pendapatan kasar bawah RM1,500 atau umur lebih 65 = tak layak loan atas nama sendiri (peraturan owner)
export const NOTA_HALANGAN = `

SYARAT LOAN PEMOHON (peraturan owner, mengatasi panduan, ilmu dan mesej lama): orang yang bankrap/muflis, ATAU pendapatan/pencen KASAR bawah RM1,500 sebulan, ATAU umur LEBIH 65 tahun (66 ke atas) TIDAK LAYAK loan atas nama sendiri. Isi medan halangan untuk orang yang akan memohon.
- Jika ada halangan dan dia nak beli/tanya loan/ansuran: cakap jelas "tak layak loan atas nama sendiri" (BUKAN "susah", "rendah sikit" atau "agak ketat"), sebut sebabnya pendek, dengan nada baik. Terus tawar beli cash, atau guna nama lain yang layak (cth. pasangan atau anak). Jangan tawar ansuran atas nama dia. JANGAN suruh cuba mohon, JANGAN minta dokumen dia, JANGAN kata bergantung pada bank atau staff akan semak kelayakan. Jika sudah diterangkan dalam chat ini, jangan ulang; jawab soalan terakhir dia sahaja.
- Umur 65 dan ke bawah atau pendapatan tepat RM1,500 ke atas = tiada halangan. RM1,500 dikira KASAR: jika dia sebut gaji BERSIH bawah RM1,500 dan kasar belum diketahui, halangan=tiada dan tanya gaji kasar. Jangan anggap bajet, ansuran atau separuh gaji sebagai pendapatan.
- Jika yang bankrap/tua/bergaji rendah itu BUKAN pemohon, atau dia sudah kata akan guna nama lain yang layak: halangan=tiada, teruskan ikut syarat biasa untuk pemohon itu.`;
export const HALANGAN = { type: "string", enum: ["tiada", "bankrap", "pendapatan_rendah", "umur_lebih_65"], description: "Sebab orang yang akan memohon loan tak layak, HANYA jika pelanggan sendiri menyebutnya: bankrap/muflis; pendapatan kasar bawah RM1,500; umur 66 ke atas. Jika tidak disebut, tidak pasti, atau guna nama orang lain yang layak = tiada" };
/** kod sahkan: halangan yang AI isi mesti ada buktinya dalam mesej pelanggan. */
export const adaHalangan = (h: unknown, masuk: string[]): boolean => {
  const t = masuk.map((x) => String(x || "").replace(/(\d)[., ](?=\d{3}(?!\d))/g, "$1")).join("\n");
  const no = [...t.matchAll(/(?<![\d.])(\d{1,5})(?:\.\d{1,2})?(?!\d)/g)].map((m) => Number(m[1]));
  if (h === "bankrap") return /bankrap|bankrup|bankcrup|muflis|insolven/i.test(t);
  if (h === "umur_lebih_65") { // umur yang disebut terus ("umur dah 63") mengatasi nombor lain dalam chat
    const u = [...t.matchAll(/umur[^\d\n]{0,20}(\d{2})(?!\d)|(?<!\d)(\d{2})\s*(?:tahun|thn)\b/gi)].map((m) => Number(m[1] || m[2])).filter((n) => n >= 18);
    if (u.length) return u.some((n) => n > 65);
  }
  if (h === "umur_lebih_65") return no.some((n) => n >= 66 && n <= 99) || /\b(19[2-5]\d)\b/.test(t);
  if (h === "pendapatan_rendah") return no.some((n) => n >= 100 && n < 1500) || /seribu|ratus|\b1\s?(k|ribu)\b|(takde|tiada|xde|x de) (gaji|pendapatan)/i.test(t);
  return false;
};
export const ayatHalangan = (h: unknown) => h === "bankrap" ? "Maaf, kalau bankrap memang tak layak loan atas nama sendiri. Boleh beli cash, atau guna nama lain yang layak."
  : h === "umur_lebih_65" ? "Maaf, umur lebih 65 memang tak layak loan atas nama sendiri. Boleh beli cash, atau guna nama lain macam anak atau pasangan."
  : h === "pendapatan_rendah" ? "Maaf, pendapatan bawah RM1,500 memang tak layak loan atas nama sendiri. Boleh beli cash, atau guna nama lain yang layak." : TAK_LAYAK;
/** jawapan lembik ("rendah sikit", "agak ketat") yang mesti ditegaskan */
export const lembikLoan = (t: string) => /rendah sikit|kurang sikit|agak (ketat|susah|sukar)|belum tentu|mungkin (tak|susah|belum)/i.test(t) && !/tak layak/i.test(t);
/** pasal loan tetapi belum pernah cakap terus terang "tak layak/tak boleh" dalam chat ini */
export const kaburLoan = (t: string, sudah: string) => /loan|mohon|had umur/i.test(t) && !/(tak|tidak|belum) (layak|boleh|lepas)/i.test(t) && !/(tak|tidak) layak/i.test(sudah);
export const buangBiasanya = (t: string) => String(t || "").replace(/\s*\b(biasanya|mungkin|agak|rasanya)\b(?=[^.?!\n]{0,25}\b(tak|tidak) layak)/gi, " memang").replace(/memang memang/gi, "memang").trim();

// V259: kereta rekaan – model + tahun yang disebut AI mesti wujud dalam stok available (kecuali pelanggan sendiri yang sebut tahun itu, atau ayat "tak ada/dah jual")
const MODEL_RE = "axia|myvi|bezza|alza|saga|viva|kelisa|kancil|exora|persona|iriz|almera|city|vios|ativa|aruz|x50|x70|waja|wira|civic|jazz|hilux|vellfire|alphard";
export function keretaReka(t: string, stok: any[], disebut: string): string[] {
  const out: string[] = [];
  for (const a of String(t || "").replace(/https?:\/\/\S+/g, " ").split(/(?:[?!\n]|\.(?!\d))+/)) {
    if (/\b(tak ada|takde|tiada|dah (jual|habis|terjual)|sudah (dijual|habis)|tak available)\b/i.test(a)) continue;
    const model = [...a.matchAll(new RegExp(`(?<![\\p{L}\\d])(${MODEL_RE})(?![\\p{L}\\d])`, "giu"))];
    if (!model.length) continue;
    for (const y of a.matchAll(/(?<!\d)(?:19|20)\d{2}(?!\d)/g)) {
      if (/RM\s?$/i.test(a.slice(0, y.index)) || Number(y[0]) < 1995 || Number(y[0]) > 2035 || new RegExp("(^|\\D)" + y[0] + "(\\D|$)").test(disebut)) continue;
      const m = (model.filter((x) => x.index! < y.index!).pop() || model[0])[1].toLowerCase();
      if (!stok.some((c) => String(c.model_year) === y[0] && new RegExp(`(^|[^a-z0-9])${m}([^a-z0-9]|$)`, "i").test(String(c.model)))) out.push(`${m} ${y[0]}`);
    }
  }
  return out;
}

// V260: jangan sebut harga cash sebagai harga loan
export const loanSalah = (t: string, cars: any[]): boolean => [...String(t || "").matchAll(/\bloan\b((?:(?!cash|tunai)[^.?!\n]){0,60}?)RM\s?(\d{1,3}(?:,\d{3})+|\d{4,6})/gi)].some((m) => {
  const x = Number(m[2].replace(/,/g, ""));
// V261: jumlah loan mesti sama dengan harga loan kereta itu (harga cash jika tiada harga loan khas)
  return cars.length > 0 && x >= 5000 && !/deposit|gaji|pencen|muka/i.test(m[1]) && !cars.some((c) => { const a = Number(c.asking_price || 0), p = Number(c.promo_price || 0); return Math.round(Number(c.loan_price || 0) || (p > 0 && p < a ? p : a)) === x; });
});
export const adaModel = (t: string) => new RegExp(`(?<![\\p{L}\\d])(${MODEL_RE})(?![\\p{L}\\d])`, "iu").test(t);

// V266: "tak layak" diterangkan SEKALI sahaja. Selepas itu jawab soalan dia; bila dia nak guna nama orang lain, teruskan dengan pemohon itu.
const SAUDARA = "menantu|anak|bini|isteri|wife|suami|husband|laki|pasangan|mak|ibu|ayah|abah|adik|abang|kakak|akak|saudara|kawan|orang lain|org lain|lain";
const NAMA_LAIN = new RegExp(`(?<!\\p{L})nama\\s+(?:dia\\s+)?(?:${SAUDARA})(?!\\p{L})|(?<!\\p{L})(?:${SAUDARA.replace("|lain", "")})(?:\\s+(?:saya|sy|aku|kawe|ambo))?\\s+(?:(?:yang|yg|nak|boleh|akan|je|la)\\s+)*(?:mohon|apply|buat loan|loan)(?!\\p{L})`, "iu");
const TAK_NAK = /(?<!\p{L})(tak ?nak|tak ?mahu|tak ?mau|x ?nak|xmau|jangan|tak boleh|tak dapat|xleh)(?!\p{L})[^.?!\n]{0,20}nama/iu;
/** masuk: mesej pelanggan terbaharu dahulu. Kedudukan mesej (paling lama) dia mula sebut pemohon lain; -1 jika tiada atau dia menolak. */
export const mulaNamaLain = (masuk: string[]): number => {
  const ada = masuk.map((t) => NAMA_LAIN.test(String(t || "")) ? (TAK_NAK.test(String(t || "")) ? -1 : 1) : 0);
  if ((ada.find((x) => x !== 0) || 0) < 0) return -1;
  return ada.lastIndexOf(1);
};
const AYAT_TOLAK = /(tak|tidak|x) (layak|boleh|lepas|lulus)/i, SEBAB_TOLAK = /loan|umur|nama (bos|kak|akak|puan|tuan|sendiri|pakcik|makcik)|akpk|ccris|ctos|\bsaa\b|blacklist|bankrap|muflis|pendapatan|gaji|pencen/i;
const pecahAyat = (t: string) => String(t || "").match(/[^.?!\n]+(?:[.?!]+|\n|$)|\n/g) || [];
export const ayatTolak = (t: string) => pecahAyat(t).filter((a) => AYAT_TOLAK.test(a) && SEBAB_TOLAK.test(a));
export const sudahTerang = (keluar: string[]) => keluar.some((t) => ayatTolak(t).some((a) => /layak|loan/i.test(a)));
export const buangTolak = (t: string) => pecahAyat(t).filter((a) => !(AYAT_TOLAK.test(a) && SEBAB_TOLAK.test(a))).join("").replace(/[ \t]{2,}/g, " ").trim();
/** dia sendiri tanya semula kelayakan dirinya: boleh dijawab "tak layak" sekali lagi */
export const tanyaLayak = (t: string) => !NAMA_LAIN.test(String(t || "")) && /(?<!\p{L})(layak|lulus|lepas|boleh (loan|mohon|apply|buat loan)|kenapa|bakpo|sebab apa)(?!\p{L})/iu.test(String(t || ""));
export const NOTA_SUDAH_TERANG = (namaLain: boolean) => `

SUDAH DITERANGKAN (WAJIB, mengatasi SYARAT LOAN dan PERATURAN OWNER di atas): Kedai sudah beritahu dia tak layak loan atas nama sendiri. Dia dah faham. JANGAN sebut lagi dia tak layak/tak boleh, umur, rekod atau sebabnya, dan jangan mula dengan "Maaf". Jawab TERUS mesej terakhir dia.
${namaLain ? `- Dia sudah pilih guna nama orang lain (cth. menantu/anak). Pemohon sekarang ialah ORANG ITU: halangan="tiada", kredit="tiada" melainkan orang itu sendiri ada masalah. Sambut baik ("Boleh, guna nama menantu boleh mohon"), kemudian SATU langkah seterusnya: tanya kerja/gaji kasar pemohon itu, atau beri kereta yang dia cari. Syarat pemohon itu: gaji kasar RM1,500 ke atas dan rekod bersih. Jangan tawar cash lagi melainkan dia tanya. Jangan janji pasti lulus.
- Jika dia kata nak bincang dulu dengan orang itu: jawab pendek dan mesra (cth. "Ok bos, bincang dulu. Dah setuju nanti roger je sini."), tiada soalan.` : `- Jika dia tanya deposit, bulanan, ansuran atau harga: BERI jawapannya. Pilih 1-2 kereta dari STOK SEMASA ikut kehendak dia (auto/manual, model, bajet), sebut angka ansuran yang tepat, dan cakap pendek itu untuk pemohon nama lain macam anak atau pasangan. Jangan tanya "nak cash ke loan?"; tanya nak guna nama siapa. Jika dia nak cash, beri harga cash.
- Paling banyak satu soalan, cth. nak guna nama siapa, atau nak cash.`}`;
export const ayatTerus = (namaLain: boolean) => namaLain ? "Boleh, guna nama dia boleh cuba mohon. Dia kerja makan gaji ke kerja sendiri?" : "Kereta dan ansuran semua boleh tengok kat www.abedinauto.my. Nak beli cash ke guna nama lain?";
/** "nak cash ke loan?" kepada orang yang tak layak -> tanya nama pemohon */
export const soalanNama = (t: string) => String(t || "").replace(/[^.?!\n]*(?:cash|tunai)[^.?!\n]*(?:loan|ansuran|bulanan)[^.?!\n]*\?|[^.?!\n]*(?:loan|ansuran|bulanan)[^.?!\n]*(?:cash|tunai)[^.?!\n]*\?/gi, (a) => /nama/i.test(a) ? a : (/^\s/.test(a) ? " " : "") + "Kalau nak loan, nak guna nama anak ke pasangan?");
