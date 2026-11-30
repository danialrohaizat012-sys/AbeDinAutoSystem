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
    const type = r.channel === 'manual' ? 'WhatsApp manual' : r.auto ? ({ link: 'Auto · pautan', first: 'Auto · mesej pertama' }[r.kind] || 'Auto susulan') : 'Hantar WAHA' + (r.sent_by_name ? ' · ' + niceName(r.sent_by_name) : '');
    row.append(mk('span', 'sd-time', fmtHour(r.created_at)), mk('span', 'sd-name', r.lead_name || '—'), mk('span', 'sd-phone', r.phone || ''), mk('span', 'sd-type t-' + (r.channel === 'manual' ? 'manual' : r.auto ? 'auto' : 'waha'), type));
    // Butang WhatsApp kecil: buka chat pelanggan untuk follow up
    if (/^\+601\d{8,9}$/.test(r.phone || '')) {
      const wa = mk('a', 'sd-wa'); wa.href = 'https://wa.me/' + r.phone.slice(1); wa.target = '_blank'; wa.rel = 'noopener noreferrer';
      wa.setAttribute('aria-label', 'WhatsApp ' + (r.lead_name || r.phone)); wa.title = 'Buka WhatsApp ' + (r.lead_name || '');
      wa.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2.1.7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
      row.append(wa);
    }
    list.append(row);
  }
  if (data.length >= 300) list.append(mk('p', 'sd-empty', 'Memaparkan 300 terkini.'));
}
