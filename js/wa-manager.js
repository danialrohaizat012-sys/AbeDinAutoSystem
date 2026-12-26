// V232: gaya Murpati – Label WhatsApp (label telefon -> peringkat lead), panel butiran chat (jualan, peringkat, tahap minat, bulan ini, langkah seterusnya, nota, butiran), ringkasan "semasa anda tiada".
// WhatsApp Manager (V191) – Dashboard, Inbox, Pipeline, Message Blaster, Kempen, Leads, Peranti, Laporan Iklan, Auto-reply, Tetapan.
// Semua teks pelanggan dipapar guna textContent (bukan innerHTML).
import { createClient } from './vendor/supabase-2.121.0.js'; // satu fail dari laman sendiri (dulu berbelas fail dari CDN)
const SB = 'https://buzpdyvvoiqgbeventwm.supabase.co', KEY = 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0';
const client = createClient(SB, KEY);
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const TZ = 'Asia/Kuala_Lumpur';
const fmt = (d) => d ? new Date(d).toLocaleString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-';
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
const fmtT = (d) => !d ? '' : dayKey(d) === dayKey(Date.now()) ? new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }) : new Date(d).toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short' });
const ago = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); return m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'j' : Math.round(m / 1440) + 'h'; };
const initials = (n) => String(n || '').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '#';
const toLocalInput = (d) => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const spin = (t) => { let s = String(t || ''); for (let i = 0; i < 5 && /\{[^{}]*\|[^{}]*\}/.test(s); i++) s = s.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, o) => { const a = o.split('|'); return a[Math.floor(Math.random() * a.length)]; }); return s; };
const fillJs = (t, name) => spin(t).replace(/\{nama\}/gi, String(name || '').trim().split(/\s+/)[0] || 'tuan/puan');
const insertAt = (ta, txt) => { const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a; ta.value = ta.value.slice(0, a) + txt + ta.value.slice(b); ta.focus(); ta.selectionStart = ta.selectionEnd = a + txt.length; };
const STATUS = { WORKING: ['Bersambung', 'ok'], SCAN_QR_CODE: ['Perlu scan QR', 'warn'], STARTING: ['Memulakan…', 'warn'], STOPPED: ['Berhenti', 'bad'], FAILED: ['Gagal', 'bad'], NOT_FOUND: ['Tiada di WAHA', 'bad'], ERROR: ['Tak dapat sambung', 'bad'] };
let STAGES = [['baru', 'Baharu'], ['berminat', 'Berminat'], ['nego', 'Rundingan'], ['booking', 'Tempah'], ['beli', 'Beli'], ['tak_jadi', 'Tak jadi']];
const TEMP = { panas: ['🔥 Panas', 'bad'], suam: ['☀ Suam', 'warn'], sejuk: ['❄ Sejuk', ''] };
const MANUAL_TXT = '(Staff sudah balas secara manual)'; // sama dengan V247 SQL
const aiPaused = (c) => c.ai_paused_until && new Date(c.ai_paused_until) > new Date();
const stageName = (k) => (STAGES.find((s) => s[0] === k) || [k, k])[1];

const FLOW = ['baru', 'berminat', 'nego', 'booking', 'beli']; // aliran asal untuk bar kemajuan & butang peringkat seterusnya
let labelMap = {}; // session|label_id -> label
const rm = (n) => 'RM ' + Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tagOf = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
let me = null, isOwner = false, view = 'dashboard', sessions = [], sessAi = {}, templates = [], staff = [], timer = null, qrTimer = null;
const autoSynced = new Set(); let hooksChecked = false;

async function api(action, body = {}, fn = 'wa-manager') {
  const { data: { session } } = await client.auth.getSession();
  const r = await fetch(SB + '/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session?.access_token || ''), apikey: KEY }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Ralat ' + r.status);
  return j;
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message || e); } };
const fetchSess = () => Promise.all([client.from('wa_sessions').select('*').order('created_at'), client.from('wa_session_ai').select('*')]);
async function loadSessions() { const [{ data }, { data: ai }] = await takeWarm('sess', fetchSess); sessions = data || []; sessAi = {}; for (const x of ai || []) sessAi[x.session] = x; }
const isPersonal = (s) => sessAi[s]?.profile === 'peribadi';
async function loadStages() { const { data } = await client.from('wa_stages').select('key,name,sort').order('sort'); if (data?.length) STAGES = data.map((x) => [x.key, x.name]); }
async function loadLabels() { const { data } = await client.from('wa_labels').select('*').order('n_chats', { ascending: false }); labelMap = {}; for (const l of data || []) labelMap[l.session + '|' + l.label_id] = l; return data || []; }
const labelChip = (l) => { const e = mk('span', 'pill lb', '🏷 ' + l.name); if (l.color_hex) e.style.borderColor = l.color_hex; return e; };
// tukar peringkat: 'beli' = terjual (sold_at diisi), peringkat lain = sold_at dikosongkan
async function setStage(id, k) {
  const { error } = await client.from('wa_contacts').update(k === 'beli' ? { stage: k } : { stage: k, sold_at: null }).eq('id', id); if (error) throw error;
  if (k === 'beli') { const r = await client.from('wa_contacts').update({ sold_at: new Date().toISOString() }).eq('id', id).is('sold_at', null); if (r.error) throw r.error; }
}
async function loadTemplates() { const { data } = await client.from('wa_templates').select('*').order('name'); templates = data || []; }
const sessLabel = (s) => (sessions.find((x) => x.session === s) || {}).label || s;
const sessSelect = (all, bizOnly) => { const s = mk('select'); if (all) { const o = mk('option', '', 'Semua nombor'); o.value = ''; s.append(o); } for (const x of sessions) { if (bizOnly && isPersonal(x.session)) continue; const o = mk('option', '', x.label + (x.phone ? ' (' + x.phone + ')' : '')); o.value = x.session; s.append(o); } return s; };
function head(title, sub, ...actions) { const h = mk('div', 'head'), l = mk('div'); l.append(mk('h1', '', title), mk('p', 'sub', sub)); const r = mk('div', 'row'); r.append(...actions.filter(Boolean)); h.append(l, r); return h; }
function btn(text, cls, fn) { const b = mk('button', 'btn' + (cls ? ' ' + cls : ''), text); if (fn) b.onclick = guard(fn); return b; }

// ---------- Navigasi ----------
// V267: ikon garis (SVG sendiri) + rupa ala aplikasi chat
const SVG = { dashboard: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', inbox: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-5 4v-4.1A2.5 2.5 0 0 1 4 13.5z', pipeline: 'M5 4h3v16H5zM10.5 4h3v11h-3zM16 4h3v7h-3z', label: 'M4 5v6.5l8.5 8.5 7-7L11 4.5H4.5zM8 8.5h.01', blaster: 'M4 12l16-8-5 16-3.5-6.5zM11.5 13.5L20 4', followup: 'M5 12a7 7 0 1 1 2 5M5 12l-2-2.500M5 12l2.500-2M12 8v4.500l3 1.500', ilmu: 'M12 6c-2-1.500-5-2-8-1.500v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-13c-3-.5-6 0-8 1.500zM12 6v13', kempen: 'M4 10v4h3l8 4V6l-8 4zM18 9.500a4 4 0 0 1 0 5M8 14l1 5h2', leads: 'M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11zM3 19c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 11a2.700 2.700 0 1 0-1-5.200M17.500 13.800c2 .6 3.500 2.500 3.500 5.200', peranti: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3zM11 18h2', iklan: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', masa: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2', auto: 'M13 3L5 13.500h6L10 21l8-10.500h-6z', tetapan: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  cari: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.500 15.500L20 20', lagi: 'M6 12h.01M12 12h.01M18 12h.01', segar: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4', hantar: 'M5 12l14-7-4 14-3.500-5.500zM11.500 13.500L19 5', info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01', balik: 'M15 5l-7 7 7 7', bawah: 'M6 9.5l6 6 6-6', tik: 'M5 12.500l4.500 4.500L19 7' };
const icon = (k, w) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [a, v] of [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', w || (k === 'lagi' ? '3' : '1.8')], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) e.setAttribute(a, v); e.setAttribute('class', 'svg'); const d = document.createElementNS('http://www.w3.org/2000/svg', 'path'); d.setAttribute('d', SVG[k] || ''); e.append(d); return e; };
const bulat = (k, title, cls, fn) => { const b = mk('button', 'cb' + (cls ? ' ' + cls : '')); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.append(icon(k)); if (fn) b.onclick = guard(fn); return b; };
const PAUTAN = /((?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)])/gi;
const teksPautan = (e, t) => { String(t || '').split(PAUTAN).forEach((x, i) => { if (i % 2) { const a = mk('a', '', x); a.href = /^www\./i.test(x) ? 'https://' + x : x; a.target = '_blank'; a.rel = 'noopener noreferrer'; e.append(a); } else if (x) e.append(x); }); return e; };
const jam = (d) => new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const hariLabel = (d) => { const k = dayKey(d); return k === dayKey(Date.now()) ? 'Hari ini' : k === dayKey(Date.now() - 864e5) ? 'Semalam' : new Date(d).toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }); };
const NAV = [['dashboard', '⌂', 'Dashboard'], ['inbox', '💬', 'Inbox'], ['pipeline', '▦', 'Pipeline'], ['label', '🏷', 'Label WhatsApp'], ['blaster', '➤', 'Message Blaster'], ['followup', '🤖', 'Follow-up AI'], ['ilmu', '🧠', 'Ilmu AI'], ['kempen', '◎', 'Kempen'], ['leads', '👥', 'Leads'], ['peranti', '📱', 'Peranti'], ['iklan', '📊', 'Laporan Iklan'], ['masa', '⏰', 'Kawalan Masa'], ['auto', '⚡', 'Auto-reply'], ['tetapan', '⚙', 'Tetapan']];
// V254: butang ‹ kecilkan menu jadi ikon sahaja; pilihan diingat pada peranti ini (kelas 'mini' dipasang awal dalam wa.html).
(() => {
  const b = $('mt'), root = document.documentElement; if (!b) return;
  const sync = () => { const on = root.classList.contains('mini'); b.title = on ? 'Besarkan menu' : 'Kecilkan menu'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', String(!on)); };
  b.onclick = () => { const on = root.classList.toggle('mini'); try { localStorage.setItem('wa_mini', on ? '1' : '0'); } catch (_) { /* abaikan */ } sync(); };
  sync();
})();
function renderNav() {
  const n = $('nav'); n.replaceChildren();
  for (const [k, ic, t] of NAV) {
    const b = mk('button'); if (k === view) b.className = 'on';
    const si = mk('span', 'ic'); si.append(SVG[k] ? icon(k) : ic); b.append(si, mk('span', 't', t)); b.title = t; b.setAttribute('aria-label', t);
    if (k === 'inbox') { const bd = mk('span', 'badge'); bd.id = 'nav-badge'; bd.hidden = true; b.append(bd); }
    b.onclick = () => go(k); n.append(b);
  }
  if (view !== 'inbox') updateBadge(); // inbox: loadList yang kemas kini
}
async function updateBadge() {
  const { count } = await client.from('wa_contacts').select('id', { count: 'exact', head: true }).gt('unread', 0).eq('opted_out', false);
  const b = $('nav-badge'); if (b) { b.hidden = !count; b.textContent = count > 999 ? '999+' : String(count); }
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
  const st = client.from('wa_sessions').select('session,label,phone,status').then((x) => x, () => ({}));
  try { await VIEWS[v](m); } catch (e) { m.append(mk('p', 'mut', 'Ralat: ' + (e.message || e))); }
  downBanner(m, st);
}
// Banner merah bila mana-mana nombor terputus (dikemas kini oleh watchdog setiap 3 minit)
async function downBanner(m, st) {
  const v0 = view;
  const { data } = await st;
  const down = (data || []).filter((x) => x.status !== 'WORKING');
  if (!down.length || view !== v0 || m.querySelector('.downb')) return;
  const b = mk('div', 'card downb'); b.style.cssText = 'background:color-mix(in srgb,var(--bad) 14%,var(--card));border:1px solid var(--badln);color:var(--bad)';
  const r = mk('div', 'row'); r.append(mk('b', '', '⚠️ Terputus: ' + down.map((x) => x.label + (x.phone ? ' (' + x.phone + ')' : '') + ' – ' + x.status).join(', ')), mk('span', 'sp'));
  if (view !== 'peranti') r.append(btn('Sambung semula →', 'sm', () => go('peranti')));
  b.append(r, mk('div', 'mut', 'AI dan inbox tidak berfungsi untuk nombor ini. Jika status SCAN_QR_CODE, scan QR semula di Peranti.'));
  m.prepend(b);
}

// Pemuatan awal: permintaan dihantar serentak semasa akses disemak, dan digunakan sekali oleh paparan pertama
const warm = {};
const setWarm = (k, p) => { p.catch(() => {}); warm[k] = p; };
const takeWarm = (k, fn) => { const p = warm[k]; delete warm[k]; return p || fn(); };

// ---------- Dashboard ----------
const fetchDash = () => Promise.all([client.rpc('wa_dashboard'), loadSessions()]);
async function vDashboard(m) {
  const [{ data: d, error }] = await takeWarm('dash', fetchDash); if (error) throw error;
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
let ixTanda = () => {}, ixLabel = '', ixFilter = 'all', ixSel = null, ixSess = (() => { try { return sessionStorage.getItem('wa_sess') || ''; } catch (_) { return ''; } })();
let baseReady = false;
async function loadStaff() { if (staff.length) return; const { data } = await client.from('profiles').select('id,full_name').eq('enabled', true); staff = data || []; }
async function loadBase() { await Promise.all([loadSessions(), loadTemplates(), loadLabels().catch(() => []), loadStages().catch(() => {}), loadStaff()]); baseReady = true; }
async function vInbox(m) {
  const seenBefore = Number(ST.get('seen')) || 0;
  const base = takeWarm('base', loadBase);
  if (baseReady) base.catch(() => {}); else await base; // buka semula inbox: papar terus, kemas kini di belakang
  const box = mk('div', 'inbox'); box.id = 'ix';
  const il = mk('div', 'il'), top = mk('div', 'top');
  const t1 = mk('div', 'row'); t1.className = 'lh';
  const ss = sessSelect(true); ss.value = ixSess; ss.onchange = () => { ixSess = ss.value; try { sessionStorage.setItem('wa_sess', ixSess); } catch (_) { /* */ } tandaTapis(); loadList(); };
  const q = mk('input'); q.id = 'ix-q'; q.placeholder = 'Cari perbualan'; let qt; q.oninput = () => { clearTimeout(qt); qt = setTimeout(loadList, 250); };
  const qw = mk('label', 'qw'); qw.append(icon('cari'), q);
  const chips = mk('div', 'chips'); chips.id = 'ix-chips';
  for (const [k, t] of [['all', 'Semua'], ['reply', 'Perlu balas'], ['follow', 'Follow-up'], ['unread', 'Belum baca']]) {
    const b = mk('button', 'chip' + (k === ixFilter ? ' on' : ''), t); b.dataset.k = k;
    b.onclick = () => { ixFilter = k; for (const x of chips.querySelectorAll('[data-k]')) x.classList.toggle('on', x.dataset.k === k); ixTanda(); tutupMenu(); loadList(); }; chips.append(b);
  }
  const lf = mk('select'); lf.id = 'ix-lf'; lf.title = 'Tapis ikut label WhatsApp'; { const o = mk('option', '', '🏷 Semua label'); o.value = ''; lf.append(o); }
  for (const l of Object.values(labelMap)) { if (isPersonal(l.session) || !l.n_chats) continue; const o = mk('option', '', '🏷 ' + l.name + ' (' + l.n_chats + ') · ' + sessLabel(l.session)); o.value = l.session + '|' + l.label_id; lf.append(o); }
  lf.value = [...lf.options].some((o) => o.value === ixLabel) ? ixLabel : (ixLabel = ''); lf.onchange = () => { ixLabel = lf.value; tandaTapis(); loadList(); };
  // label WhatsApp sebagai cip selepas tapisan utama
  const lbl = Object.values(labelMap).filter((l) => !isPersonal(l.session) && l.n_chats).sort((a, b) => b.n_chats - a.n_chats).slice(0, 15);
  for (const l of lbl) { if (l === lbl[0]) chips.append(mk('div', 'mh', 'Label')); const kembar = lbl.some((x) => x !== l && x.name === l.name); const b = mk('button', 'chip lc', l.name + (kembar ? ' · ' + sessLabel(l.session) : '') + ' ' + l.n_chats); b.dataset.l = l.session + '|' + l.label_id; b.onclick = () => { ixLabel = lf.value = ixLabel === b.dataset.l ? '' : b.dataset.l; tandaTapis(); tutupMenu(); loadList(); }; chips.append(b); }
  const tapis = mk('div', 'tapis'); tapis.append(ss); if (lf.options.length > 1) tapis.append(lf); tapis.hidden = !ixSess && !ixLabel;
  const bt = bulat('lagi', 'Pilih nombor & label', '', () => { tapis.hidden = !tapis.hidden; });
  // V268: satu butang buka senarai tapisan ke bawah (bukan leret ke tepi)
  const mb = mk('button', 'mb'), mbt = mk('span', ''); mb.type = 'button'; mb.setAttribute('aria-expanded', 'false'); mb.setAttribute('aria-controls', 'ix-chips'); mb.append(mbt, icon('bawah', '2.2'));
  const mw = mk('div', 'mw'); chips.hidden = true; mw.append(mb, chips);
  const luar = (e) => { if (!mw.contains(e.target)) tutupMenu(); }, esc = (e) => { if (e.key === 'Escape') { tutupMenu(); mb.focus(); } };
  function tutupMenu() { chips.hidden = true; mb.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc); }
  mb.onclick = () => { if (!chips.hidden) return tutupMenu(); chips.hidden = false; chips.scrollTop = 0; mb.setAttribute('aria-expanded', 'true'); document.addEventListener('pointerdown', luar); document.addEventListener('keydown', esc); };
  function tandaTapis() { bt.classList.toggle('ada', !!(ixSess || ixLabel)); for (const x of chips.querySelectorAll('.lc')) x.classList.toggle('on', x.dataset.l === ixLabel); ixTanda(); }
  const bs = bulat('segar', 'Sync chat', 'hj', async () => { bs.classList.add('pusing'); try { await syncAll(); await loadList(); } finally { bs.classList.remove('pusing'); } });
  ixTanda = () => { const a = chips.querySelector('.on[data-k]'), l = chips.querySelector('.lc.on'), t = lf.selectedOptions[0]; const nl = l ? l.textContent : ixLabel && t ? t.textContent.replace(/^🏷 /, '') : ''; mbt.textContent = nl ? (ixFilter === 'all' ? '' : a.textContent + ' · ') + nl : a?.textContent || 'Semua'; mb.classList.toggle('on', ixFilter !== 'all' || !!ixLabel); };
  t1.append(bt, mk('b', '', 'Chats'), bs); tandaTapis();
  top.append(t1, qw, mw, tapis);
  const list = mk('div', 'list'); list.id = 'ix-list';
  il.append(top, list);
  const ir = mk('div', 'ir'); ir.id = 'ix-r'; ir.append(mk('div', 'empty', 'Pilih perbualan untuk lihat mesej'));
  const ip = mk('aside', 'ip'); ip.id = 'ix-p';
  if (ST.get('panel') === '0') box.classList.add('nop');
  box.append(il, ir, ip); m.append(box);
  if (ixRows && ixRowsKey === listKey()) paintList();
  await loadList();
  awayCard(seenBefore).catch(() => {});
  if (ixSel) openChat(ixSel.id);
  timer = setInterval(() => { if (document.hidden) return; loadList(); if (ixSel) openChat(ixSel.id, true); }, 30000);
}
// Hanya lajur yang dipaparkan dalam senarai (butiran penuh dimuat bila chat dibuka)
const LIST_COLS = 'id,session,chat_id,name,phone,last_dir,last_preview,last_msg_at,last_in_at,unread,stage,ad_id,opted_out,ai_temp,tags,follow_up_at,labels,sold_at';
const PAGE = 60; let ixLimit = PAGE, ixRows = null, ixRowsKey = '', listSeq = 0, listSig = '';
const listTerm = () => ($('ix-q')?.value || '').trim().replace(/[%,()]/g, '');
const listKey = () => JSON.stringify([ixSess, listTerm(), ixFilter, ixLabel]);
function fetchList(term, limit) {
  let qy = client.from('wa_contacts').select(LIST_COLS).not('last_msg_at', 'is', null);
  if (ixSess) qy = qy.eq('session', ixSess);
  if (term) qy = qy.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
  if (ixFilter === 'reply') qy = qy.eq('last_dir', 'in').eq('opted_out', false);
  if (ixFilter === 'follow') qy = qy.not('follow_up_at', 'is', null).order('follow_up_at');
  if (ixFilter === 'unread') qy = qy.gt('unread', 0);
  if (ixLabel) { const [ls, li] = ixLabel.split('|'); qy = qy.eq('session', ls).contains('labels', [li]); }
  return qy.order('last_msg_at', { ascending: false }).limit(limit).then((x) => x);
}
async function loadList() {
  if (!$('ix-list')) return;
  const seq = ++listSeq, key = listKey(); if (key !== ixRowsKey) ixLimit = PAGE;
  client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('last_dir', 'in').eq('opted_out', false)
    .then(({ count }) => { const chip = $('ix-chips')?.querySelector('[data-k=reply]'); if (chip && count != null) { chip.textContent = 'Perlu balas ' + count; ixTanda(); } });
  updateBadge();
  const { data, error } = await takeWarm('list', () => fetchList(listTerm(), ixLimit));
  if (seq !== listSeq) return; // ada carian/tapisan lebih baharu
  if (error) { if (!ixRows) $('ix-list')?.replaceChildren(mk('p', 'mut', 'Senarai gagal dimuat. Cuba lagi sekejap.')); return; }
  ixRows = data || []; ixRowsKey = key; paintList();
  ST.set('seen', String(Date.now()));
}
function paintList() {
  const list = $('ix-list'); if (!list) return;
  const data = ixRows || [], sig = JSON.stringify([data, ixSel?.id, ixLimit, Object.keys(labelMap).length, sessions.length, Math.floor(Date.now() / 60000)]);
  if (sig === listSig && list.firstChild) return; // tiada perubahan
  listSig = sig; list.replaceChildren();
  for (const c of data) {
    const d = mk('div', 'ct' + (ixSel?.id === c.id ? ' on' : ''));
    const mid = mk('div'); mid.style.minWidth = '0';
    const atas = mk('div', 'n1'), pv = mk('div', 'pv'), bawah = mk('div', 'n2');
    atas.append(mk('div', 'nm', c.name || c.phone || c.chat_id), mk('div', 'tm' + (c.unread ? ' baru' : ''), fmtT(c.last_msg_at)));
    if (c.last_dir === 'out') pv.append(icon('tik', '2.2'), ' '); pv.append(c.last_preview === MANUAL_TXT ? 'Sudah balas manual' : c.last_preview || '');
    bawah.append(pv); if (c.unread) bawah.append(mk('span', 'un', String(c.unread))); mid.append(atas, bawah);
    const tags = mk('div', 'tg'); tags.append(mk('span', '', sessLabel(c.session) + (c.stage && c.stage !== 'baru' ? ' · ' + stageName(c.stage) : '') + (c.ad_id ? ' · dari iklan' : '')));
    if (c.last_dir === 'in' && !c.opted_out) tags.append(mk('span', 'pill bad', 'Perlu balas · ' + ago(c.last_in_at || c.last_msg_at)));
    if (c.ai_temp && TEMP[c.ai_temp]) tags.append(mk('span', 'pill ' + TEMP[c.ai_temp][1], TEMP[c.ai_temp][0]));
    if ((c.tags || []).includes('perlu-staff')) tags.append(mk('span', 'pill y', '🙋 Perlu staff'));
    if (c.follow_up_at) tags.append(mk('span', 'pill ' + (new Date(c.follow_up_at) <= new Date() ? 'warn' : ''), 'Follow-up ' + fmt(c.follow_up_at)));
    for (const id of (c.labels || []).slice(0, 3)) { const l = labelMap[c.session + '|' + id]; if (l) tags.append(labelChip(l)); }
    if (c.sold_at) tags.append(mk('span', 'pill ok', '✓ Terjual'));
    mid.append(tags);
    d.append(mk('div', 'av', initials(c.name || c.phone)), mid); d.onclick = () => openChat(c.id); list.append(d);
  }
  if (!data.length) { const e = mk('p', 'mut', 'Tiada perbualan.'); e.style.padding = '12px'; list.append(e); }
  if (data.length >= ixLimit) { const more = btn('Tunjuk lagi', 'sm', async () => { ixLimit += 100; await loadList(); }); more.style.cssText = 'display:block;margin:12px auto'; list.append(more); }
}
const MSG_COLS = 'id,direction,body,created_at,auto';
const chatCache = new Map(); // id -> { c, msgs }: chat yang pernah dibuka dipapar serta-merta, kemudian dikemas kini
const fetchMsgs = (c) => client.from('wa_messages').select(MSG_COLS).eq('session', c.session).eq('chat_id', c.chat_id).order('created_at', { ascending: false }).limit(80).then((x) => x);
async function fetchChat(id, row) {
  const cp = client.from('wa_contacts').select('*').eq('id', id).maybeSingle().then((x) => x);
  if (row) { const [{ data: c }, m] = await Promise.all([cp, fetchMsgs(row)]); return { c, msgs: m.data, error: m.error }; }
  const { data: c } = await cp; if (!c) return { c: null };
  const m = await fetchMsgs(c); return { c, msgs: m.data, error: m.error };
}
// V248: balasan staff terus muncul dalam chat; penghantaran (di wa-reply) berjalan di belakang, satu demi satu ikut turutan.
const outbox = new Map(); // id kontak -> [{ text, at, state: 'hantar'|'gagal', err, seen }]
const sending = new Set();
function pendingFor(id, msgs) { // sembunyikan yang barisnya sudah ada dalam pangkalan data (elak nampak dua kali)
  const used = new Set();
  return (outbox.get(id) || []).filter((o) => { if (o.state === 'gagal') return true; const m = msgs.find((x) => x.direction === 'out' && !x.auto && x.body === o.text && !o.seen.has(x.id) && !used.has(x.id)); if (m) used.add(m.id); return !m; });
}
const repaint = (id) => { if (ixSel?.id === id && $('ix-th')?.dataset.id === id) paintMsgs(chatCache.get(id)?.msgs || []); };
function queueSend(c, text) {
  const q = outbox.get(c.id) || []; outbox.set(c.id, q);
  q.push({ text, at: new Date().toISOString(), state: 'hantar', seen: new Set((chatCache.get(c.id)?.msgs || []).map((m) => m.id)) });
  repaint(c.id); const th = $('ix-th'); if (th) th.scrollTop = th.scrollHeight;
  drain(c);
}
let warmAt = 0;
function warmReply() { if (Date.now() - warmAt < 60000) return; warmAt = Date.now(); api('ping', { ping: true }, 'wa-reply').catch(() => {}); } // server siap sedia sebelum Hantar ditekan
async function drain(c) {
  if (sending.has(c.id)) return; sending.add(c.id);
  try {
    for (let o; (o = (outbox.get(c.id) || []).find((x) => x.state === 'hantar'));) {
      try {
        await api('reply', { contact: c.id, text: o.text }, 'wa-reply'); // V249: terus hantar, tanpa "sedang menaip"
        if (ixSel?.id === c.id) await openChat(c.id, true).catch(() => {});
        const q = outbox.get(c.id); q.splice(q.indexOf(o), 1);
      } catch (e) { o.state = 'gagal'; o.err = e.message || String(e); }
      repaint(c.id);
    }
  } finally { sending.delete(c.id); }
  if (ixSel?.id === c.id && $('ix-th')?.dataset.id === c.id) buildChat(ixSel, true);
  loadList();
}
window.addEventListener('beforeunload', (e) => { if (sending.size) { e.preventDefault(); e.returnValue = ''; } });
function paintMsgs(msgs) {
  const th = $('ix-th'); if (!th) return;
  const pend = pendingFor(th.dataset.id, msgs);
  const sig = JSON.stringify([msgs, pend.map((o) => [o.at, o.state])]); if (th.dataset.sig === sig) return;
  const atBottom = !th.dataset.sig || th.scrollHeight - th.scrollTop - th.clientHeight < 80;
  th.dataset.sig = sig; th.replaceChildren();
  let hari = '', arah = '';
  const TANDA = { reply: 'auto-reply', campaign: 'kempen', bot: 'bot lain', ai: 'AI', manual: 'tanda manual' };
  for (const x of [...msgs].reverse()) {
    const k = dayKey(x.created_at); if (k !== hari) { hari = k; arah = ''; th.append(mk('div', 'hari', hariLabel(x.created_at))); }
    const e = mk('div', 'm ' + x.direction + (x.direction !== arah ? ' ekor' : '')); arah = x.direction; teksPautan(e, x.body || '(media)');
    const w = mk('small', '', (TANDA[x.auto] ? TANDA[x.auto] + ' · ' : '') + jam(x.created_at)); w.title = fmt(x.created_at); if (x.direction === 'out') w.append(icon('tik', '2.2')); e.append(w); th.append(e);
  }
  for (const o of pend) {
    const e = teksPautan(mk('div', 'm out ekor'), o.text); e.append(mk('small', '', o.state === 'gagal' ? '⚠ Gagal dihantar: ' + o.err : '🕓 Menghantar…'));
    if (o.state === 'gagal') {
      const id = th.dataset.id, row = mk('div', 'row'); row.style.cssText = 'gap:6px;margin-top:6px';
      row.append(btn('Cuba lagi', 'sm', () => { const c = ixSel; if (c?.id !== id) return; o.state = 'hantar'; o.seen = new Set((chatCache.get(id)?.msgs || []).map((m) => m.id)); repaint(id); drain(c); }),
        btn('Buang', 'sm', () => { const q = outbox.get(id) || []; q.splice(q.indexOf(o), 1); repaint(id); }));
      e.append(row);
    }
    th.append(e);
  }
  if (!msgs.length && !pend.length) th.append(mk('p', 'mut', 'Belum ada mesej disimpan. Tekan Sync untuk tarik sejarah chat.'));
  if (atBottom) th.scrollTop = th.scrollHeight;
}
function chatLoading(row) {
  const hd = mk('div', 'hd'), r = mk('div', 'row'), back = bulat('balik', 'Kembali', 'back'); back.onclick = () => { if (history.state?.c) history.back(); else closeChat(); };
  r.append(back, mk('div', 'av', initials(row?.name || row?.phone)), mk('b', '', row?.name || row?.phone || '')); hd.append(r);
  $('ix-r')?.replaceChildren(hd, mk('div', 'empty', 'Memuatkan mesej…')); $('ix-p')?.replaceChildren();
}
async function openChat(id, quiet) {
  if (view !== 'inbox') return;
  const shown = () => ixSel?.id === id && $('ix-th')?.dataset.id === id;
  const row = (ixRows || []).find((x) => x.id === id), hit = chatCache.get(id);
  const wasOpen = $('ix')?.classList.contains('open') && ixSel?.id === id;
  if (!shown()) {
    ixSel = hit?.c || row || { id }; $('ix')?.classList.add('open'); ST.set('chat', id);
    if (hit) { buildChat(hit.c); paintMsgs(hit.msgs); } else chatLoading(row);
    paintList();
  }
  if (!quiet && !wasOpen && !openChat.fromPop) history.pushState({ v: 'inbox', c: id }, '', navUrl('inbox', id));
  const { c, msgs, error } = await takeWarm('chat:' + id, () => fetchChat(id, row || (hit && hit.c)));
  if (view !== 'inbox' || ixSel?.id !== id) return; // pengguna sudah buka chat lain
  if (!c) { if (!shown()) closeChat(); return; }
  ixSel = c;
  if (!shown()) buildChat(c);
  else if (hit && !quiet && JSON.stringify(hit.c) !== JSON.stringify(c) && !$('ix-p')?.contains(document.activeElement)) { const draft = $('ix-ta')?.value || ''; buildChat(c); if (draft) $('ix-ta').value = draft; }
  if (error) { if (!hit) $('ix-th')?.replaceChildren(mk('p', 'mut', 'Mesej gagal dimuat. Cuba lagi sekejap.')); return; }
  paintMsgs(msgs || []);
  chatCache.delete(id); chatCache.set(id, { c, msgs: msgs || [] }); if (chatCache.size > 40) chatCache.delete(chatCache.keys().next().value);
  if (c.unread) { if (row) row.unread = 0; paintList(); client.from('wa_contacts').update({ unread: 0 }).eq('id', c.id).then(() => updateBadge()); }
}
function closeChat() { $('ix')?.classList.remove('open', 'showp'); ixSel = null; ST.set('chat', null); }
window.addEventListener('popstate', async (e) => {
  const st = e.state || { v: new URLSearchParams(location.search).get('v') || 'dashboard' };
  const v = VIEWS[st.v] ? st.v : 'dashboard';
  if (v !== view || !$('main').firstChild) await go(v, true);
  if (v === 'inbox') { if (st.c) { openChat.fromPop = true; try { await openChat(st.c, true); } finally { openChat.fromPop = false; } } else closeChat(); }
});
// V250: di telefon, chat memenuhi skrin dan kotak taip + Hantar terapung di bawah (ikut naik atas papan kekunci).
const PHONE = matchMedia('(max-width:900px)');
(() => {
  const vv = window.visualViewport, root = document.documentElement; if (!vv) return;
  // V251: iPhone abaikan user-scalable=no untuk cubitan, jadi halang di sini juga.
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  let raf = 0, fullW = 0, fullH = 0;
  const apply = () => { raf = 0;
    if (vv.scale > 1.05) return; // pengguna sedang zoom sendiri
    if (Math.abs(vv.width - fullW) > 1) { fullW = vv.width; fullH = 0; } fullH = Math.max(fullH, vv.height);
    const th = $('ix-th'), bottom = th && th.scrollHeight - th.scrollTop - th.clientHeight < 80;
    root.style.setProperty('--vvh', Math.round(vv.height) + 'px'); root.style.setProperty('--vvt', Math.max(0, Math.round(vv.offsetTop)) + 'px');
    const el = document.activeElement; root.classList.toggle('kb', el?.id === 'ix-ta' && (vv.height < 520 || vv.height < fullH * 0.78));
    if (bottom) th.scrollTop = th.scrollHeight;
  };
  const q = () => { if (!raf) raf = requestAnimationFrame(apply); };
  vv.addEventListener('resize', q); vv.addEventListener('scroll', q); document.addEventListener('focusin', q); document.addEventListener('focusout', q); apply();
})();
function buildChat(c, headOnly) {
  const ir = $('ix-r'); if (!headOnly) ir.replaceChildren();
  const hd = mk('div', 'hd'), r1 = mk('div', 'row'); r1.style.flexWrap = 'nowrap';
  const back = bulat('balik', 'Kembali', 'back'); back.onclick = () => { if (history.state?.c) history.back(); else closeChat(); };
  const nm = mk('div'); nm.style.cssText = 'min-width:0;flex:1'; const nb = mk('b', '', c.name || c.phone || c.chat_id); nb.style.cssText = 'display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  nm.append(nb, mk('div', 'mut', (c.phone || '') + ' · 📱 ' + sessLabel(c.session) + (c.opted_out ? ' · berhenti langganan' : '') + (c.ad_title || c.ad_id ? ' · iklan: ' + (c.ad_title || c.ad_id) : '')));
  // peringkat sekarang + butang pantas ke peringkat seterusnya (gaya Murpati: New › Contacted)
  const sc = mk('div', 'row'); sc.style.cssText = 'gap:6px;flex-wrap:nowrap';
  const cur = c.stage || 'baru', fi = FLOW.indexOf(cur), nx = fi >= 0 && fi < FLOW.length - 1 ? FLOW[fi + 1] : null;
  sc.append(mk('span', 'pill ' + (cur === 'beli' ? 'ok' : cur === 'tak_jadi' ? 'bad' : 'y'), '● ' + stageName(cur)));
  if (nx && !isPersonal(c.session)) sc.append(btn('› ' + stageName(nx), 'sm', async () => { await setStage(c.id, nx); await reopen(c.id); }));
  const info = bulat('info', 'Butiran pelanggan'); info.onclick = () => { const ix = $('ix'); if (!ix) return; if (matchMedia('(min-width:1560px)').matches) { ix.classList.toggle('nop'); ST.set('panel', ix.classList.contains('nop') ? '0' : '1'); } else ix.classList.toggle('showp'); };
  r1.append(back, mk('div', 'av', initials(c.name || c.phone)), nm, sc, info);
  const r5 = mk('div', 'row'), aiPill = mk('span', 'pill', '🤖 …');
  client.rpc('wa_ai_on').then(({ data: on }) => {
    if (!on) { aiPill.className = 'pill bad'; aiPill.textContent = '🤖 AI chatbot DIMATIKAN – hidupkan di Tetapan'; }
    else if (aiPaused(c)) { aiPill.className = 'pill warn'; aiPill.textContent = '🤖 AI dimatikan untuk chat ini' + (new Date(c.ai_paused_until).getFullYear() > 2090 ? '' : ' hingga ' + fmt(c.ai_paused_until)); }
    else { aiPill.className = 'pill ok'; aiPill.textContent = '🤖 AI aktif untuk chat ini'; }
  });
  r5.append(aiPill);
  if ((c.tags || []).includes('perlu-staff')) r5.append(mk('span', 'pill y', '🙋 Perlu staff'));
  r5.append(mk('span', 'sp'));
  // V247: dibalas di luar sistem -> tanda sudah balas; padam chat (owner sahaja)
  const manual = c.last_dir === 'out' && c.last_preview === MANUAL_TXT;
  const tanda = async (on) => { const { error } = await client.rpc('wa_chat_mark_replied', { p_contact: c.id, p_on: on }); if (error) throw error; await reopen(c.id); };
  if (c.last_dir === 'in' || (c.tags || []).includes('perlu-staff')) r5.append(btn('✓ Sudah balas', 'pri sm', () => tanda(true)));
  else if (manual) r5.append(btn('↩ Belum balas', 'sm', () => tanda(false)));
  if (isOwner) { const del = btn('🗑 Padam', 'sm', async () => {
    if (!confirm('Padam semua mesej chat ' + (c.name || c.phone || c.chat_id) + ' dari sistem?\n\nTak boleh dibatalkan. Chat dalam telefon tidak terpadam.')) return;
    del.disabled = true;
    try { const { error } = await client.rpc('wa_chat_delete', { p_contact: c.id }); if (error) throw error; } finally { del.disabled = false; }
    chatCache.delete(c.id); const viaBack = history.state?.c; closeChat(); $('ix-r')?.replaceChildren(mk('div', 'empty', 'Chat dipadam. Pilih perbualan lain.')); $('ix-p')?.replaceChildren();
    if (viaBack) history.back(); loadList();
  }); del.title = 'Padam chat dari sistem'; r5.append(del); }
  r5.append(aiPaused(c)
    ? btn('Hidupkan AI', 'sm', async () => { const t = (c.tags || []).filter((x) => x !== 'perlu-staff'); const { error } = await client.from('wa_contacts').update({ ai_paused_until: null, tags: t }).eq('id', c.id); if (error) throw error; await reopen(c.id); })
    : btn('Matikan AI', 'sm', async () => { const u = '2099-12-31T00:00:00.000Z'; const { error } = await client.from('wa_contacts').update({ ai_paused_until: u }).eq('id', c.id); if (error) throw error; await reopen(c.id); }));
  hd.append(r1, r5);
  if (c.ai_note) { const n = mk('div', 'mut nota', '📝 ' + c.ai_note); n.style.fontSize = '12px'; n.onclick = () => n.classList.toggle('penuh'); hd.append(n); }
  if (headOnly) { ir.querySelector('.hd')?.replaceWith(hd); return; } // kekalkan kotak taip & papan kekunci
  const th = mk('div', 'thread'); th.id = 'ix-th'; th.dataset.id = c.id;
  const comp = mk('div', 'comp'), ta = mk('textarea'); ta.id = 'ix-ta'; ta.rows = 1; ta.placeholder = 'Taip balasan'; ta.title = 'Enter = hantar, Shift+Enter = baris baharu';
  const grow = () => { const b = th.scrollHeight - th.scrollTop - th.clientHeight < 80; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 132) + 'px'; if (b) th.scrollTop = th.scrollHeight; }; ta.addEventListener('input', grow);
  ta.addEventListener('focus', warmReply); warmReply();
  const tp = mk('select', 'tpl'); tp.title = 'Templat mesej'; const o0 = mk('option', '', 'Templat mesej'); o0.value = ''; tp.append(o0);
  for (const t of templates) { const o = mk('option', '', t.name); o.value = t.id; tp.append(o); }
  tp.onchange = () => { const t = templates.find((x) => x.id === tp.value); if (t) insertAt(ta, fillJs(t.body, c.name)); tp.value = ''; grow(); };
  const send = bulat('hantar', 'Hantar', 'hj hs');
  send.onclick = () => { const t = ta.value.trim(); if (!t) return; ta.value = ''; grow(); ta.focus(); queueSend(c, t); };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send.click(); } });
  const r4 = mk('div', 'row cr'); r4.append(tp, mk('span', 'sp'), send);
  comp.append(ta, r4); ir.append(hd, th, comp);
  buildPanel(c);
}
// bina semula kepala chat + panel dengan data terkini (kekalkan teks yang sedang ditaip)
async function reopen(id) {
  const draft = $('ix-ta')?.value || '';
  const { data: c2 } = await client.from('wa_contacts').select('*').eq('id', id).maybeSingle();
  if (c2 && ixSel?.id === id) { ixSel = c2; buildChat(c2); if (chatCache.has(id)) paintMsgs(chatCache.get(id).msgs); if (draft && $('ix-ta')) $('ix-ta').value = draft; }
  await openChat(id, true); loadList();
}

// ---------- Panel butiran pelanggan (gaya Murpati) ----------
function buildPanel(c) {
  const p = $('ix-p'); if (!p) return; p.replaceChildren();
  const personal = isPersonal(c.session);
  const upd = async (patch) => { const { error } = await client.from('wa_contacts').update(patch).eq('id', c.id); if (error) throw error; Object.assign(c, patch); };
  const card = (icon, title) => { const d = mk('div', 'pcard'), h = mk('div', 'ph'); h.append(mk('span', 'pi', icon), mk('b', '', title)); d.append(h); return d; };
  // Kepala: nama, nombor, pintasan Mesej / Nota / Ingatkan
  const top = mk('div', 'ptop'), tl = mk('div', 'row'); tl.style.flexWrap = 'nowrap';
  const tn = mk('div'); tn.style.cssText = 'min-width:0;flex:1'; const tb = mk('b', '', c.name || c.phone || c.chat_id); tb.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  tn.append(tb, mk('div', 'mut', c.phone || c.chat_id), mk('div', 'mut', c.last_in_at ? 'Dalam Leads anda' : 'Belum pernah mesej kedai'));
  const x = mk('button', 'btn sm px', '×'); x.title = 'Tutup butiran'; x.onclick = () => $('ix')?.classList.remove('showp');
  tl.append(mk('div', 'av', initials(c.name || c.phone)), tn, x);
  const acts = mk('div', 'pacts');
  acts.append(btn('💬 Mesej', 'sm', () => { $('ix')?.classList.remove('showp'); $('ix-ta')?.focus(); }), btn('📝 Nota', 'sm', () => { $('ix-note')?.scrollIntoView({ block: 'center' }); $('ix-note')?.focus(); }), btn('⏰ Ingatkan', 'sm', () => { $('ix-fu')?.scrollIntoView({ block: 'center' }); $('ix-fu')?.focus(); }));
  top.append(tl, acts); p.append(top);

  if (!personal) {
    // Jualan: nilai deal + tanda terjual
    const sale = card('💰', 'Jualan'), dbox = mk('div', 'deal'), dl = mk('div'); dl.style.cssText = 'min-width:0;flex:1';
    const dv = mk('input'); dv.type = 'number'; dv.min = '0'; dv.step = '0.01'; dv.inputMode = 'decimal'; dv.placeholder = '0.00'; dv.value = c.deal_value ?? ''; dv.title = 'Nilai deal (RM)';
    const dr = mk('div', 'row'); dr.style.cssText = 'flex-wrap:nowrap;gap:6px'; dr.append(mk('b', '', 'RM'), dv);
    dl.append(mk('div', 'mut', 'Nilai deal'), dr);
    dv.onchange = guard(async () => { const v = dv.value === '' ? null : Number(dv.value); if (v != null && (!Number.isFinite(v) || v < 0 || v > 9999999)) throw new Error('Nilai deal tidak sah.'); await upd({ deal_value: v }); loadMonth(); });
    dbox.append(dl, c.sold_at
      ? btn('✓ Terjual', 'sm', async () => { if (!confirm('Batalkan tanda terjual untuk ' + (c.name || c.phone) + '?')) return; await setStage(c.id, 'booking'); await reopen(c.id); })
      : btn('Tanda terjual', 'pri sm', async () => { if (!(Number(c.deal_value) > 0) && !confirm('Nilai deal masih kosong. Tanda terjual juga?')) return; await setStage(c.id, 'beli'); await reopen(c.id); }));
    sale.append(dbox); if (c.sold_at) sale.append(mk('div', 'mut', 'Terjual pada ' + fmt(c.sold_at) + '. Tekan butang untuk batal.'));
    // Peringkat + bar kemajuan
    const st = mk('select'); st.style.width = '100%'; for (const [k, t] of STAGES) { const o = mk('option', '', t); o.value = k; st.append(o); } st.value = c.stage || 'baru';
    if (st.value !== (c.stage || 'baru')) { const o = mk('option', '', c.stage); o.value = c.stage; st.append(o); st.value = c.stage; }
    st.onchange = guard(async () => { await setStage(c.id, st.value); await reopen(c.id); });
    const fi = FLOW.indexOf(c.stage || 'baru'), bar = mk('div', 'pbar'), fill = mk('i'); fill.style.width = (fi >= 0 ? (fi + 1) / FLOW.length * 100 : c.stage === 'tak_jadi' ? 100 : 0) + '%'; if (c.stage === 'tak_jadi') fill.style.background = 'var(--bad)'; if (c.stage === 'beli') fill.style.background = 'var(--ok)'; bar.append(fill);
    const ends = mk('div', 'row'); ends.style.cssText = 'justify-content:space-between'; ends.append(mk('span', 'mut', stageName('baru')), mk('span', 'mut', fi < 0 && c.stage !== 'tak_jadi' ? 'Peringkat tersuai' : stageName('beli')));
    const sl = mk('div', 'mut', 'Peringkat'); sl.style.marginTop = '10px';
    sale.append(sl, st, bar, ends);
    // Tahap minat (manual; AI juga kemas kini bila ia membalas)
    const wl = mk('div', 'mut', 'Tahap minat'); wl.style.marginTop = '10px';
    const wr = mk('div', 'row'); wr.style.gap = '6px';
    for (const [k, t] of [['sejuk', '❄ Sejuk'], ['suam', '☀ Suam'], ['panas', '🔥 Panas']]) { const b = mk('button', 'chip' + (c.ai_temp === k ? ' on' : ''), t); b.onclick = guard(async () => { await upd({ ai_temp: c.ai_temp === k ? null : k }); buildPanel(c); loadList(); }); wr.append(b); }
    sale.append(wl, wr); if (!c.ai_temp) sale.append(mk('div', 'mut', 'Belum ditetapkan. Pilih satu, atau biar AI yang baca.'));
    p.append(sale);
    // Bulan ini
    const mon = card('🎯', 'Bulan ini'); mon.id = 'ix-mon'; mon.append(mk('div', 'mut', 'Memuatkan…')); p.append(mon); loadMonth();
  }
  // Langkah seterusnya: peringatan follow-up
  const nxt = card('🚩', 'Langkah seterusnya'), fu = mk('input'); fu.id = 'ix-fu'; fu.type = 'datetime-local'; fu.title = 'Tarikh & masa follow-up'; fu.style.width = '100%'; if (c.follow_up_at) fu.value = toLocalInput(c.follow_up_at);
  fu.onchange = guard(async () => { await upd({ follow_up_at: fu.value ? new Date(fu.value).toISOString() : null }); buildPanel(c); loadList(); });
  nxt.append(mk('div', 'mut', c.follow_up_at ? (new Date(c.follow_up_at) <= new Date() ? '⚠ Follow-up tertunggak' : 'Peringatan follow-up ditetapkan') : '+ Tetapkan peringatan follow-up'), fu);
  if (c.follow_up_at) { const done = btn('✓ Follow-up selesai', 'sm', async () => {
    const patch = { follow_up_at: null };
    if (!['booking', 'beli'].includes(c.stage)) { patch.tags = (c.tags || []).filter((t) => t !== 'perlu-staff'); } // selepas follow-up, AI sambung jawab balasan pelanggan
    await upd(patch); await reopen(c.id);
  }); done.style.marginTop = '8px'; nxt.append(done); }
  p.append(nxt);
  // Label WhatsApp Business pada chat ini
  const lbAll = personal ? [] : Object.values(labelMap).filter((l) => l.session === c.session);
  if (lbAll.length) {
    const lc = card('🏷', 'Label WhatsApp'), lr = mk('div', 'row'), msg = mk('div', 'mut', 'Tekan untuk letak atau buang label. Telefon ikut bertukar.'); lr.style.cssText = 'gap:6px;flex-wrap:wrap';
    for (const l of lbAll) {
      const on = (c.labels || []).includes(l.label_id), e = mk('button', 'pill lb lbt' + (on ? ' on' : ''), (on ? '✓ ' : '') + l.name);
      e.type = 'button'; e.title = l.name; e.setAttribute('aria-pressed', String(on)); if (l.color_hex) e.style.setProperty('--lc', l.color_hex);
      e.onclick = guard(async () => {
        const bs = lr.querySelectorAll('button'); bs.forEach((x) => { x.disabled = true; }); msg.textContent = (on ? 'Membuang' : 'Meletak') + ' label "' + l.name + '"…';
        try { await api('label_chat', { session: c.session, chat_id: c.chat_id, label_id: l.label_id, on: !on }); await reopen(c.id); }
        catch (err) { msg.textContent = 'Label tidak bertukar.'; throw err; } finally { bs.forEach((x) => { x.disabled = false; }); }
      });
      lr.append(e);
    }
    lc.append(lr, msg); top.after(lc); // V269: label di bahagian atas sekali
  }
  // Nota dalaman
  const nc = card('📝', 'Nota'), nt = mk('textarea'); nt.id = 'ix-note'; nt.rows = 3; nt.maxLength = 4000; nt.placeholder = 'Nota dalaman untuk staff (pelanggan tak nampak)'; nt.value = c.note || '';
  const ns = mk('div', 'mut', ''); nt.onchange = guard(async () => { await upd({ note: nt.value.trim() || null }); ns.textContent = 'Disimpan ' + fmtT(Date.now()); });
  nc.append(nt, ns); p.append(nc);
  // Butiran
  const det = card('🪪', 'Butiran'), dl2 = mk('div', 'pdl');
  const row = (k, v) => { const a = mk('span', 'mut', k), b = typeof v === 'string' ? mk('span', '', v) : v; dl2.append(a, b); };
  const sess = sessions.find((s) => s.session === c.session);
  row('Sumber', c.ad_title || c.ad_id ? 'Iklan: ' + (c.ad_title || c.ad_id) : c.source === 'import' ? 'Import' : 'Peranti (auto-tangkap)');
  row('Peranti', sessLabel(c.session) + (sess?.phone ? ' · ' + sess.phone : ''));
  row('Chat pertama', c.first_in_at ? fmt(c.first_in_at) : '-');
  row('Mesej terakhir', c.last_msg_at ? fmt(c.last_msg_at) : '-');
  const as = mk('select'); as.title = 'Assign kepada staff'; as.style.width = '100%';
  for (const s of [{ id: '', full_name: '— tiada —' }, ...staff]) { const o = mk('option', '', s.full_name || 'Staff'); o.value = s.id; as.append(o); }
  as.value = c.assigned_to || ''; as.onchange = guard(async () => { await upd({ assigned_to: as.value || null }); });
  row('Ditugaskan', as);
  det.append(dl2);
  const tr = mk('div', 'row'), tags = mk('input'); tr.style.cssText = 'margin-top:10px;flex-wrap:nowrap'; tags.value = (c.tags || []).join(', '); tags.placeholder = 'tag, dipisah koma'; tags.style.cssText = 'flex:1;min-width:0';
  tr.append(tags, btn('Simpan tag', 'sm', async () => {
    const t = [...new Set(tags.value.split(',').map((v) => v.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 12);
    await upd({ tags: t }); tags.value = t.join(', '); loadList();
  }));
  det.append(tr);
  if (c.phone) client.from('tiktok_leads').select('id,status').eq('phone', c.phone).limit(1).then(({ data }) => {
    if (!data?.length) return; const L = { new: 'Baharu', contacted: 'Dihubungi', interested: 'Berminat', closed: 'Selesai', not_interested: 'Tidak berminat' };
    const a = mk('a', 'btn sm', 'TikTok Lead: ' + (L[data[0].status] || data[0].status)); a.href = '/tiktok-leads.html'; a.style.marginTop = '10px'; det.append(a);
  });
  p.append(det);
}
async function loadMonth() {
  const { data: d, error } = await client.rpc('wa_month_sales'); const mon = $('ix-mon'); if (!mon) return;
  const h = mon.firstChild; mon.replaceChildren(h);
  if (error || !d) { mon.append(mk('div', 'mut', 'Tak dapat muat angka bulan ini.')); return; }
  const bulan = new Date().toLocaleDateString('ms-MY', { timeZone: TZ, month: 'long' });
  const line = (dot, t, v) => { const r = mk('div', 'row'); r.style.cssText = 'flex-wrap:nowrap;justify-content:space-between;margin-top:6px;font-size:14px'; const l = mk('span', '', ''); const i = mk('i', 'dot'); i.style.background = dot; l.append(i, ' ' + t); r.append(l, mk('b', '', rm(v))); return r; };
  mon.append(line('var(--ok)', 'Terjual bulan ini', d.closed), line('var(--mut)', 'Belum terjual', d.open));
  const tb = mk('div', 'ptarget');
  if (d.target > 0) {
    const pct = Math.min(100, Math.round(d.closed / d.target * 100)), bar = mk('div', 'pbar'), f = mk('i'); f.style.width = pct + '%'; f.style.background = 'var(--ok)'; bar.append(f);
    tb.append(mk('div', '', 'Sasaran ' + bulan + ': ' + rm(d.target)), bar, mk('div', 'mut', pct + '% tercapai · baki ' + rm(Math.max(0, d.target - d.closed))));
  } else tb.append(mk('div', 'mut', 'Tetapkan sasaran ' + bulan + ' untuk lihat sejauh mana anda dari sasaran.'));
  if (isOwner) { const b = btn(d.target > 0 ? 'Ubah sasaran' : 'Tetapkan sasaran ' + bulan, d.target > 0 ? 'sm' : 'pri sm', async () => {
    const v = prompt('Sasaran jualan bulan ini (RM). Kosongkan untuk buang sasaran.', d.target > 0 ? String(d.target) : ''); if (v === null) return;
    const n = v.trim() === '' ? null : Number(v.replace(/[^0-9.]/g, '')); if (n != null && !Number.isFinite(n)) throw new Error('Angka tidak sah.');
    const { error: e2 } = await client.rpc('wa_month_target_set', { p_target: n }); if (e2) throw e2; loadMonth();
  }); b.style.marginTop = '8px'; tb.append(b); }
  mon.append(tb, mk('div', 'mut', `${d.new_with_value} daripada ${Number(d.new_chats).toLocaleString('en-MY')} chat baharu bulan ini ada nilai deal`));
}

// ---------- Ringkasan "semasa anda tiada" (gaya Murpati) ----------
async function awayCard(last) {
  const now = Date.now(), shown = Number(ST.get('away')) || 0;
  if (now - shown < 3 * 3600e3 || (last && now - last < 3600e3)) return; // paling kerap 3 jam sekali, dan hanya selepas tiada sekurang-kurangnya 1 jam
  const since = new Date(Math.max(last || 0, now - 24 * 3600e3));
  const { data: d, error } = await client.rpc('wa_away_summary', { p_since: since.toISOString() });
  if (error || !d || !d.wrote || view !== 'inbox') return;
  ST.set('away', String(now));
  const hr = Number(new Date().toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }));
  const greet = hr < 12 ? 'Selamat pagi' : hr < 15 ? 'Selamat tengah hari' : hr < 19 ? 'Selamat petang' : 'Selamat malam';
  const ov = mk('div', 'ov'), box = mk('div', 'aw'), close = () => ov.remove();
  const hero = mk('div', 'awh'), x = mk('button', 'awx', '×'); x.onclick = close;
  hero.append(x, mk('small', '', fmt(d.since) + ' hingga ' + fmt(now)), mk('h2', '', greet + ', ' + ((me.full_name || '').split(' ')[0] || '')), mk('p', '', `Semasa anda tiada, ${d.wrote} orang menghantar mesej.`));
  const body = mk('div', 'awb'), g = mk('div', 'awg');
  for (const [n, t] of [[d.wrote, 'orang menghantar mesej'], [d.waiting, 'menunggu balasan anda'], [d.new_customers, 'pelanggan baharu']]) { const s = mk('div', 'stat box'); s.append(mk('b', '', String(n)), mk('span', '', t)); g.append(s); }
  body.append(g);
  if (d.list?.length) {
    const w = mk('div', 'stat box'); w.style.marginTop = '12px'; const wt = mk('b', '', 'Masih menunggu sejak anda tiada'); wt.style.cssText = 'font-size:15px;margin-bottom:6px'; w.append(wt);
    for (const it of d.list) { const r = mk('button', 'awr'); r.append(mk('span', 'av', initials(it.name)), mk('b', '', it.name), mk('span', 'mut', 'sejak ' + (dayKey(it.at) === dayKey(Date.now()) ? fmtT(it.at) : fmt(it.at)))); r.onclick = () => { close(); openChat(it.id); }; w.append(r); }
    if (d.waiting_since > d.list.length) w.append(mk('div', 'mut', 'dan ' + (d.waiting_since - d.list.length) + ' lagi'));
    body.append(w);
  }
  const foot = mk('div', 'row'); foot.style.marginTop = '14px';
  if (d.waiting) foot.append(btn(`Jawab ${d.waiting} yang menunggu →`, 'pri', () => { close(); ixFilter = 'reply'; for (const c of $('ix-chips')?.children || []) c.classList.toggle('on', c.dataset.k === 'reply'); loadList(); }));
  foot.append(btn('Nanti', '', close)); body.append(foot);
  box.append(hero, body); ov.append(box); ov.onclick = (e) => { if (e.target === ov) close(); }; document.body.append(ov);
}

// ---------- Label WhatsApp (gaya Murpati: label pada telefon -> peringkat lead) ----------
let lbSess = '';
async function vLabel(m) {
  await Promise.all([loadSessions(), loadStages()]);
  const all = await loadLabels();
  const biz = sessions.filter((s) => !isPersonal(s.session));
  if (!biz.some((s) => s.session === lbSess)) lbSess = (biz.find((s) => all.some((l) => l.session === s.session)) || biz[0] || {}).session || '';
  const ses = sessSelect(false, true); ses.value = lbSess; ses.onchange = () => { lbSess = ses.value; go('label'); };
  const status = mk('span', 'mut', '');
  const sync = isOwner && lbSess && btn('⟳ Tarik sekarang', '', async () => { sync.disabled = true; status.textContent = 'Menarik label…'; try { const r = await api('labels_sync', { session: lbSess }); alert(`${r.labels} label ditarik dan ${r.matched} chat dipadankan.` + (r.unknown ? `\n${r.unknown} chat berlabel belum dapat dikenal pasti nombornya (nombor tersembunyi); ia akan dipadankan bila pelanggan itu mesej lagi atau selepas tarik semula.` : '') + (r.failed ? `\nSenarai chat untuk ${r.failed} label gagal dibaca. Cuba tarik sekali lagi.` : '')); } finally { sync.disabled = false; } go('label'); });
  m.append(head('Label WhatsApp', 'Terus bekerja dalam WhatsApp Business pada telefon. Bila label itu diletak pada chat, peringkat lead pelanggan di sini ikut berubah. Label ditarik dan dipadankan sendiri; tak perlu tekan apa-apa.', biz.length > 1 && ses, sync));
  if (!lbSess) { m.append(mk('p', 'mut', 'Tiada nombor bisnes bersambung. Sambung nombor di Peranti dahulu.')); return; }
  const mine = all.filter((l) => l.session === lbSess);
  const c = mk('div', 'card'); c.style.maxWidth = '900px';
  c.append(mk('b', '', 'Padankan label dengan peringkat lead'), mk('p', 'mut', 'Di kiri ialah label pada telefon anda (WhatsApp Business), paling sibuk dahulu. Di kanan, peringkatnya dalam sistem (tukar hanya jika perlu).'));
  const ex = mk('div', 'lbex'), e1 = mk('div', 'stat box'), e2 = mk('div', 'stat box');
  e1.append(mk('small', '', '📱 PADA TELEFON'), mk('span', '', 'Anda tag chat Ali sebagai "lulus loan" dalam WhatsApp Business'));
  e2.append(mk('small', '', '▦ DALAM SISTEM'), mk('span', '', 'Peringkat lead Ali jadi "lulus loan" dan kadnya bergerak dalam Pipeline'));
  ex.append(e1, mk('b', '', '→'), e2); c.append(ex);
  if (!mine.length) {
    c.append(mk('p', '', 'Belum ada label ditarik untuk nombor ini.'), mk('p', 'mut', 'Label ditarik sendiri setiap 30 minit. Label hanya wujud pada akaun WhatsApp Business.'), status); m.append(c); return;
  }
  const fresh = !mine.some((l) => l.enabled); // kali pertama: tanda 7 label paling banyak chat, seperti Murpati
  if (fresh) c.append(mk('p', 'mut', 'Kami telah tanda 7 label yang paling banyak chat. Buang tanda pada label yang bukan sebahagian daripada cara anda menjual: label seperti "Keluarga" berguna pada telefon tetapi bukan peringkat lead.'));
  const hdr = mk('div', 'lbrow lbh'); hdr.append(mk('span', '', ''), mk('span', 'mut', 'LABEL PADA TELEFON'), mk('span', '', ''), mk('span', 'mut', 'PERINGKAT LEAD DALAM SISTEM')); c.append(hdr);
  const rows = [];
  mine.forEach((l, i) => {
    const r = mk('div', 'lbrow'), cb = mk('input'); cb.type = 'checkbox'; cb.disabled = !isOwner; cb.checked = fresh ? i < 7 && l.n_chats > 0 : l.enabled;
    const nm = mk('div'); nm.style.minWidth = '0'; const dot = mk('i', 'dot'); if (l.color_hex) dot.style.background = l.color_hex; nm.append(dot, ' ', mk('b', '', l.name), ' ', mk('span', 'mut', l.n_chats + ' chat'));
    const sel = mk('select'); sel.style.width = '100%';
    const same = STAGES.find(([, t]) => t.toLowerCase() === l.name.trim().toLowerCase());
    if (!same) { const o = mk('option', '', 'Cipta baharu: ' + l.name); o.value = '__new'; sel.append(o); }
    for (const [k, t] of STAGES) { const o = mk('option', '', t); o.value = k; sel.append(o); }
    { const o = mk('option', '', 'Tag sahaja: #' + (tagOf(l.name) || 'label')); o.value = ''; sel.append(o); }
    sel.value = l.enabled ? (l.stage || '') : same ? same[0] : '__new';
    const sync2 = () => { sel.disabled = !isOwner || !cb.checked; r.classList.toggle('off', !cb.checked); }; cb.onchange = sync2; sync2();
    r.append(cb, nm, mk('span', 'mut', '→'), sel); c.append(r); rows.push({ l, cb, sel });
  });
  if (isOwner) {
    const f = mk('div', 'row'); f.style.marginTop = '14px';
    f.append(btn('Simpan & guna pada chat sedia ada', 'pri', async () => {
      const items = rows.map(({ l, cb, sel }) => ({ label_id: l.label_id, enabled: cb.checked, stage: sel.value || null, new_name: l.name }));
      const nNew = items.filter((x) => x.enabled && x.stage === '__new').length, nOn = items.filter((x) => x.enabled).length;
      if (!confirm(`Simpan padanan untuk ${nOn} label?` + (nNew ? `\n\n${nNew} peringkat baharu akan dicipta dalam Pipeline.` : '') + '\n\nChat yang sudah ada label ini akan dipindah ke peringkat yang dipilih.')) return;
      const r = await api('labels_save', { session: lbSess, items }); await loadStages();
      alert(`Disimpan. ${r.applied} chat dikemas kini.`); go('label');
    }), status);
    c.append(f);
  }
  c.append(mk('p', 'mut', 'Bila satu chat ada beberapa label, label yang paling jarang digunakan menentukan peringkatnya. Chat yang ada label tidak dimasukkan dalam Follow-up AI; AI chatbot masih membalas seperti biasa.'));
  m.append(c);
}

// ---------- Pipeline ----------
async function vPipeline(m) {
  await loadSessions();
  m.append(head('Pipeline', 'Gerakkan pelanggan ikut peringkat jualan. Seret kad atau tukar peringkat; tekan kad untuk buka chat.'));
  const { data } = await client.from('wa_contacts').select('id,name,phone,stage,last_preview,last_msg_at,session,ad_id').not('last_in_at', 'is', null).order('last_msg_at', { ascending: false }).limit(800);
  const board = mk('div', 'board');
  const move = async (id, k) => { await setStage(id, k); go('pipeline'); };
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
  w.append(h, mk('p', 'sub', 'Taip mesej, pilih penerima, dan sistem hantar berperingkat (batch + rehat) dalam masa promosi (Kawalan Masa) sahaja.'));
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
  m.append(head('Follow-up AI', 'AI baca chat lama setiap pelanggan dan tulis mesej susulan khas untuk dia. Pratonton dahulu, kemudian hantar berperingkat. Pelanggan yang ada label WhatsApp sentiasa dilangkau.'));
  if (!isOwner) { m.append(mk('p', 'mut', 'Hanya owner.')); return; }
  const autoP = autoFollowupCard(m);
  m.append(mk('h3', '', 'Follow-up manual (sekali jalan)'));
  const c = mk('div', 'card'), ses = sessSelect(false, true), days = mk('input'), goal = mk('textarea'), cnt = mk('b', 'pill y'), out = mk('div');
  days.type = 'number'; days.value = 3; days.style.width = '70px';
  goal.rows = 2; goal.placeholder = 'Tujuan follow-up (pilihan). Cth: promosi hujung minggu deposit RM0, stok Axia baru masuk, ajak datang test drive.';
  const boxes = {}; const st = mk('div', 'row');
  for (const [k, t] of STAGES.slice(0, 4)) { const l = mk('label', 'mut'), b = mk('input'); b.type = 'checkbox'; b.checked = k !== 'booking'; boxes[k] = b; l.append(b, ' ' + t); st.append(l); b.onchange = () => count(); }
  const stages = () => Object.keys(boxes).filter((k) => boxes[k].checked);
  const count = async () => { // V228: tolak pelanggan yang baru dapat follow-up / masih menunggu dalam kempen lain
    const { data: n } = await client.rpc('wa_followup_manual_count', { p_session: ses.value, p_stages: stages(), p_days: +days.value || 0 });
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
    if (!confirm(`Mulakan Follow-up AI kepada ${n} pelanggan melalui ${sessLabel(ses.value)}?\n\nAI tulis mesej berbeza untuk setiap orang dan langkau pelanggan yang tidak sesuai, yang baru dapat follow-up (auto atau manual) atau yang masih menunggu dalam kempen lain. Hantaran: ${bs.value} mesej, rehat ${rs.value} minit, jarak ${g1.value}–${g2.value} minit, dalam waktu operasi.`)) return;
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
  await Promise.all([autoP, count()]);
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
    const [{ data: a }, { data: n }] = await Promise.all([client.from('wa_auto_followup').select('*').eq('session', ses.value).maybeSingle(), client.rpc('wa_auto_followup_count', { p_session: ses.value })]);
    const x = a || { enabled: false, stages: ['berminat', 'nego', 'booking'], silent_days: 3, daily_max: 30, run_hour: 10, gap_days: 7, max_tries: 2, goal: '' };
    on.checked = !!x.enabled; days.value = x.silent_days; max.value = x.daily_max; hour.value = x.run_hour; gap.value = x.gap_days; tries.value = x.max_tries; goal.value = x.goal || '';
    for (const k in boxes) boxes[k].checked = (x.stages || []).includes(k);
    info.textContent = x.last_run ? `Jalan terakhir: ${new Date(x.last_run).toLocaleDateString('ms-MY', { timeZone: TZ, day: 'numeric', month: 'short' })} · ${x.last_count ?? 0} pelanggan dijadualkan` : 'Belum pernah dijalankan.';
    cnt.textContent = a ? (n ?? 0) + ' pelanggan layak sekarang' : 'Simpan tetapan dahulu';
  };
  m.append(c);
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
  m.append(head('Auto-reply', 'Balasan automatik ikut kata kunci atau di luar masa AI chat (Kawalan Masa). Sekali setiap pelanggan dalam 6 jam; pelanggan yang taip STOP tidak dibalas.'));
  if (isOwner) {
    const c = mk('div', 'card'), lb = mk('input'), kw = mk('input'), rp = mk('textarea'), ow = mk('input');
    lb.placeholder = 'Label (cth. Harga)'; kw.placeholder = 'kata kunci: harga, berapa, price'; kw.style.flex = '1'; rp.rows = 3; rp.placeholder = 'Balasan. {nama} = nama pelanggan, {Hai|Salam} = variasi'; ow.type = 'checkbox';
    const ol = mk('label', 'mut'); ol.append(ow, ' hanya luar masa AI chat (kata kunci boleh kosong)');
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
    r.append(mk('b', '', a.label), mk('span', 'pill ' + (a.active ? 'ok' : ''), a.active ? 'aktif' : 'mati'), mk('span', 'mut', a.only_outside_hours ? 'luar masa AI chat' : a.keywords.join(', ')), mk('span', 'sp'));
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
    try { const j = await api('knowledge_learn', {}); alert(j.items ? `AI belajar ${j.items} perkara baharu daripada ${j.chats} chat: ${j.used || 0} terus dipakai, ${j.items - (j.used || 0)} tunggu kelulusan.` : `Tiada ilmu baharu daripada ${j.chats} chat sejak kali terakhir.`); go('ilmu'); }
    finally { learnB.disabled = false; learnB.textContent = '🔄 Belajar sekarang'; }
  });
  m.append(head('🧠 Ilmu AI', 'Setiap jam AI baca chat yang staff balas sendiri dan catat ilmu baharu. Harga & stok sentiasa ikut katalog.', learnB));
  const { data: ks } = await client.rpc('wa_knowledge_auto_get');
  { const c0 = mk('div', 'card'), lb = mk('label', 'row'), cb = mk('input'); cb.type = 'checkbox'; cb.checked = ks !== false; lb.style.cssText = 'gap:8px;font-weight:600'; lb.append(cb, 'Guna ilmu baharu secara automatik');
    cb.onchange = guard(async () => { const { error: e } = await client.rpc('wa_knowledge_auto_set', { p_on: cb.checked }); if (e) { cb.checked = !cb.checked; throw e; } });
    c0.append(lb, mk('p', 'mut', 'Ilmu biasa terus dipakai oleh AI. Ilmu tentang wang, deposit, waranti, janji, rekod kredit atau yang bercanggah tetap menunggu kelulusan anda. Matikan jika mahu luluskan semuanya sendiri.')); m.append(c0); }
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
      const d = mk('div', '', k.content); d.style.flex = '1'; if (k.source === 'auto' && !k.decided_by) d.append(' ', mk('span', 'pill y', '🤖 belajar sendiri · ' + fmt(k.created_at)));
      r.append(d, btn('Edit', 'sm', async () => { const v = prompt('Edit ilmu:', k.content); if (v == null || !v.trim()) return; await set(k.id, 'approved', v); go('ilmu'); }),
        btn('Padam', 'sm bad', async () => { if (!confirm('Padam ilmu ini? AI tidak akan guna lagi.')) return; const { error: e } = await client.rpc('wa_knowledge_delete', { p_id: k.id }); if (e) throw e; go('ilmu'); }));
      kc.append(r);
    }
  }
  m.append(kc);
}

// ---------- Tetapan ----------
// V238: Kawalan Masa – promosi, AI chat dan mesej borang TikTok
const HARI = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'];
const jam12 = (t) => { const [h, mi] = t.split(':').map(Number); if (h % 24 === 0 && !mi) return '12 tengah malam'; if (h === 12 && !mi) return '12 tengah hari'; return (h % 12 || 12) + (mi ? '.' + String(mi).padStart(2, '0') : '') + (h < 12 ? ' pagi' : h < 14 ? ' tengah hari' : h < 19 ? ' petang' : ' malam'); };
function dalamJadual(x, at = new Date()) {
  const d = new Date(at.getTime() + 8 * 3600e3), hm = d.toISOString().slice(11, 16), w = d.getUTCDay();
  return x.start < x.end ? x.days.includes(w) && hm >= x.start && hm < x.end : (x.days.includes(w) && hm >= x.start) || (x.days.includes((w + 6) % 7) && hm < x.end);
}
function sambungBila(x) { // masa jadual buka seterusnya
  const now = Date.now(); for (let i = 1; i <= 8 * 48; i++) { const t = new Date(Math.ceil(now / 18e5) * 18e5 + (i - 1) * 18e5); if (dalamJadual(x, t)) { const [sh, sm] = x.start.split(':').map(Number), d = new Date(t.getTime() + 8 * 3600e3), hariIni = new Date(now + 8 * 3600e3).toISOString().slice(0, 10) === d.toISOString().slice(0, 10); return (hariIni ? 'hari ini' : HARI[d.getUTCDay()]) + ' ' + jam12(String(sh).padStart(2, '0') + ':' + String(sm).padStart(2, '0')); } } return '';
}
function masaCard({ title, desc, x, overnight, simpan, extra }) {
  const c = mk('div', 'card km'), h = mk('div', 'row'), pill = mk('span', 'pill'), sw = mk('label', 'kmsw'), on = mk('input'); on.type = 'checkbox'; on.checked = !!x.on; on.setAttribute('aria-label', 'Hidupkan ' + title); sw.append(on, mk('i'));
  h.style.flexWrap = 'nowrap'; h.append(mk('b', '', title), pill, mk('span', 'sp'), sw);
  const body = mk('div', 'kmb'), full = mk('input'), fl = mk('label', 'row'); full.type = 'checkbox'; full.checked = x.start === '00:00' && x.end === '24:00'; fl.append(full, mk('span', '', '24 jam')); fl.style.cssText = 'gap:8px;min-height:44px;width:fit-content;cursor:pointer';
  const st = mk('input'), en = mk('input'), tm = mk('div', 'kmt'); st.type = en.type = 'time'; st.value = full.checked ? '09:00' : x.start; en.value = full.checked ? '21:00' : x.end === '24:00' ? '00:00' : x.end;
  const f = (t, el) => { const l = mk('label'); l.append(mk('small', 'mut', t), el); return l; }; tm.append(f('Mula', st), f('Tamat', en));
  const picked = new Set(x.days), ds = mk('div', 'kmd');
  HARI.forEach((n, i) => { const b = mk('button', picked.has(i) ? 'on' : '', n); b.type = 'button'; b.setAttribute('aria-pressed', String(picked.has(i))); b.onclick = () => { picked.has(i) ? picked.delete(i) : picked.add(i); b.className = picked.has(i) ? 'on' : ''; b.setAttribute('aria-pressed', String(picked.has(i))); ubah(); }; ds.append(b); });
  const info = mk('p', 'mut'), msg = mk('span', 'mut'); msg.setAttribute('role', 'status');
  const nilai = () => ({ on: on.checked, days: [...picked].sort(), start: full.checked ? '00:00' : st.value, end: full.checked || en.value === '00:00' ? '24:00' : en.value });
  let saved = { ...x };
  const status = () => { const b = saved.on && dalamJadual(saved); pill.className = 'pill ' + (!saved.on ? 'bad' : b ? 'ok' : 'warn'); pill.textContent = !saved.on ? 'DIMATIKAN' : b ? 'SEDANG JALAN' : 'BERHENTI'; info.textContent = !saved.on ? 'Tiada mesej dihantar sehingga anda hidupkan semula.' : b ? (saved.start === '00:00' && saved.end === '24:00' ? 'Jalan 24 jam pada hari yang dipilih.' : 'Berhenti pada ' + jam12(saved.end) + '.') : 'Sambung semula ' + sambungBila(saved) + '.'; };
  const ubah = () => { tm.hidden = full.checked; body.classList.toggle('off', !on.checked); msg.textContent = 'Belum disimpan'; };
  on.onchange = full.onchange = st.oninput = en.oninput = ubah;
  const save = btn('Simpan', 'pri', async () => {
    const v = nilai(); if (!v.days.length) throw new Error('Pilih sekurang-kurangnya satu hari.');
    if (!v.start || !v.end || v.start === v.end) throw new Error('Pilih masa mula dan tamat yang berbeza.');
    if (!overnight && v.start > v.end) throw new Error('Masa tamat mesti selepas masa mula.');
    if (!overnight && v.on && (v.start < '08:00' || v.end > '22:00') && !confirm(`Mesej akan dihantar antara ${jam12(v.start)} dan ${jam12(v.end)}.\n\nMesej promosi awal pagi atau lewat malam boleh buat pelanggan block atau report nombor. Teruskan?`)) return;
    save.disabled = true; msg.textContent = 'Menyimpan…';
    try { await simpan(v); saved = v; status(); msg.textContent = '✓ Disimpan'; } catch (e) { msg.textContent = 'Gagal disimpan.'; throw e; } finally { save.disabled = false; }
  });
  const act = mk('div', 'row'); act.style.marginTop = '12px'; act.append(save, msg);
  body.append(mk('small', 'mut', 'Hari'), ds, fl, tm); c.append(h, mk('p', 'mut', desc), info); if (extra) c.append(extra); c.append(body, act);
  tm.hidden = full.checked; body.classList.toggle('off', !on.checked); status(); return c;
}
// V241: berapa lama AI tunggu sebelum jawab
const lama = (s) => (s < 60 ? s + ' saat' : s % 60 ? (s / 60).toFixed(1).replace('.0', '') + ' minit' : s / 60 + ' minit');
function tungguCard(kini) {
  const c = mk('div', 'card km'), h = mk('div', 'row'), pill = mk('span', 'pill y'), g = mk('div', 'kmp'), msg = mk('span', 'mut'); msg.setAttribute('role', 'status');
  const n = mk('input'), save = btn('Simpan', 'pri', async () => { const v = Number(n.value); if (!(v >= 1 && v <= 120)) throw new Error('Taip antara 1 dan 120 minit.'); await simpan(Math.round(v * 60)); });
  n.type = 'number'; n.min = 1; n.max = 120; n.inputMode = 'numeric'; n.placeholder = 'Minit'; n.setAttribute('aria-label', 'Berapa minit'); n.style.cssText = 'width:110px;min-height:44px;font-size:16px';
  const pilih = [15, 30, 60, 120, 180, 300, 600, 900], bs = pilih.map((s) => { const b = mk('button', '', lama(s)); b.type = 'button'; b.onclick = guard(() => simpan(s)); g.append(b); return b; });
  const papar = () => { pill.textContent = lama(kini); bs.forEach((b, i) => { const on = pilih[i] === kini; b.className = on ? 'on' : ''; b.setAttribute('aria-pressed', String(on)); }); n.value = kini >= 60 && !pilih.includes(kini) ? kini / 60 : ''; };
  const simpan = async (s) => { bs.forEach((b) => { b.disabled = true; }); msg.textContent = 'Menyimpan…'; try { const { error } = await client.rpc('wa_ai_tunggu_set', { p_saat: s }); if (error) throw error; kini = s; papar(); msg.textContent = '✓ Disimpan'; } catch (e) { msg.textContent = 'Gagal disimpan.'; throw e; } finally { bs.forEach((b) => { b.disabled = false; }); } };
  const r = mk('div', 'row'); r.style.marginTop = '12px'; r.append(mk('span', 'mut', 'Masa lain'), n, mk('span', 'mut', 'minit'), save);
  h.append(mk('b', '', '⏱️ AI tunggu sebelum jawab'), pill, msg);
  c.append(h, mk('p', 'mut', 'Masa untuk staff jawab dulu. Jika staff jawab dalam tempoh ini, AI tak jawab. Dikira dari mesej terakhir pelanggan, untuk semua nombor termasuk peribadi.'), g, r); papar(); return c;
}
async function vMasa(m) {
  m.append(head('Kawalan Masa', 'Tetapkan bila mesej promosi dan AI chat berjalan. Waktu Malaysia.'));
  if (!isOwner) { m.append(mk('p', 'mut', 'Hanya owner.')); return; }
  const [{ data: d, error }, { data: tg }, { data: tk }] = await Promise.all([client.rpc('wa_masa_get'), client.rpc('wa_ai_tunggu_get'), client.rpc('tiktok_auto_status').then((r) => r, () => ({}))]);
  if (error || !d) throw error || new Error('Tetapan masa gagal dibaca.');
  const set = (kind) => async (v) => { const { error: e } = await client.rpc('wa_masa_set', { p_kind: kind, p_on: v.on, p_days: v.days, p_start: v.start, p_end: v.end === '24:00' ? '00:00' : v.end }); if (e) throw e; };
  const w = mk('div'); w.style.maxWidth = '640px';
  w.append(tungguCard(Number(tg) || 15));
  w.append(masaCard({ title: '📣 Mesej promosi', desc: 'Follow-up AI, kempen dan Message Blaster.', x: d.promo, simpan: set('promo'), extra: d.menunggu ? mk('p', '', d.menunggu + ' pelanggan sedang menunggu giliran. Bila masa tamat, hantaran berhenti dan sambung semula pada masa mula.') : null }));
  w.append(masaCard({ title: '🤖 AI chat', desc: 'AI membalas pelanggan di nombor perniagaan. Di luar masa ini AI senyap dan staff balas sendiri. Boleh melepasi tengah malam, contohnya 6 petang hingga 9 pagi.', x: d.ai, overnight: true, simpan: set('ai') }));
  if (tk) w.append(masaCard({ title: '🎵 Mesej borang TikTok', desc: 'Mesej automatik kepada orang yang isi borang TikTok.', x: { on: tk.auto_enabled, days: (tk.auto_days || []).map(Number), start: tk.auto_start, end: tk.auto_end }, simpan: async (v) => {
    const { error: e } = await client.rpc('tiktok_auto_settings_set', { p_enabled: v.on, p_days: v.days, p_start: v.start, p_end: v.end, p_max: tk.auto_max_followups, p_link: tk.auto_link_enabled, p_mode: tk.auto_mode }); if (e) throw e; } }));
  w.append(mk('p', 'mut', 'Mesej yang masuk semasa AI berhenti tidak dibalas AI secara automatik bila ia hidup semula; ia kekal dalam Inbox di bawah "Perlu balas".'));
  m.append(w);
}

async function vTetapan(m) {
  m.append(head('Tetapan', 'Waktu operasi dan templat mesej.'));
  if (!isOwner) { m.append(mk('p', 'mut', 'Hanya owner.')); return; }
  const [{ data: s }] = await Promise.all([client.rpc('wa_settings_get'), loadSessions(), loadTemplates()]);
  const ai = mk('div', 'card'), aiOn = mk('input'), aiEx = mk('textarea'), aiLim = mk('input');
  aiOn.type = 'checkbox'; aiOn.checked = !!s.ai_enabled; aiEx.rows = 5; aiEx.value = s.ai_extra || ''; aiLim.type = 'number'; aiLim.value = s.ai_daily_limit || 300; aiLim.style.width = '90px';
  aiEx.placeholder = 'Maklumat tambahan untuk AI (pilihan). Cth: promosi bulan ini, syarat deposit, cara AI patut sapa pelanggan, loghat yang dibenarkan.';
  const aiL = mk('label'); aiL.style.cssText = 'display:flex;gap:8px;align-items:center;font-weight:600'; aiL.append(aiOn, 'Hidupkan AI chatbot (mod penuh)');
  const aiR = mk('div', 'row'); aiR.style.marginTop = '8px';
  aiR.append(mk('span', 'mut', 'Balasan AI: tanpa had'), mk('span', 'sp'), btn('Simpan AI', 'pri', async () => { const { error } = await client.rpc('wa_ai_set', { p_enabled: aiOn.checked, p_extra: aiEx.value, p_limit: +aiLim.value }); if (error) throw error; const { data: on } = await client.rpc('wa_ai_on'); aiSt.className = 'pill ' + (on ? 'ok' : 'bad'); aiSt.textContent = on ? 'HIDUP' : 'MATI'; alert(on ? 'AI chatbot DIHIDUPKAN. Ia akan membalas mesej pelanggan yang masuk selepas ini.' : 'AI chatbot dimatikan.'); }));
  const aiSt = mk('span', 'pill ' + (s.ai_enabled ? 'ok' : 'bad'), s.ai_enabled ? 'HIDUP' : 'MATI'); const aiH = mk('div', 'row'); aiH.append(mk('b', '', '🤖 AI chatbot'), aiSt);
  ai.append(aiH, mk('p', 'mut', 'AI membalas setiap mesej pelanggan guna stok yang diterbitkan dalam katalog, tanya keperluan, label panas/suam/sejuk dan gerakkan Pipeline. Ia serah kepada staff (tag perlu-staff) bila pelanggan minta diskaun, nak tempah, minta gambar atau soalan di luar pengetahuan. Bila staff balas sendiri (dari sini atau telefon), AI senyap sehingga pelanggan mesej semula, kemudian AI sambung. Untuk matikan AI pada satu chat, buka chat itu dan tekan Matikan AI; ia kekal mati sehingga dihidupkan semula.'), aiL, aiEx, aiR);
  m.append(ai);
  // --- AI ikut nombor ---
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
      await loadSessions();
      alert('Disimpan: ' + x.label + ' = ' + (prof.value === 'peribadi' ? 'Peribadi' : 'Perniagaan') + ', AI ' + (en.checked ? 'AKTIF' : 'MATI') + (prof.value === 'peribadi' && en.checked && !sessAi[x.session]?.guide ? '.\n\nNota: nombor ini belum ada panduan gaya sendiri. Jalankan "Belajar dari chat lama" untuk nombor ini dahulu supaya AI tiru gaya anda.' : '.'));
    }));
    pc.append(r1, per);
  }
  m.append(pc);
  // --- Amaran terputus ---
  const ac = mk('div', 'card'), ap = mk('input'); ap.value = s.alert_phone || ''; ap.placeholder = 'cth. 60146081909'; ap.style.width = '180px';
  const ar = mk('div', 'row'); ar.append(mk('span', 'mut', 'Hantar ke nombor'), ap, mk('span', 'sp'), btn('Simpan', 'pri', async () => { const { error } = await client.rpc('wa_alert_phone_set', { p_phone: ap.value }); if (error) throw error; alert(ap.value.trim() ? 'Mesej akan dihantar ke ' + ap.value.trim() + '.' : 'Amaran dan mesej permohonan staff dimatikan.'); }));
  ac.append(mk('b', '', '🔔 Nombor WhatsApp owner (booking sewa, permohonan staff & amaran)'), mk('p', 'mut', 'Setiap booking kereta sewa serta permohonan cuti, advance dan tuntutan staff dihantar terus ke nombor ini, dan bila diluluskan atau ditolak, staff terima WhatsApp daripada nombor ini. Sistem juga semak semua nombor setiap 3 minit. Jika sesi berhenti, ia cuba sambung semula sendiri. Jika masih terputus lebih 5 minit (atau perlu scan QR), mesej WhatsApp amaran dihantar ke nombor ini daripada nombor lain yang masih bersambung, dan mesej sekali lagi bila sudah pulih. Kosongkan untuk matikan.'), ar);
  m.append(ac);
  // --- Belajar dari chat lama ---
  const lc = mk('div', 'card'), gTa = mk('textarea'), prog = mk('p', 'mut');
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
  { const k = mk('div', 'card'), kr = mk('div', 'row'); kr.append(mk('span', 'mut', 'Masa promosi dan AI chat kini di halaman sendiri.'), mk('span', 'sp'), btn('Buka Kawalan Masa', 'pri', async () => go('masa'))); k.append(mk('b', '', '⏰ Waktu operasi'), kr); m.append(k); }
  const t = mk('div', 'card'), tn = mk('input'), tb = mk('textarea'); tn.placeholder = 'Nama templat (cth. Harga Axia)'; tb.rows = 4; tb.placeholder = 'Isi mesej. Guna {nama} dan {Hai|Salam}.'; tb.style.marginTop = '8px';
  t.append(mk('b', '', 'Templat mesej'), mk('p', 'mut', 'Digunakan dalam Inbox (balasan pantas) dan Message Blaster.'), tn, tb,
    btn('Simpan templat', 'pri', async () => { if (!tn.value.trim() || !tb.value.trim()) throw new Error('Isi nama dan mesej.'); const { error } = await client.from('wa_templates').insert({ name: tn.value.trim(), body: tb.value.trim() }); if (error) throw error; go('tetapan'); }));
  for (const x of templates) { const r2 = mk('div', 'row'); r2.style.cssText = 'padding:10px 0;border-top:1px solid var(--ln);margin-top:10px'; const d = mk('div'); d.style.flex = '1'; d.append(mk('b', '', x.name), mk('div', 'mut', x.body)); r2.append(d, btn('Padam', 'sm bad', async () => { if (confirm('Padam templat?')) { await client.from('wa_templates').delete().eq('id', x.id); go('tetapan'); } })); t.append(r2); }
  m.append(t);
}

const VIEWS = { masa: vMasa, label: vLabel, ilmu: vIlmu, followup: vFollowup, dashboard: vDashboard, inbox: vInbox, pipeline: vPipeline, blaster: vBlaster, kempen: vKempen, leads: vLeads, peranti: vPeranti, iklan: vIklan, auto: vAuto, tetapan: vTetapan };

// ---------- Realtime: chat masuk serta-merta ----------
let rtTimer = null, rtDirty = false;
function liveRefresh() {
  if (document.hidden) { rtDirty = true; return; } // tab tak dilihat: kemas kini bila dibuka semula
  if (rtTimer) return; // paling kerap sekali setiap 400 ms walaupun mesej masuk bertalu-talu
  rtTimer = setTimeout(() => { rtTimer = null; if (view !== 'inbox' || !$('ix-list')) { updateBadge(); return; } loadList(); if (ixSel) openChat(ixSel.id, true); }, 400);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && rtDirty) { rtDirty = false; liveRefresh(); } });

(async () => {
  const { data: { session } } = await client.auth.getSession();
  if (!session) { $('main').replaceChildren(mk('p', '', 'Sila log masuk di sistem dahulu, kemudian buka semula halaman ini.')); return; }
  const qs = new URLSearchParams(location.search);
  let start = qs.get('v') || ST.get('view'); if (!VIEWS[start]) start = 'dashboard';
  const chat = start === 'inbox' ? (qs.get('c') || ST.get('chat')) : null;
  // Hantar permintaan data serentak dengan semakan akses. Tanpa akses, RLS pulangkan kosong dan tiada apa dipapar.
  if (start === 'inbox') { setWarm('base', loadBase()); setWarm('list', fetchList('', PAGE)); if (chat) setWarm('chat:' + chat, fetchChat(chat)); }
  if (start === 'dashboard') setWarm('dash', fetchDash());
  if (['pipeline', 'followup', 'leads', 'tetapan', 'peranti', 'blaster'].includes(start)) setWarm('sess', fetchSess());
  const stagesP = start === 'inbox' ? null : loadStages().catch(() => {});
  const { data: p } = await client.from('profiles').select('id,full_name,role,enabled,permissions').eq('id', session.user.id).maybeSingle();
  me = p; isOwner = p?.enabled === true && p.role === 'owner';
  if (!(isOwner || (p?.enabled === true && p.permissions?.wa === true))) { $('main').replaceChildren(mk('p', '', 'Anda tiada akses ke modul WhatsApp. Minta owner benarkan.')); return; }
  await stagesP;
  const who = $('who'); const wb = mk('b', '', p.full_name || ''); wb.dataset.i = initials(p.full_name); wb.title = p.full_name || ''; who.append(wb, mk('span', '', isOwner ? 'Owner' : 'Staff'));
  client.channel('wa-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_messages' }, liveRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_contacts' }, liveRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_labels' }, () => { loadLabels().catch(() => {}); })
    .subscribe();
  history.replaceState({ v: start }, '', navUrl(start));
  view = start; await go(start, true);
  if (chat) { history.pushState({ v: 'inbox', c: chat }, '', navUrl('inbox', chat)); openChat.fromPop = true; try { await openChat(chat, true); } finally { openChat.fromPop = false; } }
})();
