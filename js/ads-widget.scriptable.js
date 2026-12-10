// Abe Din Ads: widget iPhone (app Scriptable). Baca sahaja.
// Jalankan sekali dalam Scriptable untuk tampal kunci widget.
const API = 'https://buzpdyvvoiqgbeventwm.supabase.co/rest/v1/rpc/ada_ads_widget';
const PUBLIC_KEY = 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0';
const PAGE = 'https://abedinauto.my/app.html?admin=1&page=marketingads';
const SLOT = 'ada_ads_widget_key';

async function askKey() {
  const a = new Alert();
  a.title = 'Kunci widget';
  a.message = 'Tampal kunci dari Analisis Facebook Ads > Lanjutan > Widget iPhone.';
  a.addSecureTextField('Kunci');
  a.addAction('Simpan');
  a.addCancelAction('Batal');
  if (await a.presentAlert() === -1) return;
  const k = a.textFieldValue(0).trim();
  if (k) Keychain.set(SLOT, k);
}

async function load() {
  const files = FileManager.local();
  const cache = files.joinPath(files.documentsDirectory(), 'ada-ads-widget.json');
  try {
    const req = new Request(API);
    req.method = 'POST';
    req.headers = { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' };
    req.body = JSON.stringify({ p_key: Keychain.get(SLOT) });
    req.timeoutInterval = 15;
    const data = JSON.parse(await req.loadString());
    if (!data || !data.accounts) return { error: 'Kunci tidak sah. Buka skrip dalam Scriptable.' };
    files.writeString(cache, JSON.stringify(data));
    return data;
  } catch (e) {
    if (files.fileExists(cache)) return { ...JSON.parse(files.readString(cache)), offline: true };
    return { error: 'Tiada sambungan.' };
  }
}

// Total stays empty when nothing is reported; empty is never shown as zero.
const sum = (rows, key) => (rows || []).some(r => r[key] != null)
  ? rows.reduce((t, r) => t + Number(r[key] || 0), 0) : null;
const rm = v => v == null ? '—' : 'RM' + (v >= 1000 ? Math.round(v).toLocaleString('en-MY') : v.toFixed(2));
// One colour per figure, used the same way in tiles, strip and table.
const M = { kos: '#ffc93c', klik: '#4da3ff', chat: '#3ddc97', cpc: '#b48cff', cpk: '#ff7eb6' };
const TINT = { kos: '#2a220c', klik: '#0e1f33', chat: '#0c261c', cpc: '#1f1833' };
const C = { bg: '#0c0d11', card: '#17181d', gold: '#e9c349', goldBg: '#2a2410', white: '#ffffff', grey: '#8e8e93', dim: '#5f6066', red: '#ef8a83', redBg: '#2b1716', green: '#7fb08a' };
function text(stack, value, size, color, weight, mono) {
  const t = stack.addText(String(value));
  t.font = mono ? (weight ? Font.boldMonospacedSystemFont(size) : Font.regularMonospacedSystemFont(size))
    : weight === 'heavy' ? Font.heavySystemFont(size) : weight ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color);
  t.minimumScaleFactor = 0.6;
  t.lineLimit = 1;
  return t;
}
function card(parent, bg, v, h) {
  const s = parent.addStack();
  s.backgroundColor = new Color(bg);
  s.cornerRadius = 10;
  s.setPadding(v, h, v, h);
  return s;
}

const count = v => v == null ? '—' : Number(v).toLocaleString('en-MY');
const per = (spend, n) => spend != null && n > 0 ? spend / n : null;
// Dates follow Malaysia time, so an old list is never labelled as today.
const dateMY = daysAgo => new Date(Date.now() + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10);
const clock = iso => iso ? new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(11, 16) : null;

function header(w, updated, extra, extraColor) {
  const h = w.addStack();
  h.centerAlignContent();
  text(h, 'ABE DIN ADS', 12, C.gold, 'heavy');
  h.addSpacer();
  if (extra) { text(h, extra, 10, extraColor, true); h.addSpacer(8); }
  if (updated) text(h, '⟳ ' + updated, 10, C.grey);
}

// Tiles and the 7-day strip share one column width so figures line up.
const TILE = [82, 62, 60, 76], GAP = 6;
function tiles(w, today, yesterday, compact) {
  const row = w.addStack();
  const items = [['KOS', rm(today.spend ?? null), rm(yesterday.spend ?? null), 'kos'],
    ['KLIK', count(today.clicks), count(yesterday.clicks), 'klik'],
    ['CHAT', count(today.chats), count(yesterday.chats), 'chat'],
    ['KOS/CHAT', rm(per(today.spend, today.chats)), rm(per(yesterday.spend, yesterday.chats)), 'cpc']];
  items.forEach(([label, value, before, k], i) => {
    if (i) row.addSpacer(GAP);
    const t = card(row, TINT[k], compact ? 6 : 7, 8);
    t.borderColor = new Color(M[k], 0.35);
    t.borderWidth = 1;
    t.size = new Size(TILE[i], 0);
    t.layoutVertically();
    text(t, label, 8, M[k], true).textOpacity = 0.85;
    t.addSpacer(compact ? 1 : 2);
    text(t, value, compact ? 15 : 16, C.white, true);
    t.addSpacer(1);
    text(t, 'smlm ' + before, 8, C.dim);
  });
}

function weekStrip(w, week) {
  const s = card(w, C.card, 5, 0);
  s.layoutVertically();
  const top = s.addStack();
  top.setPadding(0, 8, 0, 8);
  text(top, '7 HARI', 8, C.grey, 'heavy');
  s.addSpacer(1);
  const row = s.addStack();
  [rm(week.spend), count(week.clicks), count(week.chats), rm(per(week.spend, week.chats))].forEach((v, i) => {
    const k = ['kos', 'klik', 'chat', 'cpc'][i];
    if (i) row.addSpacer(GAP);
    const c = row.addStack();
    c.size = new Size(TILE[i], 0);
    c.setPadding(0, 8, 0, 4);
    text(c, v, 13, M[k], true);
    c.addSpacer();
  });
}

const COLS = [40, 66, 42, 36, 58, 50];
function tableRow(parent, cells, colors, bold, bg, mono = true) {
  const row = parent.addStack();
  row.centerAlignContent();
  row.setPadding(1.5, 6, 1.5, 6);
  if (bg) { row.backgroundColor = new Color(bg); row.cornerRadius = 6; }
  cells.forEach((value, i) => {
    const cell = row.addStack();
    cell.size = new Size(COLS[i], 0);
    if (i) cell.addSpacer();
    text(cell, value, i ? 11 : 10, i ? colors[i - 1] : (bold ? C.white : C.grey), bold, mono && i > 0);
    if (!i) cell.addSpacer();
  });
  return row;
}

function alertBox(w, alertText, body, alerts) {
  const a = card(w, alerts ? C.redBg : '#14231a', 6, 10);
  a.cornerRadius = 8;
  a.layoutVertically();
  text(a, alertText, 11, alerts ? C.red : C.green, true);
  if (body) {
    a.addSpacer(2);
    const b = text(a, body, 9, C.grey);
    b.lineLimit = 2;
  }
  const fill = a.addStack();
  fill.addSpacer();
}

function build(data) {
  const w = new ListWidget();
  const bg = new LinearGradient();
  bg.colors = [new Color('#16171d'), new Color(C.bg)];
  bg.locations = [0, 1];
  w.backgroundGradient = bg;
  w.url = PAGE;
  const family = config.widgetFamily || 'medium';
  w.setPadding(family === 'large' ? 14 : 12, 14, 12, 14);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  const updated = clock(data.daily_fetched_at);
  if (data.error) {
    header(w, null);
    w.addSpacer(6);
    text(w, data.error, 12, C.white).lineLimit = 3;
    return w;
  }
  const days = data.daily || [];
  const day = ago => days.find(d => d.date === dateMY(ago)) || {};
  const today = day(0), yesterday = day(1);
  const week = { spend: sum(data.accounts, 'spend'), clicks: sum(data.accounts, 'clicks'), chats: sum(data.accounts, 'chats') };
  const alerts = data.alert && (data.alert.title.match(/\d+/) || [])[0];
  const alertText = alerts ? '● ' + alerts + ' amaran hari ini' : 'Tiada amaran hari ini';
  const alertColor = alerts ? C.red : C.green;

  if (family === 'small') {
    header(w, updated);
    w.addSpacer(6);
    text(w, 'KOS HARI INI', 9, M.kos, true);
    text(w, rm(today.spend ?? null), 22, C.white, 'heavy');
    w.addSpacer(4);
    for (const [label, value, k] of [['Klik', count(today.clicks), 'klik'], ['Chat', count(today.chats), 'chat'], ['Kos/chat', rm(per(today.spend, today.chats)), 'cpc']]) {
      const row = w.addStack();
      row.centerAlignContent();
      text(row, label, 11, C.grey);
      row.addSpacer();
      text(row, value, 13, M[k], true);
      w.addSpacer(1);
    }
    w.addSpacer();
    text(w, 'Semalam ' + rm(yesterday.spend ?? null), 10, C.grey);
    text(w, alertText, 10, alertColor, true);
    return w;
  }

  const large = family === 'large';
  if (large) {
    header(w, updated);
    w.addSpacer(8);
    const sub = w.addStack();
    text(sub, 'HARI INI', 8, C.grey, true);
    sub.addSpacer();
    text(sub, 'Tayangan ' + count(today.impressions) + ' · smlm ' + count(yesterday.impressions), 8, C.dim);
    w.addSpacer(3);
  } else {
    header(w, updated, alertText, alertColor);
    w.addSpacer(6);
  }
  tiles(w, today, yesterday, !large);
  w.addSpacer(6);
  weekStrip(w, week);

  if (large) {
    w.addSpacer(8);
    tableRow(w, ['Tarikh', 'Kos', 'Klik', 'Chat', 'Kos/chat', 'Kos/klik'], [M.kos, M.klik, M.chat, M.cpc, M.cpk], true, null, false);
    w.addSpacer(1);
    const todayDate = dateMY(0);
    [...days].reverse().forEach((d, i) => {
      const isToday = d.date === todayDate;
      tableRow(w, [d.date.slice(8) + '/' + d.date.slice(5, 7), rm(d.spend), count(d.clicks), count(d.chats), rm(per(d.spend, d.chats)), rm(per(d.spend, d.clicks))],
        [M.kos, M.klik, M.chat, M.cpc, M.cpk], isToday, isToday ? '#2a2b33' : i % 2 ? null : C.card);
    });
    w.addSpacer();
    alertBox(w, alertText, alerts ? data.alert.body : null, alerts);
  } else w.addSpacer();
  if (data.offline) text(w, 'Luar talian · angka lama', 9, C.dim);
  return w;
}

if (!config.runsInWidget) await askKeyIfNeeded();
const data = Keychain.contains(SLOT) ? await load() : { error: 'Buka skrip dalam Scriptable untuk masukkan kunci.' };
const widget = build(data);
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();

async function askKeyIfNeeded() {
  if (Keychain.contains(SLOT)) {
    const data = await load();
    if (!data.error) return;
  }
  await askKey();
}
