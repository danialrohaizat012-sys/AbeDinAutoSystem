// Abe Din Auto — Terma & Syarat jualan (dikongsi oleh Resit dan Invois PDF).
// Loan AEON: waranti 1 tahun. Selain AEON: tanpa jaminan, melainkan jaminan khas bertulis daripada syarikat.
export function isAeonSale(x={},pays=[]){
  if(String(x.price_type||'')==='loan'&&/aeon/i.test(String(x.loan_lender||'')))return true;
  return pays.some(p=>/\[Kaedah:\s*Loan AEON/i.test(String(p?.notes||'')));
}
export function saleTerms(x={},pays=[]){
  const first=isAeonSale(x,pays)
    ?'Kenderaan yang dibiayai melalui loan AEON Credit diberi WARANTI selama 1 (SATU) TAHUN dari tarikh serahan kenderaan, tertakluk kepada terma dan syarat waranti.'
    :'Setiap belian kenderaan adalah TANPA JAMINAN (warranty), melainkan jaminan khas diberikan secara bertulis oleh Abe Din Auto.';
  return [first,'Pembeli wajib memeriksa kenderaan dengan teliti sebelum mengambil kenderaan.','Dengan mengambil kenderaan, pembeli mengesahkan kenderaan berada dalam keadaan baik dan diterima seperti yang telah dipersetujui oleh kedua-dua pihak.'];
}
