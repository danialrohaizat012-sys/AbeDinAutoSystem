// Slideshow testimoni pelanggan untuk muka depan katalog awam.
// Senarai gambar dibaca dari jadual catalogue_testimonials (diurus Owner di Tetapan > Testimoni, lihat testimoni-admin.js).
// Jika senarai kosong atau tidak dapat dimuat, bahagian ini disembunyikan.
const CSS = `
.abx-testi{position:relative}
.abx-testi .tv{position:relative}
.abx-testi .tk{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:4px 2px 10px;touch-action:pan-x pan-y}
.abx-testi .tk::-webkit-scrollbar{display:none}
.abx-testi .ts{flex:0 0 calc((100% - 48px)/5);scroll-snap-align:start;border-radius:12px;overflow:hidden;background:#fff;box-shadow:0 4px 12px rgba(17,20,23,.10);border:1px solid #ececec;aspect-ratio:4/5;cursor:zoom-in;padding:0;display:block;position:relative}
.abx-testi .ts img{width:100%;height:100%;object-fit:cover;display:block}
.abx-testi .ts figcaption{position:absolute;left:0;right:0;bottom:0;padding:18px 10px 8px;color:#fff;font-size:11.5px;line-height:1.25;font-weight:700;background:linear-gradient(transparent,rgba(0,0,0,.62))}
.abx-testi .tn{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:0;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.2);color:#111;font-size:22px;font-weight:800;cursor:pointer;z-index:2;display:flex;align-items:center;justify-content:center}
.abx-testi .tn.p{left:-10px}.abx-testi .tn.n{right:-10px}
.abx-testi .td{display:flex;justify-content:center;gap:8px;margin-top:10px}
.abx-testi .td button{width:9px;height:9px;border-radius:50%;border:0;padding:0;background:#c9ccd1;cursor:pointer;transition:.2s}
.abx-testi .td button.on{width:26px;border-radius:6px;background:#f5c518}
.abx-testi-lb{position:fixed;inset:0;z-index:99999;background:rgba(10,12,15,.88);display:flex;align-items:center;justify-content:center;padding:18px}
.abx-testi-lb img{max-width:100%;max-height:100%;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5)}
.abx-testi-lb button{position:absolute;top:14px;right:14px;width:44px;height:44px;border-radius:50%;border:0;background:#fff;font-size:22px;font-weight:800;cursor:pointer}
@media (max-width:899px){.abx-testi .ts{flex-basis:calc((100% - 24px)/3)}}
@media (max-width:560px){.abx-testi .tk{gap:10px}.abx-testi .ts{flex-basis:calc((100% - 10px)/2.3)}.abx-testi .tn{display:none}}
.abx-testi.noscroll .tn,.abx-testi.noscroll .td{display:none}
`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function mountTestimoni(host, opts = {}) {
  if (!host) return;
  let list = opts.items;
  if (!list && opts.client) {
    try {
      const { data, error } = await opts.client.from("catalogue_testimonials").select("image_path,caption").eq("visible", true).order("sort_order", { ascending: true }).order("created_at", { ascending: true }).limit(40);
      if (error) throw error;
      list = (data || []).map(r => ({ src: opts.client.storage.from("testimoni").getPublicUrl(r.image_path).data.publicUrl, alt: r.caption || "" }));
    } catch (_) { list = []; }
  }
  list = (Array.isArray(list) ? list : []).filter(x => x && typeof x.src === "string" && /^(assets\/|\/assets\/|https:\/\/)/.test(x.src));
  if (!list.length) { host.hidden = true; return; }
  if (!document.getElementById("abx-testi-css")) { const st = document.createElement("style"); st.id = "abx-testi-css"; st.textContent = CSS; document.head.appendChild(st); }
  host.innerHTML = `<div class="abx-head"><h2>Kata Pelanggan Kami</h2></div>
    <div class="tv"><button type="button" class="tn p" aria-label="Sebelumnya">‹</button><div class="tk" role="list">${list.map((x, i) => `<figure class="ts" role="listitem" data-i="${i}" style="margin:0"><img src="${esc(x.src)}" alt="${esc(x.alt || "Testimoni pelanggan")}" loading="lazy" decoding="async">${x.alt ? `<figcaption>${esc(x.alt)}</figcaption>` : ""}</figure>`).join("")}</div><button type="button" class="tn n" aria-label="Seterusnya">›</button></div>
    <div class="td">${list.map((_, i) => `<button type="button" data-d="${i}" aria-label="Gambar ${i + 1}"></button>`).join("")}</div>`;
  host.hidden = false;
  const tk = host.querySelector(".tk"), dots = [...host.querySelectorAll(".td button")];
  const gap = () => parseFloat(getComputedStyle(tk).columnGap) || 12;
  const step = () => (tk.querySelector(".ts")?.getBoundingClientRect().width || 200) + gap();
  const idx = () => Math.min(list.length - 1, Math.round(tk.scrollLeft / step()));
  const maxed = () => tk.scrollLeft + tk.clientWidth >= tk.scrollWidth - 4;
  const go = i => tk.scrollTo({ left: Math.max(0, Math.min(list.length - 1, i)) * step(), behavior: "smooth" });
  const mark = () => { const i = maxed() ? list.length - 1 : idx(); dots.forEach((d, k) => d.classList.toggle("on", k === i)); };
  const next = () => { if (maxed()) tk.scrollTo({ left: 0, behavior: "smooth" }); else go(idx() + 1); };
  host.querySelector(".tn.n").onclick = () => { next(); rest(); };
  host.querySelector(".tn.p").onclick = () => { go(idx() - 1); rest(); };
  dots.forEach(d => d.onclick = () => { go(+d.dataset.d); rest(); });
  tk.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true });
  tk.addEventListener("click", e => {
    const f = e.target.closest(".ts"); if (!f) return;
    const lb = document.createElement("div"); lb.className = "abx-testi-lb"; lb.innerHTML = `<img src="${esc(list[+f.dataset.i].src)}" alt=""><button type="button" aria-label="Tutup">×</button>`;
    lb.onclick = () => lb.remove(); document.body.appendChild(lb);
  });
  let timer = null, paused = false;
  const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  function rest() { clearInterval(timer); if (reduce || list.length < 2) return; timer = setInterval(() => { if (!paused && host.isConnected && !host.classList.contains("noscroll")) next(); else if (!host.isConnected) clearInterval(timer); }, 4500); }
  host.addEventListener("mouseenter", () => paused = true); host.addEventListener("mouseleave", () => paused = false);
  host.addEventListener("touchstart", () => paused = true, { passive: true }); host.addEventListener("touchend", () => setTimeout(() => paused = false, 3000), { passive: true });
  const fit = () => host.classList.toggle("noscroll", tk.scrollWidth <= tk.clientWidth + 4);
  fit(); addEventListener("resize", fit);
  mark(); rest();
}
