// Resize in the browser before uploading; no original photo is sent to Storage.
const MAX_IMAGES=10, MAX_INPUT=30*1024*1024, TARGET=500*1024;
function validateRentalImage(file){
 if(!file||!file.size)throw Error('Fail gambar kosong.');
 if(file.size>MAX_INPUT)throw Error((file.name||'Gambar')+' melebihi 30 MB.');
 // Some iPhone Photos selections report an empty or generic MIME; decode instead of rejecting.
 if(file.type&&!file.type.startsWith('image/')&&file.type!=='application/octet-stream'&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name||''))throw Error((file.name||'Fail')+' bukan gambar.');
}
async function compressRentalImage(file){
 validateRentalImage(file);
 const url=URL.createObjectURL(file);
 let bitmap;
 try{
  const img=new Image();
  let source;
  try{
   await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url});
   source=img;
  }catch{
   if(typeof createImageBitmap==='function')try{bitmap=await createImageBitmap(file);source=bitmap}catch{}
   if(!source)throw Error('Format tidak dapat dibaca. Dalam Photo Library, pilih Options → Most Compatible jika tersedia, atau eksport sebagai JPEG.');
  }
  const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
  if(!w||!h)throw Error('Dimensi gambar tidak sah.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Pelayar tidak menyokong pemprosesan gambar.');
  let size=Math.min(1600,Math.max(w,h));
  try{
   for(let attempt=0;attempt<8;attempt++){
    const ratio=size/Math.max(w,h);
    canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
    for(const quality of [.82,.68,.52,.4]){
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
     if(blob&&blob.type==='image/jpeg'&&blob.size<=TARGET)return blob;
    }
    size=Math.max(160,Math.round(size*.75));
   }
   throw Error('Gambar tidak dapat dimampatkan ke bawah 500 KB.');
  }finally{canvas.width=canvas.height=1}
 }finally{bitmap?.close();URL.revokeObjectURL(url)}
}
async function uploadRentalImage(client,file){
 const blob=await compressRentalImage(file);
 const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[blob.type];
 const path=crypto.randomUUID()+'.'+ext;
 const {error}=await client.storage.from('sewa-catalog-images').upload(path,blob,{contentType:blob.type});
 if(error)throw Error('Supabase Storage: '+error.message);
 return path;
}
export async function mountCatalog(host,client){
 const el=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x};
 const msg=el('p','Memuatkan…');host.replaceChildren(msg);
 const {data:models,error}=await client.rpc('get_sewa_models');
 const {data:meta,error:err}=await client.from('sewa_catalog').select('*');
 if(error||err){msg.textContent=(error||err).message;return}
 msg.textContent='Urus gambar dan paparan setiap model. Harga di menu Stok Kereta.';
 const settings=el('section');settings.className='card';settings.append(el('h3','Banner & Promosi'));
 const result=await client.rpc('get_sewa_website_settings');if(result.error){msg.textContent='Gagal membaca tetapan website: '+result.error.message;return}const cfg=result.data||{};
 const fields={};for(const [key,label] of [['title','Tajuk banner'],['subtitle','Penerangan banner'],['promo','Teks promosi']]){const input=el('input');input.value=cfg[key]||'';input.maxLength=300;fields[key]=input;settings.append(el('label',label),input)}
 for(const [key,label] of [['promo_start','Mula promosi (waktu Malaysia)'],['promo_end','Tamat promosi (waktu Malaysia)']]){const input=el('input');input.type='datetime-local';input.value=cfg[key]||'';fields[key]=input;settings.append(el('label',label),input)}
 let banner=typeof cfg.banner==='string'?cfg.banner:'';const preview=el('img');preview.style.cssText='max-width:100%;max-height:180px;object-fit:cover';const showBanner=()=>{preview.hidden=!banner;if(banner)preview.src=client.storage.from('sewa-catalog-images').getPublicUrl(banner).data.publicUrl};showBanner();
 const bannerFile=el('input');bannerFile.type='file';bannerFile.accept='image/*,.heic,.heif';const removeBanner=el('button','Buang banner');removeBanner.type='button';removeBanner.className='btn';removeBanner.onclick=()=>{banner='';bannerFile.value='';showBanner()};settings.append(el('label','Gambar banner (simpan untuk upload)'),preview,bannerFile,removeBanner);
 const enabled=el('input');enabled.type='checkbox';enabled.checked=cfg.promo_enabled===true;const lab=el('label',' Aktifkan promosi');lab.prepend(enabled);
 const btn=el('button','Simpan banner & promosi');btn.type='button';btn.className='btn pri';const info=el('p');info.setAttribute('role','status');btn.onclick=async()=>{btn.disabled=true;try{if(fields.promo_start.value&&fields.promo_end.value&&fields.promo_start.value>=fields.promo_end.value)throw Error('Tarikh tamat mesti selepas tarikh mula.');const f=bannerFile.files[0];if(f){const path=await uploadRentalImage(client,f);banner=path;bannerFile.value='';showBanner();if(activeTab!=='banner')preview.hidden=true}const value=JSON.stringify({...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()])),promo_enabled:enabled.checked,banner});const {error}=await client.from('sewa_settings').upsert({key:'website_catalog',value},{onConflict:'key'});if(error)throw error;info.textContent='Disimpan.'}catch(e){info.textContent=e.message}finally{btn.disabled=false}};settings.append(lab,btn,info);host.append(settings);
 const nav=el('div');nav.className='rental-admin-nav';host.insertBefore(nav,settings);
 const catalog=el('div');catalog.className='rental-admin-grid';host.append(catalog);
 const reviews=el('section');reviews.className='card';reviews.hidden=true;host.append(reviews);
 let reviewFilter='pending',reviewSeq=0;
 async function loadReviews(){const seq=++reviewSeq;reviews.replaceChildren(el('h3','Testimoni pelanggan'));const controls=el('div');controls.className='rental-actions';for(const [key,label] of [['pending','Menunggu'],['approved','Diterbitkan'],['hidden','Disembunyikan']]){const b=el('button',label);b.type='button';b.className=reviewFilter===key?'btn pri':'btn';b.onclick=()=>{reviewFilter=key;loadReviews()};controls.append(b)}reviews.append(controls);const info=el('p','Memuatkan…');info.setAttribute('role','status');reviews.append(info);try{const {data,error}=await client.from('sewa_testimonials').select('id,display_name,model,rating,comment,status,created_at').eq('status',reviewFilter).order('created_at',{ascending:false}).limit(100);if(seq!==reviewSeq)return;if(error)throw error;info.textContent=data.length?data.length+' ulasan':'Tiada ulasan.';for(const r of data){const card=el('div');card.style.cssText='border:1px solid #8884;border-radius:10px;padding:12px;margin-top:10px;overflow-wrap:anywhere';const rating=Math.max(1,Math.min(5,Number(r.rating)||1));const stars=el('p','★'.repeat(rating)+'☆'.repeat(5-rating));stars.style.color='#d9af45';const body=el('p',r.comment);body.style.whiteSpace='pre-wrap';card.append(stars,el('h3',r.display_name),el('p',r.model),body);const actions=el('div');actions.className='rental-actions';for(const [status,label] of [['approved','Lulus & papar'],['hidden','Sembunyikan']]){if(r.status===status)continue;const b=el('button',label);b.type='button';b.className=status==='approved'?'btn pri':'btn';b.onclick=async()=>{if(!confirm(status==='approved'?'Pastikan ulasan tidak mengandungi maklumat peribadi. Terbitkan ulasan ini?':'Sembunyikan ulasan ini?'))return;actions.querySelectorAll('button').forEach(x=>x.disabled=true);try{const {data,error}=await client.from('sewa_testimonials').update({status}).eq('id',r.id).select('id').single();if(error||!data)throw error||Error('Ulasan tidak dikemas kini.');await loadReviews()}catch(e){info.textContent=e.message||'Gagal menyimpan.';actions.querySelectorAll('button').forEach(x=>x.disabled=false)}};actions.append(b)}card.append(actions);reviews.append(card)}}catch(e){if(seq===reviewSeq)info.textContent=e.message||'Gagal memuatkan ulasan.'}}

 const style=el('style');style.textContent=`.rental-admin{min-width:0;max-width:100%;font-size:14px;container-type:inline-size}.rental-admin>p{font-size:12px;line-height:1.5;margin:6px 0;color:inherit;opacity:.8}.rental-admin .rental-admin-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0 14px}.rental-admin .rental-admin-nav .btn{min-width:0;white-space:normal;text-align:center;justify-content:center;margin:0;min-height:44px;padding:8px;font-size:12px}.rental-admin .rental-admin-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;align-items:start}.rental-admin section.card{min-width:0;max-width:100%;padding:14px;margin:0 0 10px;overflow-wrap:anywhere;border-radius:12px}.rental-admin h3{font-size:16px;margin:0 0 10px;line-height:1.35}.rental-admin label{display:block;margin:8px 0 4px;font-size:12px;font-weight:600}.rental-admin input:not([type=checkbox]),.rental-admin textarea{box-sizing:border-box;display:block;width:100%;min-width:0;max-width:100%;font-size:16px;margin:0 0 8px;padding:9px;min-height:44px}.rental-admin input[type=datetime-local]{appearance:none;-webkit-appearance:none;min-inline-size:0}.rental-admin input[type=checkbox]{width:auto;vertical-align:middle;margin:0 4px 0 0}.rental-admin textarea{min-height:76px;resize:vertical}.rental-admin .btn{max-width:100%;white-space:normal;min-height:44px;font-size:13px;margin:4px 4px 4px 0}.rental-admin [hidden]{display:none!important}.rental-admin img{max-width:100%}.rental-admin .rental-gallery>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 0}.rental-admin .rental-gallery .btn{margin:0;font-size:12px}.rental-admin details>summary{cursor:pointer;min-height:44px;padding:8px 0;font-size:14px;font-weight:700;line-height:1.5}.rental-admin details[open]>summary{margin-bottom:8px}.rental-admin .rental-actions{display:flex;flex-wrap:wrap;gap:6px}.rental-admin .rental-actions .btn{flex:1 1 110px;margin:0}.rental-admin .rental-book{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}.rental-admin .rental-book .btn{margin:0;min-width:0;justify-content:center;text-align:center}.rental-admin .rental-book .book-on{background:#1f8a4c;border-color:#1f8a4c;color:#fff}.rental-admin .rental-book .book-off{background:#b3261e;border-color:#b3261e;color:#fff}.rental-admin [role=status]:empty{display:none}@container (min-width:650px){.rental-admin .rental-admin-nav{grid-template-columns:repeat(4,minmax(0,1fr))}.rental-admin>section.card{max-width:740px}}`;host.classList.add('rental-admin');host.append(style);
 const promoNodes=[fields.promo.previousSibling,fields.promo,fields.promo_start.previousSibling,fields.promo_start,fields.promo_end.previousSibling,fields.promo_end,lab];
 const bannerNodes=[fields.title.previousSibling,fields.title,fields.subtitle.previousSibling,fields.subtitle,bannerFile.previousSibling,preview,bannerFile,removeBanner];
 // Keep both sets of values mounted so saving preserves the other tab.
 bannerNodes[4]=preview.previousSibling;
 let activeTab='banner';const tabs=[];function selectTab(key){activeTab=key;settings.hidden=key==='catalog'||key==='reviews';catalog.hidden=key!=='catalog';reviews.hidden=key!=='reviews';if(key==='reviews')loadReviews();for(const n of promoNodes)n.hidden=key!=='promo';for(const n of bannerNodes)n.hidden=key!=='banner';if(key==='banner')showBanner();else preview.hidden=true;settings.querySelector('h3').textContent=key==='promo'?'Promosi':'Banner Website';tabs.forEach(([k,b])=>{b.className=k===key?'btn pri':'btn';b.setAttribute('aria-pressed',String(k===key))})}
 for(const [key,label] of [['banner','Banner Website'],['promo','Promosi'],['catalog','Katalog Kenderaan'],['reviews','Testimoni']]){const b=el('button',label);b.type='button';b.onclick=()=>selectTab(key);tabs.push([key,b]);nav.append(b)}
 const prices=el('a','Harga & Pakej');prices.href='#';prices.className='btn';prices.onclick=e=>{e.preventDefault();alert('Kembali ke Senarai Sewa dan buka menu Stok Kereta untuk mengurus harga dan pakej.')};nav.append(prices);selectTab('banner');
 for(const m of models||[]){
 const old=(meta||[]).find(x=>x.model===m.model&&x.kumpulan===m.kumpulan)||{};
 let images=Array.isArray(old.images)?old.images.filter(x=>typeof x==='string'):[];
 const card=el('section');card.className='card';const title=el('h3',m.model+' · '+m.kumpulan);
 const label=el('label',' Paparkan di website');const visible=el('input');visible.type='checkbox';visible.checked=old.visible!==false;label.prepend(visible);
 const desc=el('textarea');desc.value=old.description||'';desc.placeholder='Penerangan kereta';desc.maxLength=1000;
 const gallery=el('div'),status=el('p');gallery.className='rental-gallery';status.setAttribute('role','status');
 const file=el('input');file.type='file';file.multiple=true;file.accept='image/*,.heic,.heif';const count=el('p');count.style.cssText='font-size:12px;margin:4px 0';const guidance=el('p','Pilih beberapa gambar sekaligus. Auto resize 1600px, JPEG maksimum 500 KB. Gambar yang berjaya terus disimpan.');guidance.style.cssText='font-size:12px;margin:4px 0';
 const save=el('button','Simpan tetapan');save.className='btn pri';
 const upload=el('button','Upload gambar pilihan');upload.className='btn';
 const persist=async()=>{const {error}=await client.from('sewa_catalog').upsert({model:m.model,kumpulan:m.kumpulan,visible:visible.checked,description:desc.value,images},{onConflict:'model,kumpulan'});if(error)throw error};
 const run=async(fn)=>{save.disabled=upload.disabled=file.disabled=true;gallery.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();status.textContent='Disimpan.'}catch(e){status.textContent=e.message||String(e)}finally{save.disabled=upload.disabled=file.disabled=false;draw()}};
 function draw(){count.textContent=images.length+' / '+MAX_IMAGES+' gambar';gallery.replaceChildren();images.forEach((path,i)=>{const row=el('div');const img=el('img');img.src=client.storage.from('sewa-catalog-images').getPublicUrl(path).data.publicUrl;img.loading='lazy';img.decoding='async';img.style.cssText='width:96px;height:64px;object-fit:cover;border-radius:8px';const main=el('button',i===0?'Gambar utama':'Jadikan utama');main.disabled=i===0;main.className='btn sm';main.onclick=()=>run(async()=>{const prev=images.slice();images.splice(i,1);images.unshift(path);try{await persist()}catch(e){images=prev;throw e}});const del=el('button','Buang');del.className='btn sm';del.onclick=()=>run(async()=>{const prev=images.slice();images.splice(i,1);try{await persist()}catch(e){images=prev;throw e}});row.append(img,main,del);gallery.append(row)})}
 save.onclick=()=>run(persist);
 let failedFiles=[];
 file.addEventListener('change',()=>{failedFiles=[];upload.textContent='Upload gambar pilihan';status.textContent=file.files.length+' gambar dipilih.'});
 upload.onclick=async()=>{
  if(upload.disabled)return;
  const files=failedFiles.length?failedFiles.slice():Array.from(file.files||[]);
  if(!files.length){status.textContent='Pilih sekurang-kurangnya satu gambar.';return}
  if(images.length+files.length>MAX_IMAGES){status.textContent='Maksimum '+MAX_IMAGES+' gambar setiap model. Baki '+Math.max(0,MAX_IMAGES-images.length)+'.';return}
  save.disabled=upload.disabled=file.disabled=true;gallery.querySelectorAll('button').forEach(b=>b.disabled=true);
  const failures=[],errors=[];let success=0;
  try{
   for(let i=0;i<files.length;i++){
    const f=files[i];let stage='resize';
    status.textContent='Gambar '+(i+1)+' / '+files.length+' — '+f.name+' (resize/upload)…';
    try{
     validateRentalImage(f);
     const path=await uploadRentalImage(client,f);
     stage='simpan katalog';const previous=images.slice();images=previous.concat(path);
     try{await persist()}catch(e){images=previous;throw e}
     success++;
    }catch(e){failures.push(f);errors.push(f.name+' ('+stage+'): '+(e?.message||String(e)))}
   }
  }finally{
   failedFiles=failures;file.value='';save.disabled=upload.disabled=file.disabled=false;
   upload.textContent=failures.length?'Cuba semula '+failures.length+' gambar':'Upload gambar pilihan';
   status.textContent=success+' berjaya, '+failures.length+' gagal.'+(errors.length?' '+errors.join(' | '):'');draw();
  }
 };

 const panel=el('details'),summary=el('summary',title.textContent),actions=el('div');actions.className='rental-actions';actions.append(upload,save);panel.append(summary,label,desc,count,gallery,guidance,file,actions,status);
 // Suis tempahan: simpan serta-merta, hanya lajur boleh_book (tidak menyentuh gambar/penerangan).
 let bolehBook=old.boleh_book!==false;const bookBox=el('div'),bookInfo=el('p');bookBox.className='rental-book';bookBox.setAttribute('role','group');bookBox.setAttribute('aria-label','Tempahan '+m.model);bookInfo.setAttribute('role','status');
 const bookBtns=[[true,'✓ Boleh book'],[false,'✕ Tak boleh book']].map(([v,text])=>{const b=el('button',text);b.type='button';b.onclick=async()=>{if(v===bolehBook)return;bookBtns.forEach(x=>x.disabled=true);bookInfo.textContent='Menyimpan…';try{const {error}=await client.from('sewa_catalog').upsert({model:m.model,kumpulan:m.kumpulan,boleh_book:v},{onConflict:'model,kumpulan'});if(error)throw error;bolehBook=v;bookInfo.textContent=v?'Disimpan. Customer boleh book kereta ini.':'Disimpan. Tempahan baharu untuk kereta ini disekat.'}catch(e){bookInfo.textContent='Gagal simpan: '+(e.message||String(e))}finally{bookBtns.forEach(x=>x.disabled=false);drawBook()}};bookBox.append(b);return b});
 function drawBook(){bookBtns.forEach((b,i)=>{const on=(i===0)===bolehBook;b.className='btn'+(on?(i===0?' book-on':' book-off'):'');b.setAttribute('aria-pressed',String(on))})}
 drawBook();card.append(panel,bookBox,bookInfo);catalog.append(card);draw();
 }
}