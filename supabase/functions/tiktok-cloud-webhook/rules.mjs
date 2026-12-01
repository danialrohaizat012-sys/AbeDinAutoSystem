export function phoneKey(value) {
 const s=String(value??"").trim();
 return /^\+601\d{8,9}$/.test(s)?s:/^601\d{8,9}$/.test(s)?'+'+s:null;
}
export function optedOut(text) {
 return /^(stop|unsubscribe|berhenti|batal langganan|jangan hubungi saya|tidak berminat|tak berminat)[.!\s]*$/i.test(String(text??"").trim());
}
export function ready(e) {
 return e.WA_CLOUD_SEND_ENABLED==='true' && /^v\d+\.\d+$/.test(e.WA_CLOUD_GRAPH_VERSION??'') &&
 /^\d+$/.test(e.WA_CLOUD_PHONE_ID??'') && /^\d+$/.test(e.WA_CLOUD_WABA_ID??'') &&
 /^[a-z0-9_]+$/.test(e.WA_CLOUD_TEMPLATE??'') && /^[a-z]{2}(?:_[A-Z]{2})?$/.test(e.WA_CLOUD_LANGUAGE??'') &&
 !!e.WA_CLOUD_ACCESS_TOKEN && !!e.WA_CLOUD_APP_SECRET && !!e.WA_CLOUD_VERIFY_TOKEN;
}
export function payload(phone,name,language) {
 const p=phoneKey(phone); if(!p)throw Error('invalid_phone');
 return {messaging_product:'whatsapp',to:p.slice(1),type:'template',template:{name,language:{code:language}}};
}
