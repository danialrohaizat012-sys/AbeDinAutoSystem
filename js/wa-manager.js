// WhatsApp Manager (V191) – Dashboard, Inbox, Pipeline, Message Blaster, Kempen, Leads, Peranti, Laporan Iklan, Auto-reply, Tetapan.
// Semua teks pelanggan dipapar guna textContent (bukan innerHTML).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const SB = 'https://buzpdyvvoiqgbeventwm.supabase.co', KEY = 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0';
const client = createClient(SB, KEY);
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const TZ = 'Asia/Kuala_Lumpur';
const fmt = (d) => d ? new Date(d).toLocaleString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-';
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const fmtT = (d) => !d ? '' : dayKey(d) === dayKey(Date.now()) ? new Date(d).toLocaleTimeString('en-MY', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : new Date(d).toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short' });
const ago = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); return m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'j' : Math.round(m / 1440) + 'h'; };
const initials = (n) => String(n || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '#';
const toLocalInput = (d) => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const spin = (t) => { let s = String(t || ''); for (let i = 0; i < 5 && /\{[^{}]*\|[^{}]*\}/.test(s); i++) s = s.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, o) => { const a = o.split('|'); return a[Math.floor(Math.random() * a.length)]; }); return s; };
const fillJs = (t, name) => spin(t).replace(/\{nama\}/gi, String(name || '').trim().split(/\s+/)[0] || 'tuan/puan');
const insertAt = (ta, txt) => { const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a; ta.value = ta.value.slice(0, a) + txt + ta.value.slice(b); ta.focus(); ta.selectionStart = ta.selectionEnd = a + txt.length; };
const STATUS = { WORKING: ['Bersambung', 'ok'], SCAN_QR_CODE: ['Perlu scan QR', 'warn'], STARTING: ['Memulakan…', 'warn'], STOPPED: ['Berhenti', 'bad'], FAILED: ['Gagal', 'bad'], NOT_FOUND: ['Tiada di WAHA', 'bad'], ERROR: ['Tak dapat sambung', 'bad'] };
const STAGES = [['baru', 'Baharu'], ['berminat', 'Berminat'], ['nego', 'Rundingan'], ['booking', 'Tempah'], ['beli', 'Beli'], ['tak_jadi', 'Tak jadi']];
const TEMP = { panas: ['🔥 Panas', 'bad'], suam: ['☀ Suam', 'warn'], sejuk: ['❄ Sejuk', ''] };
const aiPaused = (c) => c.ai_paused_until && new Date(c.ai_paused_until) > new Date();
const stageName = (k) => (STAGES.find((s) => s[0] === k) || [k, k])[1];

let me = null, isOwner = false, view = 'dashboard', sessions = [], sessAi = {}, templates = [], staff = [], timer = null, qrTimer = null;
const autoSynced = new Set(); let hooksChecked = false;

async function api(action, body = {}) {
  const { data: { session } } = await client.auth.getSession();
  const r = await fetch(SB + '/functions/v1/wa-manager', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session?.access_token || ''), apikey: KEY }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Ralat ' + r.status);
  return j;
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message || e); } };
async function loadSessions() { const [{ data }, { data: ai }] = await Promise.all([client.from('wa_sessions').select('*').order('created_at'), client.from('wa_session_ai').select('*')]); sessions = data || []; sessAi = {}; for (const x of ai || []) sessAi[x.session] = x; }
const isPersonal = (s) => sessAi[s]?.profile === 'peribadi';
async function loadTemplates() { const { data } = await client.from('wa_templates').select('*').order('name'); templates = data || []; }
const sessLabel = (s) => (sessions.find((x) => x.session === s) || {}).label || s;
const sessSelect = (all, bizOnly) => { const s = mk('select'); if (all) { const o = mk('option', '', 'Semua nombor'); o.value = ''; s.append(o); } for (const x of sessions) { if (bizOnly && isPersonal(x.session)) continue; const o = mk('option', '', x.label + (x.phone ? ' (' + x.phone + ')' : '')); o.value = x.session; s.append(o); } return s; };
function head(title, sub, ...actions) { const h = mk('div', 'head'), l = mk('div'); l.append(mk('h1', '', title), mk('p', 'sub', sub)); const r = mk('div', 'row'); r.append(...actions.filter(Boolean)); h.append(l, r); return h; }
function btn(text, cls, fn) { const b = mk('button', 'btn' + (cls ? ' ' + cls : ''), text); if (fn) b.onclick = guard(fn); return b; }

// ---------- Navigasi ----------
const NAV = [['dashboard', '⌂', 'Dashboard'], ['inbox', '💬', 'Inbox'], ['pipeline', '▦', 'Pipeline'], ['blaster', '➤', 'Message Blaster'], ['followup', '🤖', 'Follow-up AI'], ['ilmu', '🧠', 'Ilmu AI'], ['kempen', '◎', 'Kempen'], ['leads', '👥', 'Leads'], ['peranti', '📱', 'Peranti'], ['iklan', '📊', 'Laporan Iklan'], ['auto', '⚡', 'Auto-reply'], ['tetapan', '⚙', 'Tetapan']];
function renderNav() {
  const n = $('nav'); n.replaceChildren();
  for (const [k, ic, t] of NAV) {
    const b = mk('button'); if (k === view) b.className = 'on';
    b.append(mk('span', 'ic', ic), mk('span', '', t));
    if (k === 'inbox') { const bd = mk('span', 'badge'); bd.id = 'nav-badge'; bd.hidden = true; b.append(bd); }
    b.onclick = () => go(k); n.append(b);
  }
  updateBadge();
}
async function updateBadge() {
  const { count } = await client.from('wa_contacts').select('id', { count: 'exact', head: true }).gt('unread', 0).eq('opted_out', false);
  const b = $('nav-badge'); if (b) { b.hidden = !count; b.textContent = count > 99 ? '99+' : String(count); }
}
// V213: butang back telefon/iPhone kekal dalam modul (tutup chat -> balik senarai inbox -> tab sebelumnya), dan halaman ingat tab + chat terakhir bila dibuka semula
const ST = { get: (k) => { try { return sessionStorage.getItem('wa_' + k) || localStorage.getItem('wa_' + k); } catch (_) { return null; } }, set: (k, v) => { try { v == null ? (sessionStorage.removeItem('wa_' + k), localStorage.removeItem('wa_' + k)) : (sessionStorage.setItem('wa_' + k, v), localStorage.setItem('wa_' + k, v)); } catch (_) { /* abaikan */ } } };
function navUrl(v, c) { return '?v=' + v + (c ? '&c=' + c : ''); }
async function go(v, fromPop) {
  if (!fromPop && v !== view) history.pushState({ v }, '', navUrl(v));
  if (v !== 'inbox') ST.set('chat', null);
  ST.set('view', v);
  view = v; clearInterval(timer); clearInterval(qrTimer); timer = qrTimer = null;
  renderNav(); const m = $('main'); m.replaceChildren();
  try { await VIEWS[v](m); } catch (e) { m.append(mk('p', 'mut', 'Ralat: ' + (e.message || e))); }
  downBanner(m);
}
// Banner merah bila mana-mana nombor terputus (dikemas kini oleh watchdog setiap 3 minit)
async function downBanner(m) {
  const v0 = view;
  const { data } = await client.from('wa_sessions').select('session,label,phone,status');
  const down = (data || []).filter((x) => x.status !== 'WORKING');
  if (!down.length || view !== v0 || m.querySelector('.downb')) return;
  const b = mk('div', 'card downb'); b.style.cssText = 'background:color-mix(in srgb,var(--bad) 14%,var(--card));border:1px solid var(--badln);color:var(--bad)';
  const r = mk('div', 'row'); r.append(mk('b', '', '⚠️ Terputus: ' + down.map((x) => x.label + (x.phone ? ' (' + x.phone + ')' : '') + ' – ' + x.status).join(', ')), mk('span', 'sp'));
  if (view !== 'peranti') r.append(btn('Sambung semula →', 'sm', () => go('peranti')));
  b.append(r, mk('div', 'mut', 'AI dan inbox tidak berfungsi untuk nombor ini. Jika status SCAN_QR_CODE, scan QR semula di Peranti.'));
  m.prepend(b);
}

// ---------- Dashboard ----------
async function vDashboard(m) {
  await loadSessions();
  const { data: d, error } = await client.rpc('wa_dashboard'); if (error) throw error;
  m.append(head('Selamat kembali, ' + ((me.full_name || '').split(' ')[0] || '') + '!', 'Semua yang berlaku hari ini, di semua nombor WhatsApp.', btn('Buka Inbox', 'pri', () => go('inbox')), isOwner && btn('Cipta Kempen', '', () => go('blaster'))));
  const st = (n, l, y, box) => { const s = mk('div', 'stat' + (box ? ' box' : '')); s.append(mk('b', '', String(n ?? 0)), mk('span', '', l)); if (y != null) s.append(mk('small', '', 'daripada ' + y + ' semalam')); return s; };
  const c = mk('div', 'card'), t = mk('div', 'row'); t.append(mk('b', '', 'Inbox hari ini'), mk('span', 'mut', 'semua nombor · semalam sebagai perbandingan'), mk('span', 'sp'), btn('Buka inbox →', 'sm', () => go('inbox')));
  const g = mk('div', 'grid'); g.style.marginTop = '12px';
  g.append(st(d.leads_today, 'Lead baharu', d.leads_yday), st(d.conv_today, 'Perbualan bermula', d.conv_yday), st(d.handled_today, 'Chat dikendalikan', d.handled_yday), st(d.needs_reply, 'Perlu balas'), st(d.followups_due, 'Follow-up tertunggak'));
  c.append(t, g); m.append(c);
  const row = mk('div', 'grid'); row.style.gridTemplateColumns = 'repeat(auto-fit,minmax(300px,1fr))';
  const c2 = mk('div', 'card'); c2.append(mk('b', '', 'Lead baharu, 14 hari'));
  const bars = mk('div', 'bars'), daily = d.daily || [], max = Math.max(1, ...daily.map((x) => x.n));
  for (const x of daily) { const b = mk('div'); b.style.height = (x.n / max * 100) + '%'; b.title = x.d + ': ' + x.n; b.append(mk('span', '', x.n ? String(x.n) : '')); bars.append(b); }
  const lab = mk('div', 'row'); lab.style.justifyContent = 'space-between'; lab.append(mk('span', 'mut', daily[0]?.d || ''), mk('span', 'mut', daily.at(-1)?.d || ''));
  c2.append(bars, lab);
  const c3 = mk('div', 'card'), online = sessions.filter((s) => s.status === 'WORKING').length;
  const h3 = mk('div', 'row'); h3.append(mk('b', '', 'Saluran'), mk('span', 'sp'), mk('span', 'pill ok', online + ' online'));
  c3.append(h3);
  for (const s of sessions) { const r = mk('div', 'row'); r.style.cssText = 'justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--ln)'; const [tx, cls] = STATUS[s.status] || [s.status, '']; r.append(mk('span', '', '📱 ' + s.label), mk('span', 'pill ' + cls, tx)); c3.append(r); }
  const mg = btn('Urus peranti →', 'sm', () => go('peranti')); mg.style.marginTop = '10px'; c3.append(mg);
  row.append(c2, c3); m.append(row);
  const c4 = mk('div', 'card'); c4.append(mk('b', '', 'Impak pipeline'), mk('p', 'mut', `${d.contacts} kontak · ${d.eligible} pernah mesej kedai · hari ini ${d.in_today} mesej masuk, ${d.out_today} keluar`));
  const g4 = mk('div', 'grid'); for (const [k, n] of STAGES) g4.append(st(d.stages?.[k] || 0, n, null, true));
  const pb = btn('Buka pipeline →', 'sm', () => go('pipeline')); pb.style.marginTop = '12px';
  c4.append(g4, pb); m.append(c4);
}

// ---------- Inbox ----------
let ixFilter = 'all', ixSel = null, ixSess = (() => { try { return sessionStorage.getItem('wa_sess') || ''; } catch (_) { return ''; } })();
async function vInbox(m) {
  await Promise.all([loadSessions(), loadTemplates()]);
  if (!staff.length) { const { data } = await client.from('profiles').select('id,full_name').eq('enabled', true); staff = data || []; }
  const box = mk('div', 'inbox'); box.id = 'ix';
  const il = mk('div', 'il'), top = mk('div', 'top');
  const t1 = mk('div', 'row'); t1.append(mk('b', '', 'Inbox'), mk('span', 'sp'));
  const ss = sessSelect(true); ss.value = ixSess; ss.onchange = () => { ixSess = ss.value; try { sessionStorage.setItem('wa_sess', ixSess); } catch (_) { /* */ } loadList(); }; t1.append(ss);
  const q = mk('input'); q.id = 'ix-q'; q.placeholder = 'Cari perbualan'; let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(loadList, 250); };
  const chips = mk('div', 'chips'); chips.id = 'ix-chips';
  for (const [k, t] of [['all', 'Semua'], ['reply', 'Perlu balas'], ['follow', 'Follow-up'], ['unread', 'Belum baca']]) {
    const b = mk('button', 'chip' + (k === ixFilter ? ' on' : ''), t); b.dataset.k = k;
    b.onclick = () => { ixFilter = k; for (const x of chips.children) x.classList.toggle('on', x.dataset.k === k); loadList(); }; chips.append(b);
  }
  top.append(t1, q, chips);
  const list = mk('div', 'list'); list.id = 'ix-list';
  const foot = mk('div', 'row'); foot.style.cssText = 'padding:9px 12px;border-top:1px solid var(--ln)';
  foot.append(mk('span', 'mut', sessions.filter((s) => s.status === 'WORKING').length + ' nombor bersambung'), mk('span', 'sp'), btn('Sync ⟳', 'sm', async () => { await syncAll(); loadList(); }));
  il.append(top, list, foot);
  const ir = mk('div', 'ir'); ir.id = 'ix-r'; ir.append(mk('div', 'empty', 'Pilih perbualan untuk lihat mesej'));
  box.append(il, ir); m.append(box);
  await loadList();
  if (ixSel) openChat(ixSel.id);
  timer = setInterval(() => { loadList(); if (ixSel) openChat(ixSel.id, true); }, 30000);
}
async function loadList() {
  const list = $('ix-list'); if (!list) return;
  let qy = client.from('wa_contacts').select('*').not('last_msg_at', 'is', null);
  if (ixSess) qy = qy.eq('session', ixSess);
  const term = ($('ix-q')?.value || '').trim().replace(/[%,()]/g, '');
  if (term) qy = qy.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
  if (ixFilter === 'reply') qy = qy.eq('last_dir', 'in').eq('opted_out', false);
  if (ixFilter === 'follow') qy = qy.not('follow_up_at', 'is', null).order('follow_up_at');
  if (ixFilter === 'unread') qy = qy.gt('unread', 0);
  const [{ data }, { count: nr }] = await Promise.all([
    qy.order('last_msg_at', { ascending: false }).limit(150),
    client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('last_dir', 'in').eq('opted_out', false),
  ]);
  const chip = $('ix-chips')?.querySelector('[data-k=reply]'); if (chip) chip.textContent = 'Perlu balas ' + (nr || 0);
  list.replaceChildren();
  for (const c of data || []) {
    const d = mk('div', 'ct' + (ixSel?.id === c.id ? ' on' : ''));
    const mid = mk('div'); mid.style.minWidth = '0';
    mid.append(mk('div', 'nm', c.name || c.phone || c.chat_id), mk('div', 'pv', (c.last_dir === 'out' ? 'Anda: ' : '') + (c.last_preview || '')));
    const meta = mk('div', 'mut'); meta.style.fontSize = '12px'; meta.textContent = '📱 ' + sessLabel(c.session) + (c.stage && c.stage !== 'baru' ? ' · ' + stageName(c.stage) : '') + (c.ad_id ? ' · dari iklan' : ''); mid.append(meta);
    const tags = mk('div', 'row'); tags.style.cssText = 'gap:4px;margin-top:3px';
    if (c.last_dir === 'in' && !c.opted_out) tags.append(mk('span', 'pill bad', 'Perlu balas · ' + ago(c.last_in_at || c.last_msg_at)));
    if (c.ai_temp && TEMP[c.ai_temp]) tags.append(mk('span', 'pill ' + TEMP[c.ai_temp][1], TEMP[c.ai_temp][0]));
    if ((c.tags || []).includes('perlu-staff')) tags.append(mk('span', 'pill y', '🙋 Perlu staff'));
    if (c.follow_up_at) tags.append(mk('span', 'pill ' + (new Date(c.follow_up_at) <= new Date() ? 'warn' : ''), 'Follow-up ' + fmt(c.follow_up_at)));
    if (tags.childNodes.length) mid.append(tags);
    const r = mk('div', 'tm', fmtT(c.last_msg_at)); if (c.unread) { r.append(mk('br'), mk('span', 'un', String(c.unread))); }
    d.append(mk('div', 'av', initials(c.name || c.phone)), mid, r); d.onclick = () => openChat(c.id); list.append(d);
  }
  if (!data?.length) { const e = mk('p', 'mut', 'Tiada perbualan.'); e.style.padding = '12px'; list.append(e); }
  updateBadge();
}
async function openChat(id, quiet) {
  const { data: c } = await client.from('wa_contacts').select('*').eq('id', id).maybeSingle(); if (!c || view !== 'inbox') return;
  const same = ixSel?.id === id && $('ix-th');
  const wasOpen = $('ix')?.classList.contains('open') && ixSel?.id === id;
  ixSel = c; $('ix')?.classList.add('open'); ST.set('chat', id);
  if (!quiet && !wasOpen && !openChat.fromPop) history.pushState({ v: 'inbox', c: id }, '', navUrl('inbox', id));
  if (!same) buildChat(c);
  const { data: msgs } = await client.from('wa_messages').select('*').eq('session', c.session).eq('chat_id', c.chat_id).order('created_at', { ascending: false }).limit(80);
  const th = $('ix-th'); if (!th) return;
  const atBottom = !same || th.scrollHeight - th.scrollTop - th.clientHeight < 80;
  th.replaceChildren();
  for (const x of (msgs || []).reverse()) { const e = mk('div', 'm ' + x.direction, x.body || '(media)'); e.append(mk('small', '', fmt(x.created_at) + (x.auto === 'reply' ? ' · auto-reply' : x.auto === 'campaign' ? ' · kempen' : x.auto === 'ai' ? ' · 🤖 AI' : ''))); th.append(e); }
  if (!msgs?.length) th.append(mk('p', 'mut', 'Belum ada mesej disimpan. Tekan Sync untuk tarik sejarah chat.'));
  if (atBottom) th.scrollTop = th.scrollHeight;
  if (c.unread) await client.from('wa_contacts').update({ unread: 0 }).eq('id', c.id);
  if (!quiet) loadList();
}
function closeChat() { $('ix')?.classList.remove('open'); ixSel = null; ST.set('chat', null); }
window.addEventListener('popstate', async (e) => {
  const st = e.state || { v: new URLSearchParams(location.search).get('v') || 'dashboard' };
  const v = VIEWS[st.v] ? st.v : 'dashboard';
  if (v !== view || !$('main').firstChild) await go(v, true);
  if (v === 'inbox') { if (st.c) { openChat.fromPop = true; try { await openChat(st.c, true); } finally { openChat.fromPop = false; } } else closeChat(); }
});
function buildChat(c) {
  const ir = $('ix-r'); ir.replaceChildren();
  const hd = mk('div', 'hd'), r1 = mk('div', 'row');
  const back = mk('button', 'btn sm back', '←'); back.onclick = () => { if (history.state?.c) history.back(); else closeChat(); };
  const nm = mk('div'); nm.style.minWidth = '0'; nm.append(mk('b', '', c.name || c.phone), mk('div', 'mut', (c.phone || '') + ' · 📱 ' + sessLabel(c.session) + (c.opted_out ? ' · berhenti langganan' : '') + (c.ad_title || c.ad_id ? ' · iklan: ' + (c.ad_title || c.ad_id) : '')));
  r1.append(back, mk('div', 'av', initials(c.name || c.phone)), nm);
  const r2 = mk('div', 'row');
  const st = mk('select'); st.title = 'Peringkat pipeline'; for (const [k, t] of STAGES) { const o = mk('option', '', t); o.value = k; st.append(o); } st.value = c.stage || 'baru';
  st.onchange = guard(async () => { const { error } = await client.from('wa_contacts').update({ stage: st.value }).eq('id', c.id); if (error) throw error; loadList(); });
  const fu = mk('input'); fu.type = 'datetime-local'; fu.title = 'Tarikh follow-up'; if (c.follow_up_at) fu.value = toLocalInput(c.follow_up_at);
  const saveFu = async (v) => { const { error } = await client.from('wa_contacts').update({ follow_up_at: v }).eq('id', c.id); if (error) throw error; loadList(); };
  fu.onchange = guard(() => saveFu(fu.value ? new Date(fu.value).toISOString() : null));
  const fuDone = btn('✓ Follow-up selesai', 'sm', async () => {
    fu.value = ''; await saveFu(null);
    if (!['booking', 'beli'].includes(c.stage)) { // selepas follow-up, AI sambung jawab balasan pelanggan
      const t = (c.tags || []).filter((x) => x !== 'perlu-staff');
      const { error } = await client.from('wa_contacts').update({ ai_paused_until: null, tags: t }).eq('id', c.id); if (error) throw error;
      buildChat({ ...c, follow_up_at: null, ai_paused_until: null, tags: t }); openChat(c.id, true);
    }
  });
  const as = mk('select'); as.title = 'Assign kepada staff';
  for (const p of [{ id: '', full_name: '— tiada assign —' }, ...staff]) { const o = mk('option', '', p.full_name || 'Staff'); o.value = p.id; as.append(o); }
  as.value = c.assigned_to || ''; as.onchange = guard(async () => { await client.from('wa_contacts').update({ assigned_to: as.value || null }).eq('id', c.id); });
  r2.append(mk('span', 'mut', 'Peringkat'), st, mk('span', 'mut', 'Follow-up'), fu, fuDone, as);
  const r3 = mk('div', 'row'), tags = mk('input'); tags.value = (c.tags || []).join(', '); tags.placeholder = 'tag, dipisah koma'; tags.style.flex = '1';
  r3.append(tags, btn('Simpan tag', 'sm', async () => {
    const t = [...new Set(tags.value.split(',').map((x) => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 12);
    const { error } = await client.from('wa_contacts').update({ tags: t }).eq('id', c.id); if (error) throw error; loadList();
  }));
  if (c.phone) client.from('tiktok_leads').select('id,status').eq('phone', c.phone).limit(1).then(({ data }) => {
    if (!data?.length) return; const L = { new: 'Baharu', contacted: 'Dihubungi', interested: 'Berminat', closed: 'Selesai', not_interested: 'Tidak berminat' };
    const a = mk('a', 'btn sm', 'TikTok Lead: ' + (L[data[0].status] || data[0].status)); a.href = '/tiktok-leads.html'; r3.append(a);
  });
  const r5 = mk('div', 'row'), aiPill = mk('span', 'pill', '🤖 …');
  client.rpc('wa_ai_on').then(({ data: on }) => {
    if (!on) { aiPill.className = 'pill bad'; aiPill.textContent = '🤖 AI chatbot DIMATIKAN – hidupkan di Tetapan'; }
    else if (aiPaused(c)) { aiPill.className = 'pill warn'; aiPill.textContent = '🤖 AI dijeda untuk chat ini hingga ' + fmt(c.ai_paused_until); }
    else { aiPill.className = 'pill ok'; aiPill.textContent = '🤖 AI aktif untuk chat ini'; }
  });
  r5.append(aiPill);
  if (c.ai_temp && TEMP[c.ai_temp]) r5.append(mk('span', 'pill ' + TEMP[c.ai_temp][1], TEMP[c.ai_temp][0]));
  r5.append(mk('span', 'sp'), aiPaused(c)
    ? btn('Sambung AI', 'sm', async () => { const t = (c.tags || []).filter((x) => x !== 'perlu-staff'); const { error } = await client.from('wa_contacts').update({ ai_paused_until: null, tags: t }).eq('id', c.id); if (error) throw error; buildChat({ ...c, ai_paused_until: null, tags: t }); openChat(c.id, true); })
    : btn('Jeda AI', 'sm', async () => { const u = new Date(Date.now() + 24 * 3600e3).toISOString(); const { error } = await client.from('wa_contacts').update({ ai_paused_until: u }).eq('id', c.id); if (error) throw error; buildChat({ ...c, ai_paused_until: u }); openChat(c.id, true); }));
  hd.append(r1, r2, r3, r5);
  if (c.ai_note) { const n = mk('div', 'mut', '📝 ' + c.ai_note); n.style.fontSize = '12px'; hd.append(n); }
  const th = mk('div', 'thread'); th.id = 'ix-th';
  const comp = mk('div', 'comp'), ta = mk('textarea'); ta.id = 'ix-ta'; ta.rows = 2; ta.placeholder = 'Taip balasan… (Enter = hantar, Shift+Enter = baris baharu)';
  const tp = mk('select'); const o0 = mk('option', '', 'Templat mesej'); o0.value = ''; tp.append(o0);
  for (const t of templates) { const o = mk('option', '', t.name); o.value = t.id; tp.append(o); }
  tp.onchange = () => { const t = templates.find((x) => x.id === tp.value); if (t) insertAt(ta, fillJs(t.body, c.name)); tp.value = ''; };
  const send = mk('button', 'btn pri', 'Hantar');
  send.onclick = guard(async () => {
    if (!ta.value.trim() || send.disabled) return; send.disabled = true;
    try { await api('reply', { session: c.session, chat_id: c.chat_id, text: ta.value }); ta.value = ''; const { data: c2 } = await client.from('wa_contacts').select('*').eq('id', c.id).maybeSingle(); if (c2) buildChat(c2); await openChat(c.id, true); } finally { send.disabled = false; ta.focus(); }
  });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send.click(); } });
  const r4 = mk('div', 'row'); r4.append(tp, mk('span', 'sp'), send);
  comp.append(ta, r4); ir.append(hd, th, comp);
}

// ---------- Pipeline ----------
async function vPipeline(m) {
  await loadSessions();
  m.append(head('Pipeline', 'Gerakkan pelanggan ikut peringkat jualan. Seret kad atau tukar peringkat; tekan kad untuk buka chat.'));
  const { data } = await client.from('wa_contacts').select('id,name,phone,stage,last_preview,last_msg_at,session,ad_id').not('last_in_at', 'is', null).order('last_msg_at', { ascending: false }).limit(800);
  const board = mk('div', 'board');
  const move = async (id, k) => { const { error } = await client.from('wa_contacts').update({ stage: k }).eq('id', id); if (error) throw error; go('pipeline'); };
  for (const [k, t] of STAGES) {
    const items = (data || []).filter((c) => (c.stage || 'baru') === k);
    const col = mk('div', 'col'), h = mk('h3'); h.append(mk('span', '', t), mk('span', 'mut', String(items.length))); col.append(h);
    col.ondragover = (e) => e.preventDefault();
    col.ondrop = guard(async (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) await move(id, k); });
    for (const c of items.slice(0, 60)) {
      const p = mk('div', 'pc'); p.draggable = true; p.ondragstart = (e) => e.dataTransfer.setData('text/plain', c.id);
      p.append(mk('b', '', c.name || c.phone), mk('span', '', c.last_preview || ''), mk('span', '', fmt(c.last_msg_at) + (c.ad_id ? ' · iklan' : '')));
      const mv = mk('select'); mv.style.cssText = 'padding:3px 6px;font-size:12px';
      for (const [k2, t2] of STAGES) { const o = mk('option', '', t2); o.value = k2; mv.append(o); } mv.value = k;
      mv.onclick = (e) => e.stopPropagation(); mv.onchange = guard(() => move(c.id, mv.value));
      p.append(mv); p.onclick = () => { ixSel = { id: c.id }; go('inbox'); }; col.append(p);
    }
    if (items.length > 60) col.append(mk('p', 'mut', '+' + (items.length - 60) + ' lagi (guna Inbox untuk cari)'));
    board.append(col);
  }
  m.append(board);
}

// ---------- Message Blaster ----------
async function vBlaster(m) {
  await Promise.all([loadSessions(), loadTemplates()]);
  if (!isOwner) { m.append(head('Message Blaster', 'Hanya owner boleh hantar blast.')); return; }
  const w = mk('div', 'blast'), h = mk('h1', '', 'Hai ' + (me.full_name || '') + ','); h.append(mk('em', '', 'sedia untuk capai lebih ramai pelanggan?'));
  w.append(h, mk('p', 'sub', 'Taip mesej, pilih penerima, dan sistem hantar berperingkat (batch + rehat) dalam waktu operasi sahaja.'));
  const ses = sessSelect(false, true); const sr = mk('div', 'row'); sr.style.cssText = 'justify-content:flex-end;margin-top:18px'; sr.append(mk('span', 'mut', 'Hantar dari'), ses);
  const box = mk('div', 'box'), ta = mk('textarea'); ta.placeholder = 'Taip mesej WhatsApp di sini… Guna {nama} untuk nama pelanggan dan {Hai|Salam} untuk variasi rawak.';
  const bar = mk('div', 'bar'), out = mk('div'); out.style.cssText = 'text-align:left;margin-top:14px';
  bar.append(mk('span', 'mut', 'Enter = baris baharu'), mk('span', 'sp'),
    btn('👁 Pratonton', '', () => { if (!ta.value.trim()) throw new Error('Taip mesej dahulu.'); out.replaceChildren(); const c = mk('div', 'card'); c.append(mk('b', '', 'Contoh 3 variasi (nama contoh: Ali)')); for (let i = 0; i < 3; i++) { const p = mk('div', 'm out', fillJs(ta.value, 'Ali')); p.style.cssText = 'margin:8px 0 0 auto;max-width:90%'; c.append(p); } out.append(c); }),
    btn('Seterusnya: Pilih penerima →', 'pri', () => { if (!ta.value.trim()) throw new Error('Taip mesej dahulu.'); return step2(); }));
  box.append(ta, bar);
  const tools = mk('div', 'row'); tools.style.cssText = 'justify-content:center;margin-top:14px';
  const tsel = mk('select'); const t0 = mk('option', '', '📄 Templat mesej'); t0.value = ''; tsel.append(t0);
  for (const t of templates) { const o = mk('option', '', t.name); o.value = t.id; tsel.append(o); }
  tsel.onchange = () => { const t = templates.find((x) => x.id === tsel.value); if (t) ta.value = t.body; tsel.value = ''; };
  tools.append(btn('# Masukkan {nama}', '', () => insertAt(ta, '{nama}')), btn('⇄ Spintext', '', () => insertAt(ta, '{Hai|Salam|Assalamualaikum}')), tsel);
  w.append(sr, box, tools, out); m.append(w);

  async function step2() {
    out.replaceChildren(); const c = mk('div', 'card'); c.append(mk('b', '', 'Penerima'));
    c.append(mk('p', 'mut', 'Hanya kontak yang pernah mesej nombor ini dan belum taip STOP. Kontak import yang belum pernah mesej tidak termasuk, untuk elak nombor kena ban.'));
    const tg = mk('select'), sg = mk('select'), cnt = mk('b', 'pill y');
    const { data: tagRows } = await client.from('wa_contacts').select('tags').eq('session', ses.value).not('last_in_at', 'is', null).limit(5000);
    const tagList = [...new Set((tagRows || []).flatMap((x) => x.tags || []))].sort();
    for (const [v, t] of [['', 'Semua tag'], ...tagList.map((x) => [x, '#' + x])]) { const o = mk('option', '', t); o.value = v; tg.append(o); }
    for (const [v, t] of [['', 'Semua peringkat'], ...STAGES]) { const o = mk('option', '', t); o.value = v; sg.append(o); }
    const name = mk('input'); name.value = 'Blast ' + new Date().toLocaleString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    const num = (v, w2) => { const i = mk('input'); i.type = 'number'; i.value = v; i.style.width = w2 || '80px'; return i; };
    const bs = num(5), rs = num(30), g1 = num(5), g2 = num(15);
    const count = async () => {
      let q = client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('session', ses.value).eq('opted_out', false).not('last_in_at', 'is', null);
      if (tg.value) q = q.contains('tags', [tg.value]); if (sg.value) q = q.eq('stage', sg.value);
      const { count: n } = await q; cnt.textContent = (n || 0) + ' penerima layak'; return n || 0;
    };
    tg.onchange = sg.onchange = count; await count();
    const r1 = mk('div', 'row'); r1.append(mk('span', 'mut', 'Nama'), name);
    const r2 = mk('div', 'row'); r2.style.marginTop = '10px'; r2.append(tg, sg, cnt);
    const r3 = mk('div', 'row'); r3.style.marginTop = '10px'; r3.append(bs, mk('span', 'mut', 'mesej, rehat'), rs, mk('span', 'mut', 'minit · jarak'), g1, mk('span', 'mut', '–'), g2, mk('span', 'mut', 'minit'));
    const sendB = btn('➤ Hantar blast', 'pri', async () => {
      const n = await count(); if (!n) throw new Error('Tiada penerima layak.');
      if (!confirm(`Hantar kepada ${n} penerima melalui ${sessLabel(ses.value)}?\n\nContoh:\n${fillJs(ta.value, 'Ali')}\n\nHantaran: ${bs.value} mesej, rehat ${rs.value} minit, jarak ${g1.value}–${g2.value} minit, dalam waktu operasi.`)) return;
      const { data: k, error } = await client.from('wa_campaigns').insert({ name: name.value.trim() || 'Blast', session: ses.value, templates: [ta.value.trim()], batch_size: +bs.value, rest_min: +rs.value, gap_min: +g1.value, gap_max: Math.max(+g1.value, +g2.value), created_by: me.id, tag: tg.value || null, stage: sg.value || null }).select('id').single();
      if (error) throw error;
      const j = await api('campaign_start', { campaign_id: k.id }); alert(j.recipients + ' penerima dijadualkan. Pantau di menu Kempen.'); go('kempen');
    });
    sendB.style.marginTop = '14px';
    c.append(r1, r2, r3, sendB); out.append(c); c.scrollIntoView({ behavior: 'smooth' });
  }
}

// ---------- Follow-up AI ----------
async function vFollowup(m) {
  await loadSessions();
  m.append(head('Follow-up AI', 'AI baca chat lama setiap pelanggan dan tulis mesej susulan khas untuk dia. Pratonton dahulu, kemudian hantar berperingkat.'));
  if (!isOwner) { m.append(mk('p', 'mut', 'Hanya owner.')); return; }
  await autoFollowupCard(m);
  m.append(mk('h3', '', 'Follow-up manual (sekali jalan)'));
  const c = mk('div', 'card'), ses = sessSelect(false, true), days = mk('input'), goal = mk('textarea'), cnt = mk('b', 'pill y'), out = mk('div');
  days.type = 'number'; days.value = 3; days.style.width = '70px';
  goal.rows = 2; goal.placeholder = 'Tujuan follow-up (pilihan). Cth: promosi hujung minggu deposit RM0, stok Axia baru masuk, ajak datang test drive.';
  const boxes = {}; const st = mk('div', 'row');
  for (const [k, t] of STAGES.slice(0, 4)) { const l = mk('label', 'mut'), b = mk('input'); b.type = 'checkbox'; b.checked = k !== 'booking'; boxes[k] = b; l.append(b, ' ' + t); st.append(l); b.onchange = () => count(); }
  const stages = () => Object.keys(boxes).filter((k) => boxes[k].checked);
  const count = async () => {
    const since = new Date(Date.now() - (+days.value || 0) * 864e5).toISOString();
    const { count: n } = await client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('session', ses.value).eq('opted_out', false).not('last_in_at', 'is', null).in('stage', stages().length ? stages() : ['baru', 'berminat', 'nego', 'booking']).lt('last_msg_at', since);
    cnt.textContent = (n || 0) + ' pelanggan sasaran'; return n || 0;
  };
  ses.onchange = days.oninput = count;
  const r1 = mk('div', 'row'); r1.append(mk('span', 'mut', 'Nombor'), ses, mk('span', 'mut', 'Senyap sekurang-kurangnya'), days, mk('span', 'mut', 'hari'), cnt);
  const r2 = mk('div', 'row'); r2.style.margin = '10px 0'; r2.append(mk('span', 'mut', 'Peringkat:'), st);
  const num = (v) => { const i = mk('input'); i.type = 'number'; i.value = v; i.style.width = '70px'; return i; };
  const bs = num(5), rs = num(30), g1 = num(5), g2 = num(15);
  const r3 = mk('div', 'row'); r3.style.marginTop = '10px'; r3.append(bs, mk('span', 'mut', 'mesej, rehat'), rs, mk('span', 'mut', 'minit · jarak'), g1, mk('span', 'mut', '–'), g2, mk('span', 'mut', 'minit · waktu operasi sahaja'));
  const startB = btn('➤ Mula follow-up', 'pri', async () => {
    const n = await count(); if (!n) throw new Error('Tiada pelanggan sasaran.');
    if (!confirm(`Mulakan Follow-up AI kepada ${n} pelanggan melalui ${sessLabel(ses.value)}?\n\nAI tulis mesej berbeza untuk setiap orang dan langkau pelanggan yang tidak sesuai. Hantaran: ${bs.value} mesej, rehat ${rs.value} minit, jarak ${g1.value}–${g2.value} minit, dalam waktu operasi.`)) return;
    const { data: k, error } = await client.from('wa_campaigns').insert({ name: 'Follow-up AI ' + new Date().toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short' }), session: ses.value, templates: ['(AI)'], mode: 'ai', ai_goal: goal.value.trim() || null, silent_days: +days.value || 0, stages: stages(), batch_size: +bs.value, rest_min: +rs.value, gap_min: +g1.value, gap_max: Math.max(+g1.value, +g2.value), created_by: me.id }).select('id').single();
    if (error) throw error;
    const j = await api('campaign_start', { campaign_id: k.id }); alert(j.recipients + ' pelanggan dijadualkan. Pantau di menu Kempen.'); go('kempen');
  });
  startB.disabled = true;
  const prevB = btn('👁 Pratonton 5 draf AI', '', async () => {
    prevB.disabled = true; out.replaceChildren(mk('p', 'mut', 'AI sedang menulis draf… (10–30 saat)'));
    try {
      const j = await api('followup_preview', { session: ses.value, stages: stages(), silent_days: +days.value || 0, goal: goal.value.trim() });
      out.replaceChildren();
      for (const d of j.drafts || []) {
        const x = mk('div', 'card'); x.style.background = 'var(--card2)';
        const h = mk('div', 'row'); h.append(mk('b', '', d.name || ''), mk('span', 'mut', (d.phone || '') + ' · ' + stageName(d.stage)), mk('span', 'sp'), mk('span', 'pill ' + (d.skip ? 'warn' : 'ok'), d.skip ? 'Dilangkau' : 'Akan dihantar'));
        x.append(h);
        if (d.skip) x.append(mk('p', 'mut', 'Sebab: ' + (d.reason || '-'))); else { const b = mk('div', 'm out', d.message); b.style.cssText = 'margin:8px 0 0 auto;max-width:90%'; x.append(b); }
        out.append(x);
      }
      if (!j.drafts?.length) out.append(mk('p', 'mut', 'Tiada pelanggan sasaran.'));
      else { out.append(mk('p', 'mut', 'Ini contoh sahaja; setiap pelanggan akan dapat mesej berbeza ditulis semasa dihantar. Jika berpuas hati, tekan Mula follow-up.')); startB.disabled = false; }
    } finally { prevB.disabled = false; }
  });
  const r4 = mk('div', 'row'); r4.style.marginTop = '12px'; r4.append(prevB, startB);
  c.append(r1, r2, goal, r3, r4); m.append(c, out);
  await count();
}

// V226: Follow-up automatik harian – sistem cipta kempen Follow-up AI sendiri setiap hari untuk pelanggan yang senyap
async function autoFollowupCard(m) {
  const c = mk('div', 'card'), ses = sessSelect(false, true), info = mk('div', 'mut'), cnt = mk('b', 'pill y');
  const num = (v, w = 70) => { const i = mk('input'); i.type = 'number'; i.value = v; i.style.width = w + 'px'; return i; };
  const on = mk('input'); on.type = 'checkbox';
  const onL = mk('label', 'row'); onL.style.cssText = 'gap:8px;font-weight:600'; onL.append(on, 'Hidupkan follow-up automatik');
  const days = num(3), max = num(30), hour = mk('select'), gap = num(7), tries = num(2), goal = mk('textarea');
  for (let h = 9; h <= 16; h++) { const o = mk('option', '', (h > 12 ? h - 12 : h) + (h < 12 ? ' pagi' : h === 12 ? ' tengah hari' : ' petang')); o.value = h; hour.append(o); }
  goal.rows = 2; goal.placeholder = 'Tujuan follow-up (pilihan). Cth: stok Axia baru masuk, ajak datang test drive.';
  const boxes = {}, st = mk('div', 'row');
  for (const [k, t] of STAGES.slice(0, 4)) { const l = mk('label', 'mut'), b = mk('input'); b.type = 'checkbox'; boxes[k] = b; l.append(b, ' ' + t); st.append(l); }
  const load = async () => {
    const { data: a } = await client.from('wa_auto_followup').select('*').eq('session', ses.value).maybeSingle();
    const x = a || { enabled: false, stages: ['berminat', 'nego', 'booking'], silent_days: 3, daily_max: 30, run_hour: 10, gap_days: 7, max_tries: 2, goal: '' };
    on.checked = !!x.enabled; days.value = x.silent_days; max.value = x.daily_max; hour.value = x.run_hour; gap.value = x.gap_days; tries.value = x.max_tries; goal.value = x.goal || '';
    for (const k in boxes) boxes[k].checked = (x.stages || []).includes(k);
    info.textContent = x.last_run ? `Jalan terakhir: ${new Date(x.last_run).toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short' })} · ${x.last_count ?? 0} pelanggan dijadualkan` : 'Belum pernah dijalankan.';
    const { data: n } = await client.rpc('wa_auto_followup_count', { p_session: ses.value });
    cnt.textContent = a ? (n ?? 0) + ' pelanggan layak sekarang' : 'Simpan tetapan dahulu';
  };
  { // V227: pilih nombor yang sudah ada tetapan (yang hidup dahulu), bukan nombor pertama dalam senarai
    const { data: all } = await client.from('wa_auto_followup').select('session,enabled');
    const pick = (all || []).find((x) => x.enabled) || (all || [])[0];
    if (pick && [...ses.options].some((o) => o.value === pick.session)) ses.value = pick.session;
  }
  ses.onchange = guard(load);
  const save = btn('💾 Simpan tetapan', 'pri', async () => {
    const stages = Object.keys(boxes).filter((k) => boxes[k].checked);
    if (!stages.length) throw new Error('Pilih sekurang-kurangnya satu peringkat.');
    const row = { session: ses.value, enabled: on.checked, stages, silent_days: Math.min(60, Math.max(1, +days.value || 3)), daily_max: Math.min(200, Math.max(1, +max.value || 30)), run_hour: +hour.value, gap_days: Math.min(60, Math.max(1, +gap.value || 7)), max_tries: Math.min(5, Math.max(1, +tries.value || 2)), goal: goal.value.trim() || null, updated_at: new Date().toISOString(), updated_by: me?.id || null };
    const { error } = await client.from('wa_auto_followup').upsert(row, { onConflict: 'session' }); if (error) throw error;
    await load(); alert(on.checked ? `Follow-up automatik HIDUP. Setiap hari (kecuali Jumaat) jam ${hour.selectedOptions[0].textContent}, sehingga ${row.daily_max} pelanggan.` : 'Tetapan disimpan. Follow-up automatik DIMATIKAN.');
  });
  const r = (...x) => { const d = mk('div', 'row'); d.style.margin = '8px 0'; d.append(...x); return d; };
  c.append(r(onL, mk('span', 'sp'), cnt),
    mk('p', 'mut', 'Setiap hari sistem pilih pelanggan yang senyap selepas kedai membalas, kemudian AI tulis mesej susulan khas untuk setiap orang (langkau yang tidak sesuai). Hantar berperingkat dalam waktu operasi. Jika pelanggan balas, AI terus sambung.'),
    r(mk('span', 'mut', 'Nombor'), ses, mk('span', 'mut', 'Mula setiap hari jam'), hour),
    r(mk('span', 'mut', 'Peringkat:'), st),
    r(mk('span', 'mut', 'Senyap sekurang-kurangnya'), days, mk('span', 'mut', 'hari · maksimum'), max, mk('span', 'mut', 'pelanggan sehari')),
    r(mk('span', 'mut', 'Setiap pelanggan paling kerap sekali setiap'), gap, mk('span', 'mut', 'hari · berhenti selepas'), tries, mk('span', 'mut', 'follow-up tanpa balasan')),
    goal, r(save, mk('span', 'sp'), info));
  m.append(c);
  await load();
}

// ---------- Kempen ----------
async function vKempen(m) {
  m.append(head('Kempen', 'Semua blast dan kemajuannya. Kempen berhenti sendiri jika WAHA gagal.', isOwner && btn('+ Blast baharu', 'pri', () => go('blaster'))));
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const cnt = async (f) => { const { count } = await f(client.from('wa_messages').select('id', { count: 'exact', head: true }).gte('created_at', since)); return count || 0; };
  const [inn, out, camp, rep] = await Promise.all([cnt((q) => q.eq('direction', 'in')), cnt((q) => q.eq('direction', 'out')), cnt((q) => q.eq('auto', 'campaign')), cnt((q) => q.eq('auto', 'reply'))]);
  const sc = mk('div', 'card'), g = mk('div', 'grid');
  for (const [n, l] of [[inn, 'Diterima'], [out, 'Dihantar'], [camp, 'Mesej kempen'], [rep, 'Auto-reply']]) { const s = mk('div', 'stat'); s.append(mk('b', '', String(n)), mk('span', '', l), mk('small', '', '7 hari lepas')); g.append(s); }
  sc.append(g); m.append(sc);
  const { data } = await client.from('wa_campaigns').select('*').order('created_at', { ascending: false }).limit(40);
  if (!data?.length) m.append(mk('p', 'mut', 'Belum ada kempen.'));
  for (const k of data || []) {
    const { data: recs } = await client.from('wa_campaign_recipients').select('status,sent_at,wa_contacts(last_in_at)').eq('campaign_id', k.id);
    const n = (s) => (recs || []).filter((r) => r.status === s).length;
    const replied = (recs || []).filter((r) => r.status === 'sent' && r.wa_contacts?.last_in_at && r.wa_contacts.last_in_at > r.sent_at).length;
    const c = mk('div', 'card'), top = mk('div', 'row');
    const SC = { draft: ['Draf', ''], running: ['Berjalan', 'ok'], paused: ['Dijeda', 'warn'], done: ['Selesai', 'y'] };
    top.append(mk('b', '', k.name), mk('span', 'pill ' + (SC[k.status]?.[1] || ''), SC[k.status]?.[0] || k.status), mk('span', 'mut', '📱 ' + sessLabel(k.session) + (k.tag ? ' · #' + k.tag : '') + (k.stage ? ' · ' + stageName(k.stage) : '')));
    const g2 = mk('div', 'grid'); g2.style.marginTop = '10px';
    for (const [v, l] of [[n('sent'), 'Dihantar'], [replied, 'Dibalas'], [n('pending'), 'Menunggu'], [n('failed'), 'Gagal'], [n('skipped'), 'Dilangkau']]) { const s = mk('div', 'stat box'); s.append(mk('b', '', String(v)), mk('span', '', l)); g2.append(s); }
    if (k.mode === 'ai') top.append(mk('span', 'pill y', '🤖 Follow-up AI'));
    c.append(top, g2, mk('p', 'mut', k.mode === 'ai' ? 'Mesej ditulis AI untuk setiap pelanggan' + (k.ai_goal ? ' · tujuan: ' + k.ai_goal : '') : 'Contoh: ' + String(k.templates[0] || '').slice(0, 200)));
    if (k.rest_until && new Date(k.rest_until) > new Date()) c.append(mk('p', 'mut', '⏸ Rehat sehingga ' + fmt(k.rest_until)));
    if (isOwner) {
      const r = mk('div', 'row');
      if (k.status === 'draft') r.append(btn('Mula', 'pri', async () => { if (!confirm(`Mulakan "${k.name}"?`)) return; const j = await api('campaign_start', { campaign_id: k.id }); alert(j.recipients + ' penerima dijadualkan.'); go('kempen'); }));
      if (k.status === 'running') r.append(btn('Jeda', '', async () => { await client.from('wa_campaigns').update({ status: 'paused' }).eq('id', k.id); go('kempen'); }));
      if (k.status === 'paused') r.append(btn('Sambung', 'pri', async () => { await client.from('wa_campaigns').update({ status: 'running', next_at: null }).eq('id', k.id); go('kempen'); }));
      if (k.status !== 'running') r.append(btn('Padam', 'bad', async () => { if (confirm('Padam kempen ini?')) { await client.from('wa_campaigns').delete().eq('id', k.id); go('kempen'); } }));
      c.append(r);
    }
    m.append(c);
  }
}

// ---------- Leads ----------
async function fetchAllContacts(cols, filter) {
  const all = []; for (let i = 0; i < 50; i++) { let q = client.from('wa_contacts').select(cols).order('created_at').range(i * 1000, i * 1000 + 999); if (filter) q = filter(q); const { data, error } = await q; if (error) throw error; all.push(...(data || [])); if (!data || data.length < 1000) break; } return all;
}
async function vLeads(m) {
  await loadSessions();
  const file = mk('input'); file.type = 'file'; file.accept = '.csv,.txt,text/csv'; file.hidden = true;
  const sesUp = sessSelect(false);
  file.onchange = guard(async () => { const f = file.files?.[0]; if (!f) return; const n = await importText(await f.text(), sesUp.value); file.value = ''; alert(n); go('leads'); });
  const prog = mk('span', 'mut');
  m.append(head('Kumpulan Lead', 'Urus kontak ikut nombor, tag dan import.',
    isOwner && btn('⟳ Sync WhatsApp', '', async () => { await syncAll((t) => { prog.textContent = t; }); prog.textContent = 'Sync selesai.'; go('leads'); }),
    btn('⇩ Eksport semua', '', exportCsv),
    isOwner && btn('⇧ Muat naik CSV', 'pri', () => file.click())), file);
  if (isOwner) { const r = mk('div', 'row'); r.style.marginBottom = '12px'; r.append(mk('span', 'mut', 'Muat naik CSV ke nombor'), sesUp, prog); m.append(r); }
  const all = await fetchAllContacts('session,tags,source,last_in_at,opted_out,stage');
  const tagCount = {}; for (const c of all) for (const t of c.tags || []) tagCount[t] = (tagCount[t] || 0) + 1;
  const sc = mk('div', 'card'), g = mk('div', 'grid');
  for (const [n, l] of [[all.length, 'Jumlah kontak'], [all.filter((c) => c.last_in_at && !c.opted_out).length, 'Layak kempen'], [sessions.length, 'Kumpulan nombor'], [Object.keys(tagCount).length, 'Tag'], [all.filter((c) => c.source === 'import').length, 'Import CSV'], [all.filter((c) => c.opted_out).length, 'Berhenti langganan']]) { const s = mk('div', 'stat'); s.append(mk('b', '', String(n)), mk('span', '', l)); g.append(s); }
  sc.append(g); m.append(sc);
  const group = (icon, title, badge, sub, total, extra) => {
    const c = mk('div', 'card'), r = mk('div', 'row'); const t = mk('div'); t.style.minWidth = '0';
    const tr = mk('div', 'row'); tr.append(mk('b', '', title), ...badge.map(([x, cl]) => mk('span', 'pill ' + cl, x))); t.append(tr, mk('div', 'mut', sub));
    const n = mk('div'); n.style.textAlign = 'right'; n.append(mk('b', '', total.toLocaleString('ms-MY')), mk('div', 'mut', 'kontak'));
    r.append(mk('div', 'av', icon), t, mk('span', 'sp'), n); c.append(r); if (extra) c.append(extra); return c;
  };
  for (const s of sessions) {
    const mine = all.filter((c) => c.session === s.session);
    m.append(group('💬', s.label + (s.phone ? ' (' + s.phone + ')' : ''), [['Kontak WhatsApp', 'ok'], ['Auto-sync', 'y']], `${mine.filter((c) => c.last_in_at && !c.opted_out).length} layak kempen · ${mine.filter((c) => c.source === 'import').length} import`, mine.length));
  }
  for (const [t, n] of Object.entries(tagCount).sort((a, b) => b[1] - a[1])) {
    const ex = mk('div', 'row'); ex.style.marginTop = '8px';
    if (isOwner) ex.append(btn('Blast ke tag ini', 'sm', () => go('blaster')));
    m.append(group('#', '#' + t, [['Tag', '']], 'Dilabel dalam Inbox atau semasa import', n, ex));
  }
}
async function importText(text, sesi) {
  if (!sesi) throw new Error('Tambah nombor dahulu.');
  const rows = [], bad = [];
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim(); if (!t || /^nama|^name/i.test(t)) continue;
    const parts = t.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, ''));
    const numPart = parts.find((p) => p.replace(/\D/g, '').length >= 9) || '';
    const raw = numPart.replace(/\D/g, ''), name = parts.find((p) => p && p !== numPart && !/^\+?\d[\d\s-]+$/.test(p)) || '';
    const num = raw.startsWith('60') ? raw : raw.startsWith('0') ? '6' + raw : raw;
    if (/^601\d{8,9}$/.test(num)) rows.push({ session: sesi, chat_id: num + '@c.us', phone: '+' + num, name: name.slice(0, 80) || null, source: 'import', tags: ['import'] }); else bad.push(t);
  }
  if (!rows.length) throw new Error('Tiada nombor sah (format 01x…).');
  for (let i = 0; i < rows.length; i += 500) { const { error } = await client.from('wa_contacts').upsert(rows.slice(i, i + 500), { onConflict: 'session,chat_id', ignoreDuplicates: true }); if (error) throw error; }
  return `${rows.length} kontak diimport${bad.length ? `, ${bad.length} baris tidak sah dilangkau` : ''}. Kontak import tidak akan menerima blast sehingga mereka sendiri mesej kedai.`;
}
async function exportCsv() {
  await loadSessions();
  const all = await fetchAllContacts('name,phone,session,tags,stage,last_in_at,last_msg_at,opted_out,ad_id,ad_title');
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [['nama', 'telefon', 'nombor_kedai', 'tag', 'peringkat', 'mesej_masuk_terakhir', 'mesej_terakhir', 'berhenti', 'iklan'].join(',')];
  for (const c of all) lines.push([c.name, c.phone, sessLabel(c.session), (c.tags || []).join(' '), stageName(c.stage), c.last_in_at, c.last_msg_at, c.opted_out ? 'ya' : '', c.ad_title || c.ad_id].map(esc).join(','));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'kontak-whatsapp.csv'; a.click();
}

// ---------- Sync sejarah chat ----------
const syncing = new Set();
async function syncSession(session, onProgress) {
  if (syncing.has(session)) return; syncing.add(session);
  try {
    let offset = 0, chats = 0, msgs = 0;
    for (let i = 0; i < 100; i++) { const j = await api('sync', { session, offset }); chats += j.chats; msgs += j.msgs; offset = j.next; if (onProgress) onProgress(`${chats} chat, ${msgs} mesej disalin…`); if (j.done) break; }
    return { chats, msgs };
  } finally { syncing.delete(session); }
}
async function syncAll(onProgress) { await loadSessions(); for (const s of sessions.filter((x) => x.status === 'WORKING')) await syncSession(s.session, (t) => onProgress && onProgress(s.label + ': ' + t)); }

// ---------- Peranti ----------
let qrOpen = false;
async function vPeranti(m) {
  if (isOwner && !hooksChecked) { hooksChecked = true; api('hooks_fix').catch(() => {}); }
  const addBox = mk('div', 'card'); addBox.hidden = true;
  m.append(head('Peranti WhatsApp', 'Sambung, pantau dan urus nombor WhatsApp anda.', btn('⟳ Segar status', '', () => go('peranti')), isOwner && btn('+ Tambah peranti', 'pri', () => { addBox.hidden = !addBox.hidden; })));
  if (isOwner) {
    const n = mk('input'), l = mk('input'); n.placeholder = 'nama sesi (cth. abedin2)'; l.placeholder = 'label (cth. Abe Din Auto 2)';
    const r = mk('div', 'row'); r.append(n, l, btn('Tambah', 'pri', async () => { await api('session_add', { session: n.value.trim().toLowerCase(), label: l.value.trim() }); go('peranti'); }));
    addBox.append(mk('b', '', 'Tambah peranti'), mk('p', 'mut', 'Nama sesi: huruf kecil/nombor sahaja. Selepas tambah, tekan QR dan scan dari WhatsApp › Peranti dipautkan.'), r); m.append(addBox);
  }
  try { await api('status'); } catch (e) { m.append(mk('p', 'mut', 'Status WAHA: ' + e.message)); }
  await loadSessions();
  const conn = sessions.filter((s) => s.status === 'WORKING').length, att = sessions.filter((s) => ['SCAN_QR_CODE', 'STARTING'].includes(s.status)).length;
  const sc = mk('div', 'card'), g = mk('div', 'grid');
  for (const [v, l, col] of [[sessions.length, 'Peranti', ''], [conn, 'Bersambung', 'var(--ok)'], [att, 'Perlu perhatian', 'var(--warn)'], [sessions.length - conn - att, 'Terputus', 'var(--bad)']]) { const s = mk('div', 'stat'); const b = mk('b', '', String(v)); if (col) b.style.color = col; s.append(b, mk('span', '', l)); g.append(s); }
  sc.append(g); m.append(sc);
  const card = mk('div', 'card tw'), tb = mk('table'), thead = mk('tr');
  for (const h of ['Peranti', 'Status', 'Nombor', 'Tindakan']) thead.append(mk('th', '', h));
  tb.append(thead);
  for (const s of sessions) {
    const tr = mk('tr'), [t, cls] = STATUS[s.status] || [s.status, ''];
    const d1 = mk('td'); d1.append(mk('b', '', s.label), mk('div', 'mut', 'sesi: ' + s.session));
    const d2 = mk('td'); d2.append(mk('span', 'pill ' + cls, t));
    const d3 = mk('td', '', s.phone || '-');
    const d4 = mk('td'), r = mk('div', 'row'), box = mk('div'), sp = mk('div', 'mut');
    if (isOwner) {
      r.append(btn('QR', 'sm', () => showQr(s.session, box)), btn('Mula', 'sm', async () => { await api('session_start', { session: s.session }); go('peranti'); }),
        btn('Sync chat', 'sm', async () => { const x = await syncSession(s.session, (tx) => { sp.textContent = tx; }); sp.textContent = `Siap: ${x?.chats || 0} chat, ${x?.msgs || 0} mesej baharu.`; }),
        btn('Putuskan', 'sm bad', async () => { if (confirm('Putuskan ' + s.label + '?')) { await api('session_logout', { session: s.session }); go('peranti'); } }),
        btn('Buang', 'sm bad', async () => { if (confirm('Buang sesi ' + s.label + '?')) { await api('session_remove', { session: s.session }); go('peranti'); } }));
      if (s.status === 'WORKING' && !autoSynced.has(s.session)) {
        autoSynced.add(s.session);
        client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('session', s.session).then(({ count }) => { if (!count) { sp.textContent = 'Menyalin chat sedia ada…'; syncSession(s.session, (tx) => { sp.textContent = tx; }).then(() => { sp.textContent = 'Chat sedia ada disalin ke Inbox.'; }).catch((e) => { sp.textContent = 'Sync gagal: ' + e.message; }); } });
      }
    }
    d4.append(r, sp, box); tr.append(d1, d2, d3, d4); tb.append(tr);
  }
  card.append(tb, mk('p', 'mut', 'Status dikemas kini automatik setiap 30 saat.')); m.append(card);
  if (!sessions.length) m.append(mk('p', 'mut', 'Belum ada peranti. Tekan "Tambah peranti".'));
  qrOpen = false; timer = setInterval(() => { if (!qrOpen && view === 'peranti') go('peranti'); }, 30000);
}
async function showQr(session, box) {
  clearInterval(qrTimer); qrOpen = true;
  const tick = async () => {
    const j = await api('qr', { session }); box.replaceChildren();
    if (j.image) { const i = mk('img', 'qr'); i.src = j.image; i.alt = 'QR WhatsApp'; box.append(i, mk('p', 'mut', 'Scan dengan WhatsApp › Peranti dipautkan. QR dikemas kini automatik.')); }
    else if (j.status === 'WORKING') { box.append(mk('p', '', 'Berjaya disambung' + (j.phone ? ': +' + j.phone : '') + '.')); clearInterval(qrTimer); qrOpen = false; setTimeout(() => go('peranti'), 800); }
    else box.append(mk('p', 'mut', 'Status: ' + j.status + '. Tekan "Mula" jika sesi berhenti.'));
  };
  await tick(); qrTimer = setInterval(() => tick().catch(() => {}), 6000);
}

// ---------- Laporan Iklan ----------
let adDays = 30;
async function vIklan(m) {
  const seg = mk('div', 'seg'); for (const d of [7, 30, 90]) { const b = mk('button', d === adDays ? 'on' : '', d + ' hari'); b.onclick = () => { adDays = d; go('iklan'); }; seg.append(b); }
  m.append(head('Laporan Iklan', 'Setiap iklan Facebook/Instagram yang memulakan chat WhatsApp, dan apa jadi kepada chat itu.', seg));
  const { data, error } = await client.rpc('wa_ad_report', { p_days: adDays }); if (error) throw error;
  const rows = data || [], sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  const sc = mk('div', 'grid'); sc.style.marginBottom = '14px';
  for (const [v, l, s] of [[sum('chats'), 'Chat dari iklan', rows.length + ' iklan'], [sum('hot'), 'Berminat / rundingan / tempah', ''], [sum('bought'), 'Beli', sum('chats') ? Math.round(sum('bought') / sum('chats') * 100) + '% daripada chat' : '']]) { const c = mk('div', 'card stat'); c.style.margin = '0'; c.append(mk('span', 'mut', l), mk('b', '', String(v)), mk('small', '', s)); sc.append(c); }
  m.append(sc);
  const note = mk('div', 'card'); note.style.borderColor = 'var(--onln)';
  note.append(mk('span', 'mut', 'ℹ Iklan dikesan daripada mesej pertama pelanggan yang datang melalui iklan Click-to-WhatsApp, bermula 16 Dis 2026. "Beli" dikira daripada kontak yang anda tukar ke peringkat Beli dalam Pipeline. Kos iklan boleh dibanding dalam menu Analisis Facebook Ads sistem.'));
  m.append(note);
  const card = mk('div', 'card tw'), tb = mk('table'), hr = mk('tr');
  for (const [h, n] of [['Iklan', 0], ['Chat', 1], ['Berminat+', 1], ['Beli', 1]]) hr.append(mk('th', n ? 'n' : '', h));
  tb.append(hr);
  for (const r of rows) {
    const tr = mk('tr'), d1 = mk('td'); d1.append(mk('b', '', '“' + (r.title || 'Iklan tanpa tajuk') + '”'), mk('div', 'mut', 'Iklan Facebook · WhatsApp · ID ' + r.ad_id));
    if (r.url) { const a = mk('a', 'mut', 'Lihat iklan'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.style.color = 'var(--y)'; d1.append(a); }
    tr.append(d1, mk('td', 'n', String(r.chats)), mk('td', 'n', String(r.hot)), mk('td', 'n', r.bought + (r.chats ? ' (' + Math.round(r.bought / r.chats * 100) + '%)' : '')));
    tb.append(tr);
  }
  card.append(tb); if (!rows.length) card.append(mk('p', 'mut', 'Belum ada chat dari iklan dalam tempoh ini. Data akan muncul bila pelanggan baharu mesej melalui iklan.'));
  m.append(card);
}

// ---------- Auto-reply ----------
async function vAuto(m) {
  m.append(head('Auto-reply', 'Balasan automatik ikut kata kunci atau di luar waktu operasi. Sekali setiap pelanggan dalam 6 jam; pelanggan yang taip STOP tidak dibalas.'));
  if (isOwner) {
    const c = mk('div', 'card'), lb = mk('input'), kw = mk('input'), rp = mk('textarea'), ow = mk('input');
    lb.placeholder = 'Label (cth. Harga)'; kw.placeholder = 'kata kunci: harga, berapa, price'; kw.style.flex = '1'; rp.rows = 3; rp.placeholder = 'Balasan. {nama} = nama pelanggan, {Hai|Salam} = variasi'; ow.type = 'checkbox';
    const ol = mk('label', 'mut'); ol.append(ow, ' hanya luar waktu operasi (kata kunci boleh kosong)');
    const r1 = mk('div', 'row'); r1.append(lb, kw); const r2 = mk('div', 'row'); r2.style.marginTop = '8px';
    r2.append(ol, mk('span', 'sp'), btn('Simpan', 'pri', async () => {
      if (!lb.value.trim() || !rp.value.trim()) throw new Error('Isi label dan balasan.');
      const { error } = await client.from('wa_autoreplies').insert({ label: lb.value.trim(), keywords: kw.value.split(',').map((x) => x.trim()).filter(Boolean), reply: rp.value.trim(), only_outside_hours: ow.checked });
      if (error) throw error; go('auto');
    }));
    rp.style.marginTop = '8px'; c.append(mk('b', '', 'Peraturan baharu'), r1, rp, r2); m.append(c);
  }
  const { data } = await client.from('wa_autoreplies').select('*').order('created_at');
  for (const a of data || []) {
    const c = mk('div', 'card'), r = mk('div', 'row');
    r.append(mk('b', '', a.label), mk('span', 'pill ' + (a.active ? 'ok' : ''), a.active ? 'aktif' : 'mati'), mk('span', 'mut', a.only_outside_hours ? 'luar waktu operasi' : a.keywords.join(', ')), mk('span', 'sp'));
    if (isOwner) r.append(btn(a.active ? 'Matikan' : 'Aktifkan', 'sm', async () => { await client.from('wa_autoreplies').update({ active: !a.active }).eq('id', a.id); go('auto'); }), btn('Padam', 'sm bad', async () => { if (confirm('Padam?')) { await client.from('wa_autoreplies').delete().eq('id', a.id); go('auto'); } }));
    c.append(r, mk('p', 'mut', a.reply)); m.append(c);
  }
  if (!data?.length) m.append(mk('p', 'mut', 'Belum ada peraturan auto-reply.'));
}

// ---------- Ilmu AI (belajar sendiri setiap malam, owner luluskan) ----------
const K_TOPICS = ['Loan & kelayakan', 'Dokumen', 'Deposit & bayaran', 'Penghantaran', 'Kedai & waktu', 'Proses beli', 'Trade-in', 'Servis & waranti', 'Sewa kereta', 'Cara jawab', 'Lain-lain'];
async function vIlmu(m) {
  if (!isOwner) { m.append(head('Ilmu AI', 'Hanya owner.')); return; }
  const learnB = btn('🔄 Belajar sekarang', '', async () => {
    learnB.disabled = true; learnB.textContent = 'Sedang belajar…';
    try { const j = await api('knowledge_learn', {}); alert(j.items ? `AI belajar ${j.items} perkara baharu daripada ${j.chats} chat. Semak di bawah.` : `Tiada ilmu baharu daripada ${j.chats} chat sejak kali terakhir.`); go('ilmu'); }
    finally { learnB.disabled = false; learnB.textContent = '🔄 Belajar sekarang'; }
  });
  m.append(head('🧠 Ilmu AI', 'Setiap malam (11 malam) AI baca chat yang staff balas sendiri hari itu dan catat ilmu baharu. AI hanya guna ilmu yang anda luluskan. Harga & stok sentiasa ikut katalog.', learnB));
  const { data: rows, error } = await client.from('wa_ai_knowledge').select('*').neq('status', 'rejected').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  const pend = (rows || []).filter((x) => x.status === 'pending'), appr = (rows || []).filter((x) => x.status === 'approved');
  const topicSel = (v) => { const t = mk('select'); for (const k of K_TOPICS) { const o = mk('option', '', k); o.value = k; t.append(o); } t.value = K_TOPICS.includes(v) ? v : 'Lain-lain'; return t; };
  const set = async (id, status, content, topic) => { const { error: e } = await client.rpc('wa_knowledge_set', { p_id: id, p_status: status, p_content: content ?? null, p_topic: topic ?? null }); if (e) throw e; };
  // Menunggu semakan
  const pc = mk('div', 'card'), ph = mk('div', 'row'); ph.append(mk('b', '', 'Menunggu semakan'), mk('span', 'pill ' + (pend.length ? 'y' : ''), String(pend.length)), mk('span', 'sp'));
  const items = [];
  if (pend.length) ph.append(btn('✓ Lulus semua', 'pri sm', async () => { if (!confirm(`Luluskan semua ${pend.length} ilmu? Pastikan semuanya betul.`)) return; for (const it of items) await set(it.id, 'approved', it.ta.value, it.tp.value); go('ilmu'); }));
  pc.append(ph);
  if (!pend.length) pc.append(mk('p', 'mut', 'Tiada ilmu baharu untuk disemak. Anda akan dapat mesej WhatsApp bila ada.'));
  for (const k of pend) {
    const box = mk('div'); box.style.cssText = 'padding:10px 0;border-top:1px solid var(--ln);margin-top:10px';
    const ta = mk('textarea'); ta.rows = 2; ta.value = k.content; const tp = topicSel(k.topic); items.push({ id: k.id, ta, tp });
    const r = mk('div', 'row'); r.style.marginTop = '6px';
    r.append(tp, mk('span', 'mut', fmt(k.created_at) + (k.chats ? ' · daripada ' + k.chats + ' chat' : '')), mk('span', 'sp'),
      btn('✓ Lulus', 'pri sm', async () => { await set(k.id, 'approved', ta.value, tp.value); go('ilmu'); }),
      btn('✕ Buang', 'sm bad', async () => { await set(k.id, 'rejected'); go('ilmu'); }));
    box.append(ta, r); pc.append(box);
  }
  m.append(pc);
  // Tambah sendiri
  const ac = mk('div', 'card'), ata = mk('textarea'), atp = topicSel('Lain-lain'); ata.rows = 2; ata.placeholder = 'Tambah ilmu sendiri. Cth: Penghantaran dalam Kelantan percuma, luar Kelantan ada caj.';
  const ar = mk('div', 'row'); ar.style.marginTop = '6px'; ar.append(atp, mk('span', 'sp'), btn('Tambah', 'pri', async () => { const { error: e } = await client.rpc('wa_knowledge_add', { p_content: ata.value, p_topic: atp.value }); if (e) throw e; go('ilmu'); }));
  ac.append(mk('b', '', 'Tambah ilmu sendiri'), ata, ar); m.append(ac);
  // Ilmu diluluskan (ikut topik)
  const kc = mk('div', 'card'); kc.append(mk('b', '', `Ilmu yang AI guna (${appr.length})`));
  if (!appr.length) kc.append(mk('p', 'mut', 'Belum ada ilmu diluluskan.'));
  for (const t of K_TOPICS) {
    const list = appr.filter((x) => (K_TOPICS.includes(x.topic) ? x.topic : 'Lain-lain') === t); if (!list.length) continue;
    { const h = mk('div', 'mut', t); h.style.cssText = 'margin-top:12px;font-weight:600'; kc.append(h); }
    for (const k of list) {
      const r = mk('div', 'row'); r.style.cssText = 'padding:6px 0;border-top:1px solid var(--ln)';
      const d = mk('div', '', k.content); d.style.flex = '1';
      r.append(d, btn('Edit', 'sm', async () => { const v = prompt('Edit ilmu:', k.content); if (v == null || !v.trim()) return; await set(k.id, 'approved', v); go('ilmu'); }),
        btn('Padam', 'sm bad', async () => { if (!confirm('Padam ilmu ini? AI tidak akan guna lagi.')) return; const { error: e } = await client.rpc('wa_knowledge_delete', { p_id: k.id }); if (e) throw e; go('ilmu'); }));
      kc.append(r);
    }
  }
  m.append(kc);
}

// ---------- Tetapan ----------
function operationHoursCard(s) {
  const card = mk('div', 'card');
  const week = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
  const start = String(s.open_start).slice(0, 5), end = String(s.open_end).slice(0, 5);
  // PostgreSQL time supports 24:00. inOpenHours() excludes the end minute.
  // Keep 24:00 out of HTML time inputs, which only accept 00:00 through 23:59.
  const active = start === '00:00' && end === '24:00' && week.every((_, i) => s.open_days.includes(i));
  const toggle = mk('input'), label = mk('label', 'row'), note = mk('p', 'mut');
  toggle.type = 'checkbox';
  toggle.checked = active;
  toggle.style.cssText = 'width:18px;height:18px;accent-color:var(--y);margin:0';
  label.style.cssText = 'cursor:pointer;min-height:44px;width:fit-content';
  label.append(toggle, mk('strong', '', '24 jam setiap hari'));
  const custom = mk('div'), days = mk('div', 'row'), times = mk('div', 'row');
  const boxes = week.map((name, i) => {
    const day = mk('label', 'mut'), box = mk('input');
    box.type = 'checkbox';
    box.checked = s.open_days.includes(i);
    day.append(box, ' ' + name);
    days.append(day);
    return box;
  });
  const st = mk('input'), en = mk('input');
  st.type = en.type = 'time';
  st.setAttribute('aria-label', 'Waktu mula');
  en.setAttribute('aria-label', 'Waktu tamat');
  st.value = active ? '00:01' : start;
  en.value = end === '24:00' ? '23:59' : end;
  times.style.marginTop = '8px';
  times.append(st, mk('span', 'mut', 'hingga'), en);
  custom.append(days, times);
  const actions = mk('div', 'row'), status = mk('span', 'mut');
  actions.style.marginTop = '12px';
  status.setAttribute('role', 'status');
  function renderMode() {
    custom.hidden = toggle.checked;
    note.textContent = toggle.checked
      ? 'Kempen boleh dihantar pada bila-bila masa, termasuk tengah malam. Auto-reply luar waktu tidak akan dihantar.'
      : 'Kempen hanya dihantar dalam waktu yang dipilih. Auto-reply luar waktu boleh berjalan di luar jadual ini.';
  }
  const save = btn('Simpan', 'pri', async () => {
    const full = toggle.checked;
    const selected = boxes.flatMap((box, i) => full || box.checked ? [i] : []);
    if (!full && (!st.value || !en.value || st.value >= en.value)) {
      status.textContent = 'Pilih waktu tamat selepas waktu mula.';
      return;
    }
    save.disabled = true;
    toggle.disabled = true;
    [...boxes, st, en].forEach(el => { el.disabled = true; });
    status.textContent = 'Menyimpan…';
    try {
      const { error } = await client.rpc('wa_settings_set', {
        p_days: selected, p_start: full ? '00:00' : st.value, p_end: full ? '24:00' : en.value
      });
      if (error) throw error;
      status.textContent = full ? 'Disimpan · 24 jam setiap hari' : 'Jadual disimpan.';
    } catch (err) {
      status.textContent = 'Gagal disimpan. Cuba lagi.';
      throw err;
    } finally {
      save.disabled = false;
      toggle.disabled = false;
      [...boxes, st, en].forEach(el => { el.disabled = false; });
    }
  });
  toggle.onchange = renderMode;
  card.addEventListener('input', () => { status.textContent = 'Belum disimpan'; });
  actions.append(save, status);
  card.append(mk('b', '', 'Waktu operasi'), label, note, custom, actions);
  renderMode();
  return card;
}

async function vTetapan(m) {
  m.append(head('Tetapan', 'Waktu operasi dan templat mesej.'));
  if (!isOwner) { m.append(mk('p', 'mut', 'Hanya owner.')); return; }
  const { data: s } = await client.rpc('wa_settings_get');
  const ai = mk('div', 'card'), aiOn = mk('input'), aiEx = mk('textarea'), aiLim = mk('input');
  aiOn.type = 'checkbox'; aiOn.checked = !!s.ai_enabled; aiEx.rows = 5; aiEx.value = s.ai_extra || ''; aiLim.type = 'number'; aiLim.value = s.ai_daily_limit || 300; aiLim.style.width = '90px';
  aiEx.placeholder = 'Maklumat tambahan untuk AI (pilihan). Cth: promosi bulan ini, syarat deposit, cara AI patut sapa pelanggan, loghat yang dibenarkan.';
  const aiL = mk('label'); aiL.style.cssText = 'display:flex;gap:8px;align-items:center;font-weight:600'; aiL.append(aiOn, 'Hidupkan AI chatbot (mod penuh)');
  const aiR = mk('div', 'row'); aiR.style.marginTop = '8px';
  aiR.append(mk('span', 'mut', 'Had balasan AI sehari'), aiLim, mk('span', 'sp'), btn('Simpan AI', 'pri', async () => { const { error } = await client.rpc('wa_ai_set', { p_enabled: aiOn.checked, p_extra: aiEx.value, p_limit: +aiLim.value }); if (error) throw error; const { data: on } = await client.rpc('wa_ai_on'); aiSt.className = 'pill ' + (on ? 'ok' : 'bad'); aiSt.textContent = on ? 'HIDUP' : 'MATI'; alert(on ? 'AI chatbot DIHIDUPKAN. Ia akan membalas mesej pelanggan yang masuk selepas ini.' : 'AI chatbot dimatikan.'); }));
  const aiSt = mk('span', 'pill ' + (s.ai_enabled ? 'ok' : 'bad'), s.ai_enabled ? 'HIDUP' : 'MATI'); const aiH = mk('div', 'row'); aiH.append(mk('b', '', '🤖 AI chatbot'), aiSt);
  ai.append(aiH, mk('p', 'mut', 'AI membalas setiap mesej pelanggan guna stok yang diterbitkan dalam katalog, tanya keperluan, label panas/suam/sejuk dan gerakkan Pipeline. Ia serah kepada staff (tag perlu-staff, AI dijeda 24 jam) bila pelanggan minta diskaun, nak tempah, minta gambar atau soalan di luar pengetahuan. Bila staff balas sendiri (dari sini atau telefon), AI berhenti untuk chat itu selama 12 jam.'), aiL, aiEx, aiR);
  m.append(ai);
  // --- AI ikut nombor ---
  await loadSessions();
  const pc = mk('div', 'card'); pc.append(mk('b', '', '📱 AI ikut nombor'), mk('p', 'mut', 'Pilih jenis setiap nombor. Perniagaan: AI jual kereta guna katalog. Peribadi: AI hanya balas sembang ringan dengan gaya anda sendiri (belajar dari chat nombor itu sahaja), tiada stok/harga, dan diam serta serah kepada anda untuk perkara penting. Nombor peribadi tidak boleh guna Blaster atau Follow-up AI.'));
  for (const x of sessions) {
    const cur = sessAi[x.session] || {}, prof = mk('select'), en = mk('input'), per = mk('textarea');
    for (const [v, t] of [['bisnes', 'Perniagaan (Abe Din Auto)'], ['peribadi', 'Peribadi']]) { const o = mk('option', '', t); o.value = v; prof.append(o); }
    prof.value = cur.profile || 'bisnes'; en.type = 'checkbox'; en.checked = cur.enabled !== false;
    per.rows = 2; per.value = cur.persona || ''; per.placeholder = 'Tentang nombor ini (pilihan). Cth peribadi: saya Danial, owner kedai kereta, panggil kawan "bro", jangan janji apa-apa.';
    const el = mk('label', 'mut'); el.append(en, ' AI aktif untuk nombor ini');
    const r1 = mk('div', 'row'); r1.style.cssText = 'padding-top:10px;border-top:1px solid var(--ln);margin-top:10px';
    r1.append(mk('b', '', x.label + (x.phone ? ' (' + x.phone + ')' : '')), prof, el, mk('span', 'sp'), btn('Simpan', 'pri sm', async () => {
      const { error } = await client.rpc('wa_session_ai_set', { p_session: x.session, p_profile: prof.value, p_enabled: en.checked, p_persona: per.value });
      if (error) throw error;
      if (en.checked) await client.from('wa_contacts').update({ ai_paused_until: null }).eq('session', x.session).gt('ai_paused_until', new Date(Date.now() + 2 * 864e5).toISOString());
      await loadSessions();
      alert('Disimpan: ' + x.label + ' = ' + (prof.value === 'peribadi' ? 'Peribadi' : 'Perniagaan') + ', AI ' + (en.checked ? 'AKTIF' : 'MATI') + (prof.value === 'peribadi' && en.checked && !sessAi[x.session]?.guide ? '.\n\nNota: nombor ini belum ada panduan gaya sendiri. Jalankan "Belajar dari chat lama" untuk nombor ini dahulu supaya AI tiru gaya anda.' : '.'));
    }));
    pc.append(r1, per);
  }
  m.append(pc);
  // --- Amaran terputus ---
  const ac = mk('div', 'card'), ap = mk('input'); ap.value = s.alert_phone || ''; ap.placeholder = 'cth. 60146081909'; ap.style.width = '180px';
  const ar = mk('div', 'row'); ar.append(mk('span', 'mut', 'Hantar amaran ke nombor'), ap, mk('span', 'sp'), btn('Simpan', 'pri', async () => { const { error } = await client.rpc('wa_alert_phone_set', { p_phone: ap.value }); if (error) throw error; alert(ap.value.trim() ? 'Amaran akan dihantar ke ' + ap.value.trim() + '.' : 'Amaran dimatikan.'); }));
  ac.append(mk('b', '', '🔔 Amaran bila nombor terputus'), mk('p', 'mut', 'Sistem semak semua nombor setiap 3 minit. Jika sesi berhenti, ia cuba sambung semula sendiri. Jika masih terputus lebih 5 minit (atau perlu scan QR), mesej WhatsApp amaran dihantar ke nombor ini daripada nombor lain yang masih bersambung, dan mesej sekali lagi bila sudah pulih. Kosongkan untuk matikan.'), ar);
  m.append(ac);
  // --- Belajar dari chat lama ---
  const lc = mk('div', 'card'), gTa = mk('textarea'), prog = mk('p', 'mut');
  await loadSessions();
  const lSes = sessSelect(true); lSes.options[0].textContent = 'Semua nombor';
  if (sessions.length > 1) lSes.value = sessions[0].session;
  const gInfo = mk('span', 'mut');
  const loadGuide = () => { const v = lSes.value, sa = v ? sessAi[v] : null; gTa.value = v ? (sa?.guide || (isPersonal(v) ? '' : s.ai_guide || '')) : (s.ai_guide || ''); gInfo.textContent = v ? (isPersonal(v) ? 'Panduan PERIBADI untuk ' + sessLabel(v) + (sa?.guide_at ? ' · disimpan ' + fmt(sa.guide_at) : ' · belum disimpan') : 'Panduan khas ' + sessLabel(v) + (sa?.guide ? ' · disimpan ' + fmt(sa.guide_at) : ' (tiada; guna panduan umum)')) : (s.ai_guide_at ? 'Panduan umum · disimpan ' + fmt(s.ai_guide_at) : 'Belum ada panduan umum.'); };
  lSes.onchange = loadGuide;
  gTa.rows = 14; gTa.placeholder = 'Panduan akan muncul di sini selepas AI belajar. Anda boleh edit sebelum simpan.';
  const lPer = mk('select'); for (const [d, t] of [[7, '1 minggu'], [14, '2 minggu'], [21, '3 minggu'], [30, '1 bulan'], [60, '2 bulan'], [90, '3 bulan'], [180, '6 bulan'], [365, '1 tahun']]) { const o = mk('option', '', t); o.value = d; lPer.append(o); } lPer.value = '60';
  const perTxt = () => lPer.options[lPer.selectedIndex].textContent;
  const learnB = btn('📚 Mula belajar', 'pri', async () => {
    const pd = +lPer.value || 60;
    if (!confirm('Belajar daripada: ' + (lSes.value ? sessLabel(lSes.value) : 'semua nombor') + '.\n\nSync chat ' + perTxt() + ' lepas dan minta AI belajar gaya balasan kedai? Ini guna sedikit kredit AI dan mungkin ambil beberapa minit. Jangan tutup halaman ini.')) return;
    learnB.disabled = true;
    try {
      await loadSessions();
      const pick = lSes.value;
      for (const ses of sessions.filter((x) => x.status === 'WORKING' && (!pick || x.session === pick))) {
        let offset = 0, chats = 0, msgs = 0;
        for (let i = 0; i < 200; i++) { const j = await api('sync', { session: ses.session, offset, days: pd }); chats += j.chats; msgs += j.msgs; offset = j.next; prog.textContent = `Langkah 1/3 · Sync ${ses.label}: ${chats} chat, ${msgs} mesej baharu…`; if (j.done) break; }
      }
      const notes = []; let offset = 0, used = 0;
      for (let i = 0; i < 40; i++) { prog.textContent = `Langkah 2/3 · AI membaca perbualan… (${used} chat dibaca)`; const j = await api('ai_learn_batch', { offset, session: pick || undefined, days: pd }); if (j.notes) notes.push(j.notes); used += j.used; offset = j.next; if (j.done) break; }
      prog.textContent = `Langkah 3/3 · Menyusun panduan daripada ${used} perbualan…`;
      const j = await api('ai_learn_merge', { notes, session: pick || undefined });
      gTa.value = j.guide; prog.textContent = `Siap. AI belajar daripada ${used} perbualan. Semak dan edit panduan di bawah, kemudian tekan "Simpan panduan" supaya AI mula guna.`;
      gTa.scrollIntoView({ behavior: 'smooth' });
    } catch (e) { prog.textContent = 'Gagal: ' + (e.message || e); throw e; } finally { learnB.disabled = false; }
  });
  const lRow = mk('div', 'row'); lRow.append(mk('span', 'mut', 'Belajar daripada'), lSes, mk('span', 'mut', 'Tempoh'), lPer, learnB);
  const saveG = btn('Simpan panduan', 'pri', async () => {
    const v = lSes.value;
    if (v) { const { error } = await client.rpc('wa_session_guide_set', { p_session: v, p_guide: gTa.value }); if (error) throw error; }
    else { const { error } = await client.rpc('wa_ai_guide_set', { p_guide: gTa.value }); if (error) throw error; s.ai_guide = gTa.value; s.ai_guide_at = new Date().toISOString(); }
    await loadSessions(); loadGuide();
    alert(gTa.value.trim() ? 'Panduan disimpan untuk ' + (v ? sessLabel(v) : 'semua nombor perniagaan') + '.' : 'Panduan dikosongkan.');
  });
  const gr = mk('div', 'row'); gr.style.marginTop = '8px'; gr.append(gInfo, mk('span', 'sp'), saveG); loadGuide();
  lc.append(mk('b', '', '📚 Belajar dari chat lama'), mk('p', 'mut', 'AI baca perbualan mengikut tempoh yang anda pilih (1 minggu hingga 1 tahun; nombor telefon dibuang), pelajari gaya, frasa dan cara anda jawab soalan lazim, kemudian tulis panduan. Anda semak dan edit dahulu; AI hanya guna panduan selepas anda tekan Simpan. Harga dan stok sentiasa ikut katalog semasa, bukan chat lama.'), lRow, prog, gTa, gr);
  m.append(lc);
  m.append(operationHoursCard(s));
  await loadTemplates();
  const t = mk('div', 'card'), tn = mk('input'), tb = mk('textarea'); tn.placeholder = 'Nama templat (cth. Harga Axia)'; tb.rows = 4; tb.placeholder = 'Isi mesej. Guna {nama} dan {Hai|Salam}.'; tb.style.marginTop = '8px';
  t.append(mk('b', '', 'Templat mesej'), mk('p', 'mut', 'Digunakan dalam Inbox (balasan pantas) dan Message Blaster.'), tn, tb,
    btn('Simpan templat', 'pri', async () => { if (!tn.value.trim() || !tb.value.trim()) throw new Error('Isi nama dan mesej.'); const { error } = await client.from('wa_templates').insert({ name: tn.value.trim(), body: tb.value.trim() }); if (error) throw error; go('tetapan'); }));
  for (const x of templates) { const r2 = mk('div', 'row'); r2.style.cssText = 'padding:10px 0;border-top:1px solid var(--ln);margin-top:10px'; const d = mk('div'); d.style.flex = '1'; d.append(mk('b', '', x.name), mk('div', 'mut', x.body)); r2.append(d, btn('Padam', 'sm bad', async () => { if (confirm('Padam templat?')) { await client.from('wa_templates').delete().eq('id', x.id); go('tetapan'); } })); t.append(r2); }
  m.append(t);
}

const VIEWS = { ilmu: vIlmu, followup: vFollowup, dashboard: vDashboard, inbox: vInbox, pipeline: vPipeline, blaster: vBlaster, kempen: vKempen, leads: vLeads, peranti: vPeranti, iklan: vIklan, auto: vAuto, tetapan: vTetapan };

// ---------- Realtime: chat masuk serta-merta ----------
let rtTimer = null;
function liveRefresh() {
  clearTimeout(rtTimer);
  rtTimer = setTimeout(() => { updateBadge(); if (view !== 'inbox' || !$('ix-list')) return; loadList(); if (ixSel) openChat(ixSel.id, true); }, 300);
}

(async () => {
  const { data: { session } } = await client.auth.getSession();
  if (!session) { $('main').replaceChildren(mk('p', '', 'Sila log masuk di sistem dahulu, kemudian buka semula halaman ini.')); return; }
  const { data: p } = await client.from('profiles').select('id,full_name,role,enabled,permissions').eq('id', session.user.id).maybeSingle();
  me = p; isOwner = p?.enabled === true && p.role === 'owner';
  if (!(isOwner || (p?.enabled === true && p.permissions?.wa === true))) { $('main').replaceChildren(mk('p', '', 'Anda tiada akses ke modul WhatsApp. Minta owner benarkan.')); return; }
  const who = $('who'); who.append(mk('b', '', p.full_name || ''), mk('span', '', isOwner ? 'Owner' : 'Staff'));
  client.channel('wa-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_messages' }, liveRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_contacts' }, liveRefresh)
    .subscribe();
  const qs = new URLSearchParams(location.search);
  let start = qs.get('v') || ST.get('view'); if (!VIEWS[start]) start = 'dashboard';
  const chat = start === 'inbox' ? (qs.get('c') || ST.get('chat')) : null;
  history.replaceState({ v: start }, '', navUrl(start));
  view = start; await go(start, true);
  if (chat) { history.pushState({ v: 'inbox', c: chat }, '', navUrl('inbox', chat)); openChat.fromPop = true; try { await openChat(chat, true); } finally { openChat.fromPop = false; } }
})();
