export async function mountCatalog(host,client){
 const el=(tag,txt)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;return x};
 const msg=el('p','Memuatkan…');host.replaceChildren(msg);
 const {data:models,error}=await client.rpc('get_sewa_models');
 const {data:meta,error:err}=await client.from('sewa_catalog').select('*');
 if(error||err){msg.textContent=(error||err).message;return}
 msg.textContent='Urus gambar dan paparan setiap model. Harga di menu Stok Kereta.';
 const settings=el('section');settings.className='card';settings.append(el('h3','Banner & Promosi'));
 const result=await client.rpc('get_sewa_website_settings');const cfg=result.data||{};
 const fields={};for(const [key,label] of [['title','Tajuk banner'],['subtitle','Penerangan banner'],['promo','Teks promosi']]){const input=el('input');input.value=cfg[key]||'';input.maxLength=300;fields[key]=input;settings.append(el('label',label),input)}
 for(const [key,label] of [['promo_start','Mula promosi (waktu Malaysia)'],['promo_end','Tamat promosi (waktu Malaysia)']]){const input=el('input');input.type='datetime-local';input.value=cfg[key]||'';fields[key]=input;settings.append(el('label',label),input)}
 let banner=typeof cfg.banner==='string'?cfg.banner:'';const preview=el('img');preview.style.cssText='max-width:100%;max-height:180px;object-fit:cover';const showBanner=()=>{preview.hidden=!banner;if(banner)preview.src=client.storage.from('sewa-catalog-images').getPublicUrl(banner).data.publicUrl};showBanner();
 const bannerFile=el('input');bannerFile.type='file';bannerFile.accept='image/jpeg,image/png,image/webp';const removeBanner=el('button','Buang banner');removeBanner.type='button';removeBanner.className='btn';removeBanner.onclick=()=>{banner='';showBanner()};settings.append(el('label','Gambar banner (simpan untuk upload)'),preview,bannerFile,removeBanner);
 const enabled=el('input');enabled.type='checkbox';enabled.checked=cfg.promo_enabled===true;const lab=el('label',' Aktifkan promosi');lab.prepend(enabled);
 const btn=el('button','Simpan banner & promosi');btn.className='btn pri';const info=el('p');btn.onclick=async()=>{btn.disabled=true;try{if(fields.promo_start.value&&fields.promo_end.value&&fields.promo_start.value>=fields.promo_end.value)throw Error('Tarikh tamat mesti selepas tarikh mula.');const f=bannerFile.files[0];if(f){const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[f.type];if(!ext||f.size>5242880)throw Error('Gambar maksimum 5 MB, JPEG/PNG/WebP.');const path=crypto.randomUUID()+'.'+ext;const {error}=await client.storage.from('sewa-catalog-images').upload(path,f,{contentType:f.type});if(error)throw error;banner=path;bannerFile.value='';showBanner()}const value=JSON.stringify({...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()])),promo_enabled:enabled.checked,banner});const {error}=await client.from('sewa_settings').upsert({key:'website_catalog',value},{onConflict:'key'});if(error)throw error;info.textContent='Disimpan.'}catch(e){info.textContent=e.message}finally{btn.disabled=false}};settings.append(lab,btn,info);host.append(settings);
 for(const m of models||[]){
 const old=(meta||[]).find(x=>x.model===m.model&&x.kumpulan===m.kumpulan)||{};
 let images=Array.isArray(old.images)?old.images.filter(x=>typeof x==='string'):[];
 const card=el('section');card.className='card';const title=el('h3',m.model+' · '+m.kumpulan);
 const label=el('label',' Paparkan di website');const visible=el('input');visible.type='checkbox';visible.checked=old.visible!==false;label.prepend(visible);
 const desc=el('textarea');desc.value=old.description||'';desc.placeholder='Penerangan kereta';desc.maxLength=1000;
 const gallery=el('div'),status=el('p');status.setAttribute('role','status');
 const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';
 const save=el('button','Simpan tetapan');save.className='btn pri';
 const upload=el('button','Upload gambar');upload.className='btn';
 const persist=async()=>{const {error}=await client.from('sewa_catalog').upsert({model:m.model,kumpulan:m.kumpulan,visible:visible.checked,description:desc.value,images},{onConflict:'model,kumpulan'});if(error)throw error};
 const run=async(fn)=>{save.disabled=upload.disabled=true;gallery.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();status.textContent='Disimpan.'}catch(e){status.textContent=e.message||String(e)}finally{save.disabled=upload.disabled=false;draw()}};
 function draw(){gallery.replaceChildren();images.forEach((path,i)=>{const row=el('div');const img=el('img');img.src=client.storage.from('sewa-catalog-images').getPublicUrl(path).data.publicUrl;img.style.cssText='width:110px;height:80px;object-fit:cover;border-radius:8px';const main=el('button',i===0?'Gambar utama':'Jadikan utama');main.disabled=i===0;main.className='btn sm';main.onclick=()=>run(async()=>{const prev=images.slice();images.splice(i,1);images.unshift(path);try{await persist()}catch(e){images=prev;throw e}});const del=el('button','Buang');del.className='btn sm';del.onclick=()=>run(async()=>{const prev=images.slice();images.splice(i,1);try{await persist()}catch(e){images=prev;throw e}});row.append(img,main,del);gallery.append(row)})}
 save.onclick=()=>run(persist);
 upload.onclick=()=>run(async()=>{const f=file.files[0];if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5242880)throw Error('Pilih JPEG, PNG atau WebP maksimum 5 MB.');if(images.length>=10)throw Error('Maksimum 10 gambar.');const path=crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type]);const {error}=await client.storage.from('sewa-catalog-images').upload(path,f,{contentType:f.type});if(error)throw error;images.push(path);try{await persist()}catch(e){images.pop();await client.storage.from('sewa-catalog-images').remove([path]);throw e}file.value=''});
 card.append(title,label,desc,gallery,file,upload,save,status);host.append(card);draw();
 }
}