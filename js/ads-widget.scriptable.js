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
function text(stack, value, size, color, bold) {
  const t = stack.addText(String(value));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color);
  t.minimumScaleFactor = 0.6;
  t.lineLimit = 1;
  return t;
}

const count = v => v == null ? '—' : Number(v).toLocaleString('en-MY');
const per = (spend, n) => spend != null && n > 0 ? spend / n : null;
// Dates follow Malaysia time, so an old list is never labelled as today.
const dateMY = daysAgo => new Date(Date.now() + 8 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10);
const clock = iso => iso ? new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(11, 16) : null;

function tableRow(parent, cells, color, bold) {
  const row = parent.addStack();
  cells.forEach((value, i) => {
    const cell = row.addStack();
    cell.size = new Size(i ? 53 : 54, 0);
    if (i) cell.addSpacer();
    text(cell, value, i ? 12 : 11, i ? color : '#9a9a9a', i && bold);
    if (!i) cell.addSpacer();
  });
  parent.addSpacer(3);
}
const figures = (label, d) => [label, rm(d.spend ?? null), count(d.clicks), count(d.chats), rm(per(d.spend, d.chats))];

function build(data) {
  const w = new ListWidget();
  w.backgroundColor = new Color('#111214');
  w.url = PAGE;
  w.setPadding(12, 12, 12, 12);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60000);
  const family = config.widgetFamily || 'medium';
  const updated = clock(data.daily_fetched_at);
  text(w, 'ABE DIN ADS' + (updated && family !== 'small' ? ' · kemas kini ' + updated : ''), 11, '#e9c349', true);
  w.addSpacer(6);
  if (data.error) {
    text(w, data.error, 12, '#ffffff').lineLimit = 3;
    return w;
  }
  const days = data.daily || [];
  const day = ago => days.find(d => d.date === dateMY(ago)) || {};
  const today = day(0), yesterday = day(1);
  const week = { spend: sum(data.accounts, 'spend'), clicks: sum(data.accounts, 'clicks'), chats: sum(data.accounts, 'chats') };
  const alerts = data.alert && (data.alert.title.match(/\d+/) || [])[0];
  const alertText = alerts ? '● ' + alerts + ' amaran hari ini' : 'Tiada amaran hari ini';
  const alertColor = alerts ? '#e5837d' : '#7fb08a';

  if (family === 'small') {
    text(w, 'HARI INI' + (updated ? ' · ' + updated : ''), 9, '#9a9a9a');
    w.addSpacer(4);
    const items = [['Kos', rm(today.spend ?? null)], ['Klik', count(today.clicks)],
      ['Chat', count(today.chats)], ['Kos/chat', rm(per(today.spend, today.chats))]];
    for (const [label, value] of items) {
      const row = w.addStack();
      row.centerAlignContent();
      text(row, label, 11, '#9a9a9a');
      row.addSpacer();
      text(row, value, 14, '#ffffff', true);
      w.addSpacer(2);
    }
    w.addSpacer();
    text(w, 'Semalam ' + rm(yesterday.spend ?? null), 10, '#9a9a9a');
    text(w, alertText, 10, alertColor, true);
    return w;
  }

  tableRow(w, ['', 'Kos', 'Klik', 'Chat', 'Kos/chat'], '#9a9a9a');
  tableRow(w, figures('Hari ini', today), '#ffffff', true);
  tableRow(w, figures('Semalam', yesterday), '#ffffff', true);
  tableRow(w, figures('7 hari', week), '#e9c349', true);

  if (family === 'large') {
    w.addSpacer(8);
    text(w, 'IKUT TARIKH', 10, '#9a9a9a', true);
    w.addSpacer(4);
    tableRow(w, ['', 'Kos', 'Klik', 'Chat', 'Kos/klik'], '#9a9a9a');
    for (const d of [...days].reverse()) {
      tableRow(w, [d.date.slice(8) + '/' + d.date.slice(5, 7), rm(d.spend), count(d.clicks), count(d.chats), rm(per(d.spend, d.clicks))], '#ffffff');
    }
    w.addSpacer(4);
    text(w, 'Tayangan hari ini: ' + count(today.impressions) + ' · semalam: ' + count(yesterday.impressions), 10, '#9a9a9a');
  }
  w.addSpacer();
  text(w, alertText, 11, alertColor, true);
  if (alerts && family === 'large') text(w, data.alert.body, 10, '#9a9a9a').lineLimit = 2;
  if (data.offline) text(w, 'Luar talian · angka lama', 9, '#6f6f6f');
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
