// One sales turn per eligible new lead. All later turns and revisions keep the normal model.
const needsHelp = /book|tempah|deposit|down ?pay|depo|gaji|slip|lulus|lepas|kelayakan|layak|komitmen|trade[ -]?in|murah|mahal|diskaun|discount|nego|kurang|last price|test[ -]?drive|nak tengok|nak tgk|nak datang|nak gi|apply|mohon|dokumen|takut|risau|berminat|jadi ambil/i;
const sonnet = "claude-sonnet-5-6";
export const pilotEligible = (session:string, profile:string, test:boolean, model:string, body:string) =>
  session==="hq" && profile==="bisnes" && !test && model==="claude-haiku-5-5" &&
  Date.now() < Date.parse("2027-01-03T00:00:00+08:00") && needsHelp.test(body);

function validDraft(x:any, tool:any) {
  if (!x || typeof x!=="object" || !Array.isArray(x.kereta) || !x.kereta.every((v:any)=>typeof v==="string") ||
      !x.sudah_tahu || typeof x.sudah_tahu!=="object" || Array.isArray(x.sudah_tahu)) return false;
  const schema=tool.input_schema;
  return schema.required.every((k:string)=>{
    const f=schema.properties[k];
    return Object.hasOwn(x,k) && (f.type==="array" ? Array.isArray(x[k]) : typeof x[k]===f.type) &&
      (!f.enum || f.enum.includes(x[k]));
  });
}
export async function pilotTurn(db:any, contact:string, at:string, payload:any, headers:any, encode:(v:any)=>string) {
  const request={...payload,model:sonnet,tool_choice:{type:"auto"},output_config:{effort:"low"},
    system:payload.system+"\nPanggil alat balas sekali sahaja untuk jawapan ini. Jangan beri teks di luar alat."};
  const body=encode(request);
  // Reserve $0.22 for up to 100k input + 1500 output, including room for tool overhead.
  if (new TextEncoder().encode(body).length>85000 || request.max_tokens!==1500) return null;
  const {data:claim,error}=await db.rpc("wa_hybrid_claim",{p_contact:contact,p_at:at}).abortSignal(AbortSignal.timeout(2400));
  if (error || !claim?.slot || !(Date.parse(claim.until)>Date.now())) return null;
  const save=async (patch:any)=>{
    try {
      const {error}=await db.from("wa_hybrid_pilot").update(patch).eq("slot",claim.slot).eq("contact_id",contact).abortSignal(AbortSignal.timeout(2200));
      if(error) console.warn("Pilot telemetry unavailable");
    } catch { console.warn("Pilot telemetry timeout"); }
  };
  let hi=0,ho=0,calls=0,missing=0;
  const measure=async(u:any)=>{
    calls++;
    if(Number.isSafeInteger(u?.input_tokens) && Number.isSafeInteger(u?.output_tokens)){
      hi+=u.input_tokens; ho+=u.output_tokens;
    } else missing++;
    await save({haiku_calls:calls,haiku_in:hi,haiku_out:ho,unknown_calls:missing});
  };
  const base={save,measure,draft:null as any};
  if(claim.arm!=="hybrid"){ await save({result:"control"}); return base; }
  try {
    const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers,body,signal:AbortSignal.timeout(22000)});
    if(!r.ok) { await save({result:"error"}); return base; }
    const j=await r.json(),u=j?.usage;
    if(!Number.isSafeInteger(u?.input_tokens)||!Number.isSafeInteger(u?.output_tokens)||u.input_tokens<0||u.output_tokens<0){
      await save({result:"unknown_usage"}); return base;
    }
    const parts=j.content?.filter((x:any)=>x.type==="tool_use")||[];
    const draft=parts.length===1 && parts[0].name==="balas" && j.stop_reason==="tool_use" &&
      validDraft(parts[0].input,payload.tools[0]) ? parts[0].input : null;
    await save({sonnet_in:u.input_tokens,sonnet_out:u.output_tokens,sonnet_micro:u.input_tokens*2+u.output_tokens*10,result:draft?"draft":"invalid"});
    return {...base,draft};
  } catch(e) { await save({result:e instanceof Error && e.name==="TimeoutError"?"timeout":"error"}); return base; }
}
