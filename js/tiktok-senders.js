// TikTok Lead – jalur penghantar di bahagian atas: WAHA dan setiap staff.
// Kiraan hari ini / semalam / total, dan butiran setiap hantaran (jam, lead, jenis).
// Owner nampak semua; staff lain hanya nampak diri sendiri (dikawal oleh RPC).
let client = null, open = '', period = 'today', stats = [], seq = 0;
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmtWhen = (d) => new Date(d).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const fmtHour = (d) => new Date(d).toLocaleTimeString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false });
const PERIOD = { today: 'Hari ini', yesterday: 'Semalam', all: 'Semua' };

export async function init(c) { client = c; await refresh(); }

export async function refresh() {
  const host = $('senders'); if (!host || !client) return;
  const { data, error } = await client.rpc('tiktok_sender_stats');
  if (error) { host.hidden = true; return; }
  stats = data || [];
  host.hidden = !stats.length;
  paintStrip();
  if (open) loadDetail();
}

function paintStrip() {
  const strip = $('senders-strip'); strip.replaceChildren();
  for (const s of stats) {
    const b = mk('button', 'sender' + (s.sender_key === 'waha' ? ' is-waha' : '') + (open === s.sender_key ? ' on' : ''));
    b.type = 'button'; b.setAttribute('aria-expanded', String(open === s.sender_key));
    b.append(mk('span', 'nm', s.sender_key === 'waha' ? 'WAHA' : niceName(s.sender_name)), mk('span', 'n', String(s.today)));
    b.title = `${s.sender_name}: hari ini ${s.today}, semalam ${s.yesterday}, total ${s.total}`;
    b.onclick = () => { open = open === s.sender_key ? '' : s.sender_key; period = 'today'; paintStrip(); loadDetail(); };
    strip.append(b);
  }
}
// "MUHAMMAD LUQMAN BIN AZMI" → "Luqman"
function niceName(n) {
  const parts = String(n || 'Staff').replace(/\s+/g, ' ').trim().split(' ');
  const skip = /^(mohd|muhd|muhammad|mohamad|mohammad|md|nur|nurul|siti|ahmad|abdul|wan|nik|che|tengku|ku|haji|hj)$/i;
  let i = 0; while (i < parts.length - 1 && skip.test(parts[i]) && i < 2) i++;
  const w = parts[i] || 'Staff';
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

async function loadDetail() {
  const box = $('senders-detail');
  if (!open) { box.hidden = true; box.replaceChildren(); return; }
  const s = stats.find((x) => x.sender_key === open);
  if (!s) { open = ''; box.hidden = true; return; }
  box.hidden = false; box.replaceChildren();

  const head = mk('div', 'sd-head');
  const close = mk('button', 'icon-btn', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Tutup butiran');
  close.onclick = () => { open = ''; paintStrip(); loadDetail(); };
  head.append(mk('strong', null, s.sender_key === 'waha' ? 'WAHA (hantar automatik & butang Hantar WAHA)' : s.sender_name), close);

  const tiles = mk('div', 'sd-tiles');
  for (const [k, v] of [['today', s.today], ['yesterday', s.yesterday], ['all', s.total]]) {
    const t = mk('button', 'sd-tile' + (period === k ? ' on' : '')); t.type = 'button';
    t.append(mk('b', null, String(v)), mk('small', null, PERIOD[k]));
    t.onclick = () => { period = k; loadDetail(); };
    tiles.append(t);
  }
  const sub = mk('p', 'sd-sub', (s.sender_key === 'waha' && Number(s.auto_today) ? `Termasuk ${s.auto_today} auto susulan hari ini · ` : '') + (s.last_at ? 'Terakhir: ' + fmtWhen(s.last_at) : ''));
  const list = mk('div', 'sd-list'); list.textContent = 'Memuatkan...';
  box.append(head, tiles, sub, list);

  const my = ++seq;
  const { data, error } = await client.rpc('tiktok_sender_sends', { p_key: open, p_period: period, p_limit: 300 });
  if (my !== seq) return;
  list.replaceChildren();
  if (error) { list.textContent = 'Gagal: ' + error.message; return; }
  if (!data.length) { list.append(mk('p', 'sd-empty', `Tiada hantaran ${PERIOD[period].toLowerCase()}.`)); return; }
  let lastDay = '';
  for (const r of data) {
    const day = new Date(r.created_at).toLocaleDateString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short' });
    if (period === 'all' && day !== lastDay) { list.append(mk('h5', 'sd-day', day)); lastDay = day; }
    const row = mk('div', 'sd-row');
    const type = r.channel === 'manual' ? 'WhatsApp manual' : r.auto ? (r.kind === 'link' ? 'Auto · pautan' : 'Auto susulan') : 'Hantar WAHA' + (r.sent_by_name ? ' · ' + niceName(r.sent_by_name) : '');
    row.append(mk('span', 'sd-time', fmtHour(r.created_at)), mk('span', 'sd-name', r.lead_name || '—'), mk('span', 'sd-phone', r.phone || ''), mk('span', 'sd-type t-' + (r.channel === 'manual' ? 'manual' : r.auto ? 'auto' : 'waha'), type));
    list.append(row);
  }
  if (data.length >= 300) list.append(mk('p', 'sd-empty', 'Memaparkan 300 terkini.'));
}
