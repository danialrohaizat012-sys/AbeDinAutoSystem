const test=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../supabase/functions/tiktok-wa/message-rules.mjs');
test('valid first and follow-up drafts identify business and include consistent opt-out',async()=>{
 const {cleanTemplate,OPT_OUT}=await load();
 const a=cleanTemplate('Salam {nama}, saya dari AbeDin Auto. Terima kasih isi borang minat di TikTok. Ada model kereta yang dicari?','first');
 const b=cleanTemplate('Hai {nama}, saya dari AbeDin Auto. Jika masih perlukan bantuan mencari kereta, saya sedia membantu.','followup');
 assert.ok(a.endsWith(OPT_OUT));assert.ok(b.endsWith(OPT_OUT));
});
test('reject missing identity, missing context, pressure, sensitive requests, URLs and extra questions',async()=>{
 const {cleanTemplate}=await load();
 const prefix='Hai {nama}, saya dari AbeDin Auto berkenaan TikTok. ';
 for(const s of ['Hai {nama}, nak kereta?', 'Hai {nama}, dari AbeDin Auto.',prefix+'Confirm lulus!',prefix+'Hantar IC sekarang.',prefix+'www.abedinauto.my',prefix+'Ada bajet? Kereta apa?',prefix+'Balas STOP',prefix+'Hubungi 0123456789',prefix+'{nama}'])assert.equal(cleanTemplate(s,'first'),null,s);
});
test('prompt discourages evasion and requires consent',async()=>{
 const {rulesFor}=await load();assert.match(rulesFor('first'),/bersetuju dihubungi/);assert.match(rulesFor('followup'),/Jangan menggunakan variasi bahasa untuk memintas/);
});
