// Panel Owner: urus gambar testimoni pelanggan untuk slideshow katalog awam.
// Jadual: catalogue_testimonials. Storan: bucket "testimoni" (awam boleh lihat, hanya Owner boleh ubah). Lihat V182_TESTIMONI_KATALOG.sql.
const MAX_SIDE = 1200, QUALITY = 0.82, MAX_ITEMS = 40;
const CSS = `
:host{display:block;color:var(--fg,inherit);font:inherit}
*{box-sizing:border-box}
h3{margin:2px 0 4px;font-size:18px}
.mu{opacity:.72;font-size:13px;line-height:1.5;margin:0 0 12px}
.bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
button{font:inherit;cursor:pointer;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:inherit;padding:9px 14px;font-weight:700}
button.pri{background:#eec43e;color:#1a1400;border-color:#eec43e}
button:disabled{opacity:.5;cursor:default}
button.dg{color:#ff8a80;border-color:rgba(255,138,128,.45)}
.st{font-size:13px;min-height:18px}
.st.er{color:#ff8a80}.st.ok{color:#7be0a0}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px}
.c{border:1px solid rgba(255,255,255,.16);border-radius:14px;overflow:hidden;background:rgba(255,255,255,.04);display:flex;flex-direction:column}
.c.off{opacity:.55}
.c img{width:100%;aspect-ratio:4/5;object-fit:cover;display:block;background:#222}
.c .b{padding:8px;display:grid;gap:7px}
.c input[type=text]{width:100%;font:inherit;font-size:13px;padding:7px 8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.25);color:inherit}
.r{display:flex;gap:6px;align-items:center;justify-content:space-between}
.r button{padding:6px 10px;font-size:13px}
label.sw{display:flex;align-items:center;gap:6px;font-size:13px}
.em{padding:18px;border:1px dashed rgba(255,255,255,.25);border-radius:14px;text-align:center;opacity:.8}
`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Gambar tidak dapat dibaca")); i.src = url; });
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(res => cv.toBlob(res, "image/jpeg", QUALITY));
    if (!blob) throw new Error("Gagal mengecilkan gambar");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export function mountTestimoniAdmin(host, { client, profile } = {}) {
  if (!host || !client) return;
  if (profile && profile.role !== "owner") { host.textContent = "Hanya Owner boleh urus testimoni."; return; }
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style><h3>Testimoni pelanggan</h3>
    <p class="mu">Gambar di sini dipaparkan sebagai slideshow di muka depan katalog awam. Gambar dikecilkan secara automatik. Bahagian itu tersembunyi selagi tiada gambar yang dipaparkan.</p>
    <div class="bar"><button class="pri" id="add" type="button">+ Tambah gambar</button><input id="f" type="file" accept="image/*" multiple hidden><span class="st" id="st"></span></div>
    <div id="list"></div>`;
  const $ = id => root.getElementById(id);
  let rows = [], busy = false, armed = null;
  const say = (t, k = "") => { const s = $("st"); s.textContent = t || ""; s.className = "st " + k; };
  const urlOf = p => client.storage.from("testimoni").getPublicUrl(p).data.publicUrl;

  async function load() {
    const { data, error } = await client.from("catalogue_testimonials").select("id,image_path,caption,sort_order,visible,created_at").order("sort_order", { ascending: true }).order("created_at", { ascending: true });
    if (error) { say("Gagal memuatkan: " + (error.message || error), "er"); return; }
    rows = data || []; draw();
  }
  function draw() {
    const L = $("list");
    if (!rows.length) { L.innerHTML = `<div class="em">Belum ada gambar testimoni. Tekan <b>+ Tambah gambar</b>.</div>`; return; }
    L.innerHTML = `<div class="g">${rows.map((r, i) => `<div class="c ${r.visible ? "" : "off"}" data-id="${esc(r.id)}"><img src="${esc(urlOf(r.image_path))}" alt="" loading="lazy">
      <div class="b"><input type="text" maxlength="120" placeholder="Kapsyen (nama pelanggan, kereta)" value="${esc(r.caption || "")}" data-cap>
      <label class="sw"><input type="checkbox" data-vis ${r.visible ? "checked" : ""}> Papar di katalog</label>
      <div class="r"><span><button type="button" data-mv="-1" ${i === 0 ? "disabled" : ""} aria-label="Alih ke kiri">◀</button> <button type="button" data-mv="1" ${i === rows.length - 1 ? "disabled" : ""} aria-label="Alih ke kanan">▶</button></span>
      <button type="button" class="dg" data-del>${armed === r.id ? "Pasti padam?" : "Padam"}</button></div></div></div>`).join("")}</div>`;
  }
  async function renumber() {
    for (let i = 0; i < rows.length; i++) if (rows[i].sort_order !== i) { rows[i].sort_order = i; const { error } = await client.from("catalogue_testimonials").update({ sort_order: i }).eq("id", rows[i].id); if (error) throw error; }
  }

  $("add").onclick = () => { if (!busy) $("f").click(); };
  $("f").onchange = async e => {
    const files = [...e.target.files]; e.target.value = ""; if (!files.length || busy) return;
    if (rows.length + files.length > MAX_ITEMS) { say(`Maksimum ${MAX_ITEMS} gambar.`, "er"); return; }
    busy = true; $("add").disabled = true; let ok = 0;
    try {
      for (const [n, f] of files.entries()) {
        say(`Memuat naik ${n + 1} / ${files.length}…`);
        const blob = await shrink(f);
        const path = `${(crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + n)}.jpg`;
        const up = await client.storage.from("testimoni").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
        if (up.error) throw up.error;
        const ins = await client.from("catalogue_testimonials").insert({ image_path: path, sort_order: rows.length + 1000 + n }).select("id,image_path,caption,sort_order,visible,created_at").single();
        if (ins.error) { await client.storage.from("testimoni").remove([path]); throw ins.error; }
        rows.push(ins.data); ok++;
      }
      await renumber(); draw(); say(`${ok} gambar ditambah.`, "ok");
    } catch (err) { say("Gagal: " + (err?.message || err), "er"); await load(); }
    finally { busy = false; $("add").disabled = false; }
  };
  root.addEventListener("change", async e => {
    const card = e.target.closest(".c"); if (!card) return; const r = rows.find(x => x.id === card.dataset.id); if (!r) return;
    if (e.target.matches("[data-cap]")) { const v = e.target.value.trim().slice(0, 120); const { error } = await client.from("catalogue_testimonials").update({ caption: v || null }).eq("id", r.id); if (error) say("Gagal simpan kapsyen: " + error.message, "er"); else { r.caption = v || null; say("Kapsyen disimpan.", "ok"); } }
    else if (e.target.matches("[data-vis]")) { const v = e.target.checked; const { error } = await client.from("catalogue_testimonials").update({ visible: v }).eq("id", r.id); if (error) { say("Gagal: " + error.message, "er"); e.target.checked = !v; } else { r.visible = v; draw(); say(v ? "Dipaparkan." : "Disembunyikan.", "ok"); } }
  });
  root.addEventListener("click", async e => {
    const b = e.target.closest("button"); const card = e.target.closest(".c"); if (!b || !card) return; const i = rows.findIndex(x => x.id === card.dataset.id); if (i < 0 || busy) return;
    if (b.dataset.mv) {
      const j = i + Number(b.dataset.mv); if (j < 0 || j >= rows.length) return;
      [rows[i], rows[j]] = [rows[j], rows[i]]; busy = true;
      try { await renumber(); draw(); say("Susunan disimpan.", "ok"); } catch (err) { say("Gagal: " + (err?.message || err), "er"); await load(); } finally { busy = false; }
    } else if (b.hasAttribute("data-del")) {
      const r = rows[i];
      if (armed !== r.id) { armed = r.id; draw(); setTimeout(() => { if (armed === r.id) { armed = null; draw(); } }, 4000); return; }
      armed = null; busy = true;
      try {
        const d = await client.from("catalogue_testimonials").delete().eq("id", r.id); if (d.error) throw d.error;
        await client.storage.from("testimoni").remove([r.image_path]);
        rows.splice(i, 1); await renumber(); draw(); say("Gambar dipadam.", "ok");
      } catch (err) { say("Gagal padam: " + (err?.message || err), "er"); await load(); } finally { busy = false; }
    }
  });
  load();
}
