export const TZ = 'Asia/Kuala_Lumpur';
export const SITE = 'https://abedinauto.my';
export const DRIVE_FOLDER = 'https://drive.google.com/drive/folders/1nU_cVH2sVdNYA7vKNvr_4vhxF87EshWO';
const FB_HOSTS = new Set(['facebook.com','www.facebook.com','m.facebook.com']);
const RESERVED = new Set(['feed','discover','search','joins','create','your_groups','manage','notifications','category','categories','suggestions','invites','you','admin','groups','join','pending','recommendations']);
export const REGIONS = ['Kelantan','Terengganu','Pahang','Lembah Klang','Malaysia','Lain-lain'];
// Search suggestions, never assertions that groups exist.
export const DISCOVERY = [
 ['Kelantan', ['Jual beli kereta Kelantan','Kereta terpakai Kota Bharu','Kereta murah Kelantan','Jual beli kereta Kubang Kerian','Kereta second hand Pasir Mas','Jual beli kereta Tanah Merah','Kereta terpakai Machang','Jual beli kereta Bachok','Kereta terpakai Pasir Puteh','Jual beli kereta Tumpat']],
 ['Terengganu',['Jual beli kereta Terengganu','Kereta terpakai Kuala Terengganu','Kereta murah Besut','Jual beli kereta Dungun','Kereta terpakai Kemaman']],
 ['Pahang',['Jual beli kereta Pahang','Kereta terpakai Kuantan','Kereta second hand Temerloh','Jual beli kereta Kuala Lipis','Kereta murah Bentong']],
 ['Lembah Klang',['Jual beli kereta Selangor','Kereta terpakai Kuala Lumpur','Kereta second hand Shah Alam','Kereta murah Gombak','Jual beli kereta Kajang']],
 ['Malaysia',['Jual beli kereta terpakai Malaysia','Jual beli Perodua Axia Malaysia','Jual beli Perodua Myvi Malaysia','Jual beli Perodua Alza Malaysia','Kereta bajet Malaysia']]
];
export const searchUrl = query => 'https://www.facebook.com/search/groups/?q='+encodeURIComponent(query);
export function normalizeGroupUrl(input) {
 let u; try{u=new URL(String(input).trim())}catch{throw new Error('Masukkan pautan Facebook Group yang lengkap.')}
 if(u.protocol!=='https:'||!FB_HOSTS.has(u.hostname)||u.username||u.password||u.port)throw new Error('Gunakan pautan HTTPS daripada Facebook.');
 const m=u.pathname.match(/^\/groups\/([A-Za-z0-9._-]{1,100})\/?$/);
 if(!m||RESERVED.has(m[1].toLowerCase()))throw new Error('Gunakan pautan halaman group, bukan carian atau pautan posting.');
 return 'https://www.facebook.com/groups/'+m[1].toLowerCase()+'/';
}
export function normalizeDriveUrl(input){
 if(!String(input||'').trim())return null;
 let u; try{u=new URL(String(input).trim())}catch{throw new Error('Pautan bahan Drive tidak sah.')}
 const match=u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,150})\/(?:view|edit|preview)\/?$/);
 if(u.protocol!=='https:'||u.hostname!=='drive.google.com'||u.username||u.password||u.port||!match)throw new Error('Pilih pautan fail khusus daripada folder Auto Post.');
 return 'https://drive.google.com/file/d/'+match[1]+'/view';
}
export function normalizePostUrl(input,groupUrl){
 let u;try{u=new URL(String(input).trim())}catch{throw new Error('Masukkan pautan posting Facebook Group sebenar.')}
 const g=normalizeGroupUrl(groupUrl);
 const group=new URL(g).pathname.split('/')[2];
 const match=u.pathname.match(/^\/groups\/([A-Za-z0-9._-]{1,100})\/(posts|permalink)\/([A-Za-z0-9._-]{1,150})\/?$/);
 if(u.protocol!=='https:'||!FB_HOSTS.has(u.hostname)||u.username||u.password||u.port||!match||match[1].toLowerCase()!==group)throw new Error('Pautan mesti daripada group yang sama. Gunakan pautan penuh posting.');
 return 'https://www.facebook.com/groups/'+group+'/'+match[2]+'/'+match[3]+'/';
}
export function malaysiaDay(date=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date))}
export function malaysiaInput(date=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(date)).map(x=>[x.type,x.value]));
 return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute;
}
export function parseMalaysiaInput(str,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str))throw new Error('Pilih tarikh dan waktu Malaysia.');
 const d=new Date(str+':00+08:00');
 if(!Number.isFinite(+d)||malaysiaInput(d)!==str)throw new Error('Tarikh atau waktu tidak sah.');
 if(+d<=now)throw new Error('Pilih waktu selepas sekarang.');
 return d.toISOString();
}
export const TOPICS = {
 checklist:{label:'Checklist sebelum membeli',texts:[
 'Nak beli kereta terpakai? Jangan terburu-buru. Semak keadaan kereta, rekod servis dan dokumen sebelum membuat keputusan.',
 'Sebelum pilih kereta, tengok keadaannya dengan teliti. Tanya sejarah servis dan buat pandu uji jika dibenarkan.',
 'Kereta yang sesuai bermula dengan semakan yang baik. Bandingkan keadaan, rekod penyelenggaraan dan keperluan harian.']},
 bajet:{label:'Kereta ikut bajet',texts:[
 'Cari kereta ikut bajet dan rutin harian? Pertimbangkan kos pemilikan keseluruhan, bukan harga sahaja.',
 'Kereta untuk ulang-alik kerja atau keluarga? Tetapkan bajet, ambil kira kos servis dan pilih model yang praktikal.',
 'Pilihan kereta tidak sama untuk semua orang. Fikirkan ruang, penggunaan harian dan kos penjagaan sebelum memilih.']},
 katalog:{label:'Promosi katalog',texts:[
 'Sedang mencari kereta terpakai? Terokai katalog AbeDin Auto dan semak pilihan serta ketersediaan semasa.',
 'Belum pasti model yang sesuai? Lihat katalog AbeDin Auto dan pilih berdasarkan keperluan anda.',
 'Jom buat carian kereta dengan lebih teratur. Semak maklumat model dalam katalog dan daftar minat jika ada pilihan berkenan.']},
 panduuji:{label:'Tip pandu uji',texts:[
 'Bila pandu uji kereta terpakai, perhatikan bunyi luar biasa, keselesaan pemanduan dan keadaan sistem brek.',
 'Sebelum membuat keputusan, minta pemeriksaan keadaan kereta dan perhatikan sebarang isu ketika pandu uji.',
 'Jangan menilai kereta daripada rupa sahaja. Pandu uji dengan selamat dan dapatkan pemeriksaan jika ada perkara yang meragukan.']}
};
export function generateCaption(topic,variant=0){
 const t=TOPICS[topic];if(!t)throw new Error('Pilih topik kandungan.');
 const idx=((Number(variant)||0)%t.texts.length+t.texts.length)%t.texts.length;
 return t.texts[idx]+'\n\nLayari '+SITE+' untuk maklumat lanjut.\n#AbeDinAuto #KeretaTerpakai';
}
export function validateCaption(input){
 const text=String(input||'').trim();
 if(text.length<10||text.length>2500)throw new Error('Caption mestilah antara 10 hingga 2,500 aksara.');
 if(!/(?:^|\s)https:\/\/(?:www\.)?abedinauto\.my(?:[/?#][^\s]*)?(?=\s|$)/i.test(text))throw new Error('Sertakan pautan https://abedinauto.my.');
 return text;
}
export const STATUS = {scheduled:'Dijadualkan',submitted:'Menunggu kelulusan admin',published:'Disahkan terbit',rejected:'Ditolak admin',cancelled:'Dibatalkan'};
export const allowedGroup = g=>g?.active===true&&g?.allows_promotional_posts===true&&!!g.rules_verified_at;
export const displayStatus = (p,now=Date.now()) => p.status==='scheduled'&&+new Date(p.scheduled_at)<=now?'Sedia untuk post':STATUS[p.status]||p.status;
export function duplicateReason(posts,groupId,iso,caption){
 const active=posts.filter(p=>p.group_id===groupId&&!['cancelled','rejected'].includes(p.status));
 if(active.some(p=>malaysiaDay(p.scheduled_at)===malaysiaDay(iso)))return 'Group ini sudah ada jadual pada tarikh tersebut.';
 if(active.some(p=>p.caption.trim().toLowerCase().replace(/\s+/g,' ')===caption.trim().toLowerCase().replace(/\s+/g,' ')))return 'Caption sama pernah digunakan untuk group ini. Pilih variasi lain.';
 return null;
}
