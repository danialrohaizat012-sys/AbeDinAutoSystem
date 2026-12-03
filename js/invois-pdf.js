// Abe Din Auto — penjana PDF Invois jualan kereta (dijana selepas pelanggan membuat bayaran).
// Gaya sama dengan Resit Bayaran (js/resit-pdf.js).
const dmy=d=>{if(!d)return '-';const x=new Date(d);return isNaN(x)?'-':x.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'})};
const rm2=v=>'RM '+Number(v||0).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
const saleKindLabel=k=>({deposit:'Deposit',full_payment:'Bayaran Penuh'}[k]||String(k||'Bayaran'));
const payMethodOf=p=>{const m=String(p?.notes||'').match(/^\[Kaedah:\s*([^\]]+)\]/);return m?m[1].trim():''};
export function invoiceNo(x){return 'INV-'+String(x?.id||'').replace(/-/g,'').slice(0,8).toUpperCase()}
export function invoiceFields({x={},v={},c={},pays=[]}={}){
  const note=String(c.notes||'');
  const ic=c.ic_no||note.match(/(?:^|\n)\s*(?:No\.?\s*IC|No\.?\s*Kad Pengenalan)\s*:\s*([^\r\n]+)/i)?.[1]?.trim()||'';
  const address=c.address||note.match(/(?:^|\n)\s*Alamat\s*:\s*([^\r\n]+)/i)?.[1]?.trim()||'';
  const sorted=[...pays].sort((a,b)=>String(a.confirmed_at||'').localeCompare(String(b.confirmed_at||'')));
  const paid=sorted.reduce((a,p)=>a+Number(p.amount||0),0);
  const total=Number(x.agreed_price||0),ptype=x.price_type==='loan'?'loan':x.price_type==='cash'?'cash':'',ask=ptype==='loan'?Number(v.loan_price||v.asking_price||0):Number(v.asking_price||0);
  const discount=ask>total&&total>0?ask-total:0;
  const bal=Math.max(0,total-paid);
  const lastPay=sorted.length?sorted[sorted.length-1].confirmed_at:null;
  return {ptype,no:invoiceNo(x),ic,address,pays:sorted,paid,total,ask,discount,bal,date:lastPay||x.created_at,status:paid<=0?'BELUM DIBAYAR':bal>0?'DIBAYAR SEBAHAGIAN':'DIBAYAR PENUH'};
}
export async function buildSaleInvoicePdf(PDFLib,{x,v={},c={},pays=[],sig=null}){
  const {PDFDocument,StandardFonts,rgb}=PDFLib;
  const F=invoiceFields({x,v,c,pays}),d=v.details||{};
  const clean=t=>String(t??'').replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…]/g,'').trim();
  const doc=await PDFDocument.create();const page=doc.addPage([595.28,841.89]);const W=595.28,H=841.89,M=40;
  const f=await doc.embedFont(StandardFonts.Helvetica),fb=await doc.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(0.07,0.08,0.09),mut=rgb(0.37,0.4,0.44),y=rgb(0.957,0.769,0.188),line=rgb(0.88,0.89,0.91),soft=rgb(0.973,0.976,0.98),white=rgb(1,1,1),grey=rgb(0.75,0.77,0.8);
  const txt=(t,x0,y0,o={})=>{let s=clean(t);const font=o.bold?fb:f,size=o.size||10;if(o.max){while(s.length>1&&font.widthOfTextAtSize(s,size)>o.max)s=s.slice(0,-2)+'…'}const w=font.widthOfTextAtSize(s,size);page.drawText(s,{x:o.right?x0-w:o.center?x0-w/2:x0,y:y0,size,font,color:o.color||ink});return w};
  const wrap=(t,max,size,font=f)=>{const words=clean(t).split(' '),out=[];let cur='';words.forEach(w=>{const n=cur?cur+' '+w:w;if(font.widthOfTextAtSize(n,size)>max&&cur){out.push(cur);cur=w}else cur=n});if(cur)out.push(cur);return out};
  const drawSig=(sig,x0,y0,w,h)=>{if(!sig||!Array.isArray(sig.signature))return false;const col=rgb(0.09,0.18,0.38);for(const st of sig.signature){for(let i=1;i<st.length;i++){const [x1,y1]=st[i-1],[x2,y2]=st[i];page.drawLine({start:{x:x0+x1*w,y:y0+h-y1*h},end:{x:x0+x2*w,y:y0+h-y2*h},thickness:1.3,color:col})}}return true};
  const sigNote=sig=>sig?'Ditandatangani secara digital '+dmy(sig.signed_at)+(sig.source==='do'?' (melalui DO)':''):'';
  // Kepala
  page.drawRectangle({x:0,y:H-118,width:W,height:118,color:ink});page.drawRectangle({x:0,y:H-122,width:W,height:4,color:y});
  let lx=M;try{const bytes=await (await fetch('/assets/embedded-300045c966fa.png')).arrayBuffer();const img=await doc.embedPng(bytes);const sc=56/img.height;page.drawImage(img,{x:M,y:H-90,width:img.width*sc,height:56});lx=M+img.width*sc+14}catch(_){}
  txt('ABE DIN AUTO',lx,H-44,{bold:true,size:17,color:white});
  txt('202603102643 (003842956-V)',lx,H-59,{size:8.5,color:grey});
  txt('926-D, Kg Kenali, Kubang Kerian, 16150 Kota Bharu, Kelantan',lx,H-73,{size:8.5,color:grey,max:W-lx-170});
  txt('Tel / WhatsApp: 011-5636 6925',lx,H-86,{size:8.5,color:grey});
  txt('INVOIS',W-M,H-46,{bold:true,size:17,color:y,right:true});
  txt('No. Invois: '+F.no,W-M,H-62,{size:9,color:white,right:true});
  txt('Tarikh: '+dmy(F.date),W-M,H-75,{size:9,color:white,right:true});
  txt('Status: '+F.status,W-M,H-88,{size:9,color:white,right:true});
  // Kotak Bil Kepada / Maklumat Invois
  let top=H-150;const colW=(W-2*M-16)/2;
  const box=(x0,title,rows)=>{const h=22+4*17+8;page.drawRectangle({x:x0,y:top-h,width:colW,height:h,color:soft,borderColor:line,borderWidth:1});txt(title.toUpperCase(),x0+12,top-16,{bold:true,size:8.5,color:mut});rows.forEach(([k,val],i)=>{const yy=top-36-i*17;txt(k,x0+12,yy,{size:9,color:mut});txt(val||'-',x0+92,yy,{size:9.5,bold:true,max:colW-104})});return h};
  const h1=box(M,'Bil Kepada',[['Nama',c.full_name],['No. IC',F.ic],['Telefon',c.phone],['Alamat',F.address]]);
  const h2=box(M+colW+16,'Maklumat Invois',[['No. Invois',F.no],['Tarikh jualan',dmy(x.created_at)],['Rujukan resit','ADA-'+String(x.id||'').replace(/-/g,'').slice(0,8).toUpperCase()],['Jenis harga',F.ptype==='loan'?'Harga Loan':F.ptype==='cash'?'Harga Cash':'-']]);
  top-=Math.max(h1,h2)+24;
  // Jadual item
  const cols={no:M+10,desc:M+36,qty:W-M-190,unit:W-M-100,amt:W-M-10};
  page.drawRectangle({x:M,y:top-22,width:W-2*M,height:22,color:ink});
  txt('No.',cols.no,top-15,{bold:true,size:9,color:white});txt('Perihal',cols.desc,top-15,{bold:true,size:9,color:white});
  txt('Kuantiti',cols.qty,top-15,{bold:true,size:9,color:white,center:true});txt('Harga Seunit',cols.unit,top-15,{bold:true,size:9,color:white,right:true});txt('Jumlah',cols.amt,top-15,{bold:true,size:9,color:white,right:true});
  top-=22;
  const unit=F.discount?F.ask:F.total;
  const title=[v.model_year,v.make,v.model].filter(Boolean).join(' ').toUpperCase()||'KENDERAAN';
  const specs=[v.plate&&'No. Plat: '+v.plate,d.chassis_no&&'No. Casis: '+d.chassis_no,d.engine_no&&'No. Enjin: '+d.engine_no,d.color&&'Warna: '+d.color,v.mileage_km&&'Mileage: '+Number(v.mileage_km).toLocaleString('en-MY')+' km'].filter(Boolean);
  const specLines=[];specs.unshift('Kenderaan terpakai'+(F.ptype?' · Harga '+(F.ptype==='loan'?'Loan':'Cash'):''));if(F.ptype==='loan'){const tm=Number(x.loan_tenure_months)||0;specs.push(...[x.loan_lender&&'Pembiaya: '+x.loan_lender,tm&&'Tempoh: '+(tm%12===0?tm/12+' tahun ('+tm+' bulan)':tm+' bulan'),x.loan_monthly&&'Ansuran: '+rm2(x.loan_monthly)+'/bulan'].filter(Boolean))}specs.forEach(sp=>{const n=specLines.length?specLines[specLines.length-1]+'  ·  '+sp:sp;if(specLines.length&&f.widthOfTextAtSize(n,8.5)<=cols.qty-cols.desc-20)specLines[specLines.length-1]=n;else specLines.push(sp)});
  const rowH=24+specLines.length*12+(F.discount?22:0);
  page.drawRectangle({x:M,y:top-rowH,width:W-2*M,height:rowH,color:soft});
  txt('1',cols.no,top-17,{size:9.5});
  txt(title,cols.desc,top-17,{size:9.5,bold:true,max:cols.qty-cols.desc-20});
  specLines.forEach((ln,i)=>txt(ln,cols.desc,top-31-i*12,{size:8.5,color:mut}));
  txt('1',cols.qty,top-17,{size:9.5,center:true});txt(rm2(unit),cols.unit,top-17,{size:9.5,right:true});txt(rm2(unit),cols.amt,top-17,{size:9.5,bold:true,right:true});
  if(F.discount){const dy=top-rowH+10;txt('Diskaun / potongan harga dipersetujui',cols.desc,dy,{size:9,color:mut});txt('- '+rm2(F.discount),cols.amt,dy,{size:9.5,bold:true,right:true})}
  top-=rowH;page.drawRectangle({x:M,y:top,width:W-2*M,height:1,color:line});
  // Ringkasan jumlah
  top-=14;const sx=W-M-230,sw=230;
  const sumRows=[['Jumlah kecil',rm2(unit)],...(F.discount?[['Diskaun','- '+rm2(F.discount)]]:[]),['Jumlah invois',rm2(F.total)],['Bayaran diterima','- '+rm2(F.paid)]];
  const sh=sumRows.length*18+34;
  page.drawRectangle({x:sx,y:top-sh,width:sw,height:sh,color:soft,borderColor:line,borderWidth:1});
  sumRows.forEach(([k,val],i)=>{const yy=top-16-i*18;const b=k==='Jumlah invois';txt(k,sx+12,yy,{size:9.5,color:b?ink:mut,bold:b});txt(val,W-M-12,yy,{size:9.5,right:true,bold:b})});
  page.drawRectangle({x:sx,y:top-sh,width:sw,height:26,color:F.bal>0?y:rgb(0.86,0.96,0.89)});
  txt(F.bal>0?'BAKI PERLU DIBAYAR':'LUNAS SEPENUHNYA',sx+12,top-sh+9,{size:9.5,bold:true});txt(rm2(F.bal),W-M-12,top-sh+9,{size:11,bold:true,right:true});
  // Kotak bank (kiri ringkasan)
  const bw=sx-M-16,bh=Math.min(sh,78);
  page.drawRectangle({x:M,y:top-bh,width:bw,height:bh,color:white,borderColor:y,borderWidth:1.2});
  txt('BAYARAN KE AKAUN ABE DIN AUTO',M+12,top-16,{bold:true,size:8.5,color:mut});
  txt('OCBC Bank',M+12,top-33,{bold:true,size:11});
  txt('7551072447',M+12,top-51,{bold:true,size:14});
  txt('Sila guna no. plat kenderaan sebagai rujukan bayaran',M+12,top-67,{size:7.5,color:mut,max:bw-24});
  top-=Math.max(sh,bh)+22;
  // Rekod bayaran ringkas
  txt('BAYARAN DITERIMA',M,top,{bold:true,size:10});top-=10;
  const pc=[M+10,M+90,M+180,M+290,W-M-10];
  page.drawRectangle({x:M,y:top-18,width:W-2*M,height:18,color:ink});
  [['Tarikh',pc[0]],['Jenis',pc[1]],['Kaedah',pc[2]],['No. Rujukan',pc[3]]].forEach(([t,xx])=>txt(t,xx,top-12.5,{bold:true,size:8.5,color:white}));txt('Jumlah',pc[4],top-12.5,{bold:true,size:8.5,color:white,right:true});
  top-=18;
  if(!F.pays.length){page.drawRectangle({x:M,y:top-20,width:W-2*M,height:20,color:soft});txt('Belum ada pembayaran direkodkan.',M+10,top-14,{size:9,color:mut});top-=20}
  const RH=17,maxRows=Math.max(2,Math.floor((top-230)/RH)),shown=F.pays.length>maxRows?F.pays.slice(0,maxRows-1):F.pays;
  shown.forEach((p,i)=>{if(i%2===0)page.drawRectangle({x:M,y:top-RH,width:W-2*M,height:RH,color:soft});txt(dmy(p.confirmed_at),pc[0],top-12,{size:8.5});txt(saleKindLabel(p.kind),pc[1],top-12,{size:8.5});txt(payMethodOf(p)||'-',pc[2],top-12,{size:8.5,max:pc[3]-pc[2]-12});txt(p.reference_no||'-',pc[3],top-12,{size:8.5,max:pc[4]-pc[3]-90});txt(rm2(p.amount),pc[4],top-12,{size:8.5,bold:true,right:true});top-=RH});
  if(F.pays.length>shown.length){txt(`+ ${F.pays.length-shown.length} bayaran lagi (jumlah termasuk dalam ringkasan)`,M+10,top-13,{size:8,color:mut});top-=18}
  page.drawRectangle({x:M,y:top,width:W-2*M,height:1,color:line});
  // Terma & syarat
  let ty=top-20;
  txt('TERMA & SYARAT',M,ty,{bold:true,size:9.5});ty-=6;page.drawRectangle({x:M,y:ty,width:W-2*M,height:1,color:line});ty-=14;
  ['Setiap belian kenderaan adalah TANPA JAMINAN (warranty).','Pembeli wajib memeriksa kenderaan dengan teliti sebelum mengambil kenderaan.','Dengan mengambil kenderaan, pembeli mengesahkan kenderaan berada dalam keadaan baik dan diterima seperti yang telah dipersetujui oleh kedua-dua pihak.'].forEach((t,i)=>{txt((i+1)+'.',M,ty,{size:8.5,bold:true});wrap(t,W-2*M-16,8.5).forEach(ln=>{txt(ln,M+14,ty,{size:8.5,color:rgb(0.2,0.22,0.25)});ty-=12});ty-=2});
  // Tandatangan
  const sy=70;
  page.drawRectangle({x:M,y:sy,width:200,height:0.8,color:mut});txt('Disahkan oleh',M,sy-12,{size:8,bold:true,color:mut});txt('ABE DIN AUTO',M,sy-23,{size:8,color:mut});
  {const sw2=200,sx2=W-M-sw2;page.drawRectangle({x:sx2,y:sy,width:sw2,height:0.8,color:mut});txt('Tandatangan Pelanggan',sx2,sy-12,{size:8,bold:true,color:mut});txt(clean(c.full_name||''),sx2,sy-23,{size:8,color:mut,max:sw2});if(drawSig(sig,sx2+4,sy+3,128,48))txt(sigNote(sig),sx2,sy-34,{size:7,color:rgb(0.09,0.18,0.38),max:sw2})}
  txt('Invois ini dijana oleh sistem Abe Din Auto. Terima kasih kerana memilih Abe Din Auto.',W/2,22,{size:8,color:mut,center:true});
  page.drawRectangle({x:0,y:0,width:W,height:6,color:y});
  doc.setTitle('Invois '+F.no);doc.setAuthor('Abe Din Auto');doc.setCreator('Abe Din Auto Management System');
  const bytes=await doc.save();
  const fname=`Invois-${clean(v.plate||v.vehicle_id||'jualan').replace(/\s+/g,'')}-${F.no}.pdf`;
  return {bytes,fname,no:F.no,paid:F.paid,bal:F.bal};
}
