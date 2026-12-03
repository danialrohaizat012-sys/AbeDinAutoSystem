// TikTok Lead – mesej WhatsApp rawak (manual wa.me) + hantar melalui WAHA (Edge Function tiktok-wa)
let client = null, me = null, hooks = {}, tpls = [], waha = null, auto = null, leads = [];
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SENDER_LABELS = { default: '011-5636 6925', tester: '011-1102 2216' };
const senderLabel = (s) => SENDER_LABELS[s] || 'Tidak direkodkan';
const senderState = (s) => s?.restriction === 'restricted' ? 'Disekat' : s?.ready ? 'Sedia' : 'Belum disahkan';
const senderOptions = (sel, selected = '') => {
  const blank = mk('option', null, 'Pilih nombor penghantar'); blank.value = ''; sel.append(blank);
  for (const [session, label] of Object.entries(SENDER_LABELS)) {
    const opt = mk('option', null, label + ' (' + session + ')'); opt.value = session; sel.append(opt);
  }
  sel.value = Object.hasOwn(SENDER_LABELS, selected) ? selected : '';
  return sel;
};

export function firstName(name) {
  const parts = String(name || '').replace(/\s+/g, ' ').trim().split(' ');
  const skip = /^(mohd|muhd|muhammad|mohamad|mohammad|md|nur|nurul|siti|ahmad|abdul|wan|nik|che|tengku|ku|haji|hj)$/i;
  let i = 0;
  while (i < parts.length - 1 && skip.test(parts[i]) && i < 2) i++;
  const f = parts[i] || '';
  return f.length > 25 ? f.slice(0, 25) : f;
}
export const fill = (tpl, name) => tpl.replace('{nama}', firstName(name) || 'tuan/puan');
// Jenis ayat: 'first' (lead Baharu), 'followup' (pernah dihubungi). Ayat 'link' hanya untuk auto selepas pelanggan balas.
const kindFor = (x) => ((x?.sends || []).some((s) => s.status === 'opened' || s.status === 'sent') || (x?.r && x.r.status !== 'new')) ? 'followup' : 'first';
const randomTpl = (kind, exceptId) => {
  let pool = tpls.filter((t) => (t.kind || 'first') === kind);
  if (!pool.length) pool = tpls.filter((t) => (t.kind || 'first') !== 'link');
  if (pool.length > 1) pool = pool.filter((t) => t.id !== exceptId);
  return pool[Math.floor(Math.random() * pool.length)] || null;
};

async function invoke(body) {
  const { data, error } = await client.functions.invoke('tiktok-wa', { body });
  if (error) {
    let j = {};
    try { j = await error.context.json(); } catch (_) {}
    throw Object.assign(Error(j.error || error.message || 'Gagal'), { code: j.code, wait: j.wait });
  }
  if (data?.error) throw Error(data.error);
  return data;
}

async function loadTemplates() {
  const { data, error } = await client.from('tiktok_wa_templates').select('id,body,kind').eq('active', true).order('created_at');
  tpls = error ? [] : (data || []);
}
async function loadWaha() {
  const { data, error } = await client.rpc('waha_config_status');
  waha = error ? null : data;
}
async function loadAuto() {
  if (me?.role !== 'owner') return;
  const { data, error } = await client.rpc('tiktok_auto_status');
  auto = error ? null : data;
}
// WAHA untuk owner sahaja; sales advisor hantar secara manual
const wahaReady = () => !!(me?.role === 'owner' && waha && waha.enabled && waha.base_url);

export async function init(c, profile, h = {}) {
  client = c; me = profile; hooks = h;
  await Promise.all([loadTemplates(), loadWaha(), loadAuto()]);
  renderTools();
  if (me.role === 'owner') renderPanel();
}
export function reset() { leads = []; }

function setStatusLine(t) { const s = $('wa-queue-status'); if (s) s.textContent = t; }

function renderTools() {
  const host = $('wa-tools'); if (!host) return;
  host.replaceChildren();
  if (me?.role !== 'owner') return;
  const extra = auto ? ` · Jarak ${auto.auto_gap_min ?? 5}–${auto.auto_gap_max ?? 15} min · ` + (auto.auto_rest_min ? `Rehat ${auto.auto_rest_min} min / ${auto.auto_batch_size} mesej` : 'Tiada rehat') : '';
  const shortcut = mk('button', 'btn auto-shortcut', 'Auto follow-up: ' + (auto ? (auto.auto_enabled ? 'ON' : 'OFF') : 'Belum disemak') + extra + ' · Tetapan');
  shortcut.type = 'button'; shortcut.id = 'wa-auto-shortcut';
  shortcut.setAttribute('aria-label', 'Buka tetapan Auto follow-up WAHA');
  shortcut.dataset.state = auto ? (auto.auto_enabled ? 'on' : 'off') : 'unknown';
  shortcut.onclick = () => hooks.openAuto?.();
  host.append(shortcut);
  if (!wahaReady()) return;
  const st = mk('p', 'wa-note'); st.id = 'wa-queue-status'; st.setAttribute('role', 'status');
  st.textContent = `WAHA hari ini: ${waha.sent_today || 0}/${waha.daily_limit} · Pilih penghantar pada setiap mesej.`;
  host.append(st);
}

async function sendOne(x, tplId, session) {
  const res = await invoke({ action: 'send', lead_id: x.r.id, template_id: tplId, sender_session: session, consent_confirmed: true });
  waha.sent_today = res.sent_today;
  addSend(x, 'waha', 'sent', res.sender_session);
  try { await x.setStatus(); } catch (e) { const st = $('status'); if (st) st.textContent = 'WAHA dihantar, tetapi tagging gagal: ' + e.message; }
  x.box.replaceChildren(mk('p', 'wa-sent', 'Dihantar melalui WAHA ' + senderLabel(res.sender_session) + ': ' + res.text));
  x.box.hidden = false;
  return res;
}

// Butang untuk setiap lead: WhatsApp (manual, ayat rawak) + Hantar WAHA (jika aktif)
export function buttons(r, setStatus) {
  const w = mk('a', 'btn wa', 'WhatsApp');
  w.target = '_blank'; w.rel = 'noopener noreferrer';
  w.href = 'https://wa.me/' + r.phone.slice(1);
  const box = mk('div', 'wa-box'); box.hidden = true;
  const badge = mk('div', 'wa-status'); badge.setAttribute('aria-label', 'Status WhatsApp');
  const x = { r, box, setStatus, badge, sends: null };
  leads.push(x);
  w.addEventListener('click', () => {
    const t = randomTpl(kindFor(x));
    // tiada ayat: buka chat kosong
    w.href = 'https://wa.me/' + r.phone.slice(1) + (t ? '?text=' + encodeURIComponent(fill(t.body, r.name)) : '');
    // Rekod penghantar ditentukan oleh auth.uid() dan polisi RLS sedia ada.
    client.from('tiktok_wa_sends').insert({ lead_id: r.id, template_id: t?.id || null, channel: 'manual', status: 'opened' })
      .then(async ({ error }) => {
        const st = $('status');
        if (error) { if (st) st.textContent = 'WhatsApp dibuka, rekod gagal: ' + error.message; return; }
        addSend(x, 'manual', 'opened');
        try { await setStatus(); hooks.onSent?.(); }
        catch (e) { if (st) st.textContent = 'WhatsApp dibuka, tagging gagal: ' + e.message; }
      }, (e) => { const st = $('status'); if (st) st.textContent = 'Rekod WhatsApp gagal: ' + e.message; });
  });
  const out = [w, badge];
  if (wahaReady()) {
    const b = mk('button', 'btn waha', 'Hantar WAHA');
    b.type = 'button';
    b.onclick = () => preview(x, b);
    out.push(b);
  }
  out.push(box);
  return out;
}

function preview(x, btn) {
  const kind = kindFor(x);
  let t = randomTpl(kind);
  if (!t) { x.box.replaceChildren(mk('p', 'wa-err', 'Tiada ayat aktif. Owner perlu jana ayat dahulu.')); x.box.hidden = false; return; }
  const txt = mk('p', 'wa-preview'), row = mk('div', 'wa-row');
  const swap = mk('button', 'btn', 'Tukar ayat'), send = mk('button', 'btn primary', 'Hantar'), cancel = mk('button', 'btn ghost', 'Batal');
  const select = senderOptions(mk('select')); select.setAttribute('aria-label', 'Nombor penghantar WAHA'); select.style.width = '100%';
  const consent = mk('input'); consent.type = 'checkbox';
  const consentLabel = mk('label', 'wa-check'); consentLabel.append(consent, document.createTextNode(' Pelanggan telah bersetuju dihubungi melalui WhatsApp.'));
  const note = mk('p', 'wa-note', 'Menyemak dua nombor...'); note.setAttribute('role', 'status');
  let statuses = [], sending = false;
  const sync = () => {
    const chosen = statuses.find(s => s.session === select.value);
    const blocked = statuses.some(s => s.restriction === 'restricted');
    send.disabled = sending || blocked || !chosen?.ready || !consent.checked;
    note.textContent = blocked ? 'Sekatan WhatsApp dikesan. Penghantaran ditutup.' : chosen ? senderLabel(chosen.session) + ': ' + senderState(chosen) : 'Pilih nombor dan sahkan persetujuan pelanggan.';
  };
  select.onchange = consent.onchange = sync;
  send.disabled = true;
  invoke({ action: 'sender_status' }).then(res => {
    statuses = Array.isArray(res.senders) ? res.senders : [];
    for (const opt of select.options) if (opt.value) {
      const s = statuses.find(x => x.session === opt.value);
      opt.textContent = senderLabel(opt.value) + ' · ' + senderState(s);
      opt.disabled = !s?.ready || statuses.some(x => x.restriction === 'restricted');
    }
    sync();
  }).catch(() => { note.textContent = 'Semakan penghantar gagal. Batal dan cuba lagi.'; });
  const show = () => { txt.textContent = fill(t.body, x.r.name); };
  show();
  swap.onclick = () => { t = randomTpl(kind, t.id); show(); };
  cancel.onclick = () => { x.box.hidden = true; x.box.replaceChildren(); };
  send.onclick = async () => {
    if (send.disabled || !consent.checked || !select.value) return;
    sending = true; send.disabled = swap.disabled = btn.disabled = select.disabled = consent.disabled = cancel.disabled = true; send.textContent = 'Menghantar...';
    try { await sendOne(x, t.id, select.value); hooks.onSent?.(); renderToolsCount(); }
    catch (e) { if (/^(WAHA \d|Tidak dapat sambung)/.test(e.message)) addSend(x, 'waha', 'failed', select.value); x.box.append(mk('p', 'wa-err', e.message)); send.textContent = 'Hantar'; statuses = []; note.textContent = 'Batal dan semak sambungan semula.'; }
    finally { sending = false; btn.disabled = swap.disabled = select.disabled = consent.disabled = cancel.disabled = false; sync(); }
  };
  row.append(swap, send, cancel);
  x.box.replaceChildren(mk('small', null, kind === 'followup' ? 'Pratonton mesej WAHA · susulan' : 'Pratonton mesej WAHA · mesej pertama'), select, note, consentLabel, txt, row);
  x.box.hidden = false;
}
function renderToolsCount() { if (waha) setStatusLine(`WAHA hari ini: ${waha.sent_today || 0}/${waha.daily_limit} · Pilih penghantar pada setiap mesej.`); }

// ---------- Panel owner: ayat AI + tetapan WAHA ----------
function renderPanel() {
  const body = $('wa-panel-body'); if (!body) return;
  body.replaceChildren();

  const KIND = {
    first: ['Ayat mesej pertama', 'Untuk lead yang bersetuju dihubungi. Identiti AbeDin Auto, konteks TikTok dan pilihan berhenti.', true],
    followup: ['Ayat susulan', 'Susulan sopan untuk pelanggan yang masih bersetuju. Hormati permintaan STOP; tiada desakan.', true],
    link: ['Ayat pautan', 'Dihantar sekali sahaja secara automatik selepas pelanggan membalas, jika staff belum jawab.', false],
  };
  const tplCard = (kind) => {
    const [title, desc, canGen] = KIND[kind];
    const own = () => tpls.filter((t) => (t.kind || 'first') === kind);
    const card = mk('div', 'wa-card tpl-card tpl-' + kind);
    const count = mk('span', 'tpl-count');
    const paintCount = () => { const n = own().length; count.replaceChildren(mk('b', null, String(n)), mk('small', null, 'ayat aktif')); count.classList.toggle('empty', !n); };
    paintCount();
    const head = mk('div', 'tpl-head'), ttl = mk('div', 'tpl-ttl');
    ttl.append(mk('span', 'tpl-ico', { first: '👋', followup: '🔁', link: '🔗' }[kind]), mk('h3', null, title));
    head.append(ttl, count);
    const info = mk('p', 'wa-note', `${desc} {nama} diganti dengan nama pelanggan.`);
    const gst = mk('p', 'wa-note'); gst.setAttribute('role', 'status');
    card.append(head, info);
    if (canGen) {
      const gen = mk('button', 'btn primary', own().length ? 'Jana semula 50 ayat AI' : 'Jana 50 ayat AI');
      gen.type = 'button';
      gen.onclick = async () => {
        if (own().length && !confirm(`Ganti semua ${title.toLowerCase()} dengan 50 ayat baharu?`)) return;
        gen.disabled = true; gst.textContent = 'AI sedang menulis ayat... (15–40 saat)';
        try { const res = await invoke({ action: 'generate', count: 50, kind }); await loadTemplates(); renderPanel(); $('wa-panel-status').textContent = `${res.count} ${title.toLowerCase()} baharu disimpan. Semak sebelum guna dan hormati semua permintaan STOP.`; }
        catch (e) { gst.textContent = 'Gagal: ' + e.message; gen.disabled = false; }
      };
      card.append(gen);
    }
    card.append(gst);
    const list = mk('details', 'wa-list'); list.append(mk('summary', null, 'Lihat semua ayat'));
    own().forEach((t, i) => {
      const row = mk('div', 'wa-tpl'), p = mk('p', null, (i + 1) + '. ' + t.body), del = mk('button', 'btn ghost', 'Buang');
      del.onclick = async () => {
        del.disabled = true;
        const { error } = await client.from('tiktok_wa_templates').update({ active: false }).eq('id', t.id);
        if (error) { del.disabled = false; gst.textContent = 'Gagal buang: ' + error.message; return; }
        tpls = tpls.filter((x) => x.id !== t.id); row.remove(); paintCount();
      };
      const actions = mk('div', 'wa-tpl-actions'), edit = mk('button', 'btn ghost', 'Edit');
      edit.type = del.type = 'button';
      const content = mk('div', 'wa-tpl-content');
      const editor = mk('div', 'wa-tpl-editor');
      editor.hidden = true;
      const field = mk('textarea');
      field.rows = 5; field.maxLength = 1400;
      field.setAttribute('aria-label', 'Edit ayat WhatsApp ' + (i + 1));
      const hint = mk('small', 'wa-note', kind === 'link' ? 'Kekalkan {nama} dan www.abedinauto.my. 10–700 aksara.' : 'Kekalkan {nama}, identiti AbeDin Auto dan arahan berhenti. Tiada pautan. 10–700 aksara.');
      const feedback = mk('p', 'wa-note'); feedback.setAttribute('role', 'status');
      const editActions = mk('div', 'wa-tpl-actions');
      const save = mk('button', 'btn primary', 'Simpan'), cancel = mk('button', 'btn ghost', 'Batal');
      save.type = cancel.type = 'button';
      editActions.append(save, cancel);
      editor.append(field, hint, feedback, editActions);
      function closeEditor() {
        editor.hidden = true; p.hidden = false; actions.hidden = false;
        feedback.textContent = '';
      }
      edit.onclick = () => {
        field.value = t.body; feedback.textContent = '';
        actions.hidden = true; p.hidden = true; editor.hidden = false; field.focus();
      };
      cancel.onclick = closeEditor;
      save.onclick = async () => {
        const next = field.value.trim(), size = Array.from(next).length;
        if (size < 10 || size > 700 || !next.includes('{nama}')) {
          feedback.textContent = 'Ayat mesti 10–700 aksara dan mengandungi {nama}.';
          return;
        }
        if (kind !== 'link' && /https?:\/\/|www\.|\.(com|my|net|org)\b/i.test(next)) { feedback.textContent = 'Jangan letak pautan dalam draf ini. Berikan maklumat lanjut hanya jika pelanggan memintanya.'; return; }
        if (next === t.body) { closeEditor(); return; }
        save.disabled = cancel.disabled = field.disabled = true;
        feedback.textContent = 'Menyimpan...';
        try {
          const { data, error } = await client.from('tiktok_wa_templates')
            .update({ body: next }).eq('id', t.id).eq('active', true).eq('body', t.body)
            .select('id,body').single();
          if (error) throw error;
          if (!data || data.id !== t.id) throw Error('Ayat tidak dijumpai. Muat semula halaman.');
          t.body = data.body;
          p.textContent = (i + 1) + '. ' + t.body;
          closeEditor(); gst.textContent = 'Ayat ' + (i + 1) + ' berjaya dikemas kini.';
        } catch (e) { feedback.textContent = 'Gagal simpan: ' + e.message; }
        finally { save.disabled = cancel.disabled = field.disabled = false; }
      };
      actions.append(edit, del); content.append(p, editor);
      row.append(content, actions); list.append(row);
    });
    if (own().length) card.append(list);
    return card;
  };

  const f = mk('form', 'wa-card waha-card wa-area-waha');
  f.append(mk('h3', null, '⚙️ Tetapan WAHA'), mk('p', 'wa-note', 'URL WAHA mesti HTTPS dan boleh dicapai dari internet (sekarang: https://waha.abedinauto.my melalui Caddy di server Hetzner). Kunci API disimpan di server dan tidak dipaparkan semula.'));
  const field = (label, input) => { const l = mk('label', null, label); l.append(input); f.append(l); return input; };
  const inp = (type, val, ph) => { const i = document.createElement('input'); i.type = type; i.value = val ?? ''; if (ph) i.placeholder = ph; return i; };
  const url = field('URL WAHA', inp('url', waha?.base_url, 'https://waha.contoh.com'));
  const ses = field('Session asal (tetapan sistem)', senderOptions(mk('select'), waha?.session));
  ses.required = true;
  f.append(mk('p', 'wa-note', 'Pilih penghantar sebenar pada setiap mesej manual. Auto susulan tidak ditukar oleh pilihan ini.'));
  const checkSenders = mk('button', 'btn', 'Semak dua nombor WAHA'); checkSenders.type = 'button';
  const senderInfo = mk('p', 'wa-note'); senderInfo.setAttribute('role', 'status');
  checkSenders.onclick = async () => {
    checkSenders.disabled = true; senderInfo.textContent = 'Menyemak...';
    try {
      const res = await invoke({ action: 'sender_status' });
      senderInfo.textContent = (res.senders || []).map(s => senderLabel(s.session) + ': ' + senderState(s)).join(' · ') + (res.enabled ? ' · WAHA aktif' : ' · Penghantaran ditutup');
    } catch (e) { senderInfo.textContent = 'Gagal: ' + e.message; }
    finally { checkSenders.disabled = false; }
  };
  f.append(checkSenders, senderInfo);
  const key = field('Kunci API (X-Api-Key)', inp('password', '', waha?.has_key ? 'Tersimpan — biar kosong untuk kekal' : 'Masukkan kunci API'));
  key.autocomplete = 'new-password';
  const grid = mk('div', 'wa-grid'); f.append(grid);
  const lim = inp('number', waha?.daily_limit ?? 30); lim.min = 1; lim.max = 200;
  const gap = inp('number', waha?.min_gap_sec ?? 60); gap.min = 20; gap.max = 3600;
  const l1 = mk('label', null, 'Had mesej sehari'); l1.append(lim);
  const l2 = mk('label', null, 'Jarak minimum (saat)'); l2.append(gap);
  grid.append(l1, l2);
  const en = document.createElement('input'); en.type = 'checkbox'; en.checked = !!waha?.enabled;
  const le = mk('label', 'wa-check'); le.append(en, document.createTextNode(' Aktifkan hantar melalui WAHA'));
  f.append(le);
  const save = mk('button', 'btn primary', 'Simpan tetapan WAHA'); save.type = 'submit';
  const fst = mk('p', 'wa-note', waha ? `Hari ini: ${waha.sent_today || 0}/${waha.daily_limit} mesej WAHA dihantar.` : ''); fst.setAttribute('role', 'status');
  f.append(save, fst);
  f.onsubmit = async (e) => {
    e.preventDefault(); save.disabled = true; fst.textContent = 'Menyimpan...';
    const { error } = await client.rpc('waha_config_set', { p_base_url: url.value.trim(), p_session: ses.value.trim(), p_api_key: key.value.trim(), p_enabled: en.checked, p_daily_limit: Number(lim.value) || 30, p_min_gap_sec: Number(gap.value) || 60 });
    save.disabled = false;
    if (error) { fst.textContent = 'Gagal: ' + error.message; return; }
    await loadWaha(); renderPanel(); renderTools(); hooks.onConfig?.();
    $('wa-panel-status').textContent = 'Tetapan WAHA disimpan.';
  };
  const tplWrap = mk('section', 'wa-area-tpl');
  const tplHead = mk('div', 'wa-sec-head');
  tplHead.append(mk('h3', null, 'Bank ayat WhatsApp'), mk('p', 'wa-note', 'Ayat dipilih secara rawak setiap kali hantar supaya mesej tidak sama.'));
  const tplGrid = mk('div', 'tpl-grid');
  tplGrid.append(tplCard('first'), tplCard('followup'), tplCard('link'));
  tplWrap.append(tplHead, tplGrid);
  const right = mk('div', 'wa-area-right'); right.append(logCard(), tplWrap, f);
  body.append(heroStats(), quickCard(), autoCard(), right);
}

// ---------- V154: Log hantaran WAHA (nombor penghantar) ----------
function logCard() {
  const card = mk('section', 'wa-card wa-log');
  const head = mk('div', 'wa-log-head');
  const refresh = mk('button', 'btn', '↻'); refresh.type = 'button'; refresh.setAttribute('aria-label', 'Muat semula log');
  head.append(mk('h3', null, '📋 Log hantaran WAHA'), refresh);
  const tabs = mk('div', 'wa-log-tabs'), sum = mk('div', 'wa-log-sum'), list = mk('div', 'wa-log-list');
  list.setAttribute('aria-live', 'polite');
  let filt = '', rows = [];
  for (const [k, t] of [['', 'Semua'], ['default', SENDER_LABELS.default], ['tester', SENDER_LABELS.tester]]) {
    const b = mk('button', 'qchip', t); b.type = 'button'; b.dataset.k = k;
    b.onclick = () => { filt = k; paint(); }; tabs.append(b);
  }
  card.append(head, sum, tabs, list);
  const jam = (d) => new Date(d).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const todayKey = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const paint = () => {
    for (const b of tabs.children) { const on = b.dataset.k === filt; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const today = rows.filter((r) => r.status === 'sent' && new Date(new Date(r.created_at).getTime() + 8 * 3600e3).toISOString().slice(0, 10) === todayKey);
    sum.replaceChildren(...['default', 'tester'].map((k) => { const c = mk('div', 'wa-log-n n-' + k); c.append(mk('small', null, '📱 ' + SENDER_LABELS[k]), mk('b', null, String(today.filter((r) => r.sender_session === k).length)), mk('small', null, 'dihantar hari ini')); return c; }));
    const show = rows.filter((r) => !filt || r.sender_session === filt).slice(0, 40);
    list.replaceChildren();
    if (!show.length) { list.append(mk('p', 'wa-note', 'Tiada rekod.')); return; }
    for (const r of show) {
      const row = mk('div', 'wa-log-row' + (r.status === 'failed' ? ' is-fail' : ''));
      const tag = mk('span', 'wa-log-tag n-' + (r.sender_session || 'none'), r.sender_session ? senderLabel(r.sender_session) : 'Tidak direkod');
      const main = mk('div', 'wa-log-main');
      main.append(mk('b', null, r.tiktok_leads?.name || 'Lead'), mk('small', null, [jam(r.created_at), r.tiktok_leads?.phone, r.auto ? 'Auto' : 'Manual', { first: 'Mesej pertama', followup: 'Susulan', link: 'Pautan' }[r.kind] || ''].filter(Boolean).join(' · ')));
      row.append(tag, main, mk('span', 'wa-log-st', r.status === 'sent' ? '✓' : '✗ Gagal'));
      if (r.error) row.title = r.error;
      list.append(row);
    }
  };
  const load = async () => {
    list.replaceChildren(mk('p', 'wa-note', 'Memuatkan...'));
    const { data, error } = await client.from('tiktok_wa_sends').select('created_at,status,auto,kind,sender_session,error,tiktok_leads(name,phone)')
      .eq('channel', 'waha').order('created_at', { ascending: false }).limit(200);
    if (error) { list.replaceChildren(mk('p', 'wa-note', 'Gagal muat log: ' + error.message)); return; }
    rows = data || []; paint();
  };
  refresh.onclick = load;
  load();
  return card;
}

// ---------- Ringkasan atas panel ----------
function heroStats() {
  const box = mk('div', 'wa-hero wa-area-hero');
  const count = (k) => tpls.filter((t) => (t.kind || 'first') === k).length;
  const on = !!auto?.auto_enabled, wOn = !!waha?.enabled;
  const tile = (cls, label, value, sub) => { const t = mk('div', 'wa-stat ' + cls); t.append(mk('small', null, label), mk('b', null, value), mk('span', null, sub)); return t; };
  const lim = waha?.daily_limit || 0, sent = waha?.sent_today || 0;
  const bar = mk('i', 'wa-bar'); bar.style.setProperty('--p', lim ? Math.min(100, Math.round(sent / lim * 100)) + '%' : '0%');
  const t2 = tile('', 'WAHA hari ini', `${sent}/${lim || '—'}`, 'had harian'); t2.append(bar);
  box.append(
    tile(on ? 'ok' : 'off', 'Auto susulan', on ? 'AKTIF' : 'TUTUP', on ? 'Hantar ikut jadual' : 'Tiada mesej auto'),
    tile('', 'Auto hari ini', String(auto?.auto_sent_today || 0), 'mesej dihantar server'),
    t2,
    tile(wOn ? 'ok' : 'off', 'Sambungan WAHA', wOn ? 'Aktif' : 'Ditutup', `${count('first') + count('followup') + count('link')} ayat dalam bank`));
  return box;
}

// ---------- Kawalan pantas: rehat & jarak rawak (simpan terus bila tekan) ----------
const jamMY = (d) => new Date(d).toLocaleTimeString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false });
const REST_PRESETS = [0, 15, 30, 45, 60, 90];
const GAP_PRESETS = [['Laju', 3, 8], ['Biasa', 5, 15], ['Perlahan', 10, 20], ['Sangat perlahan', 15, 30]];
function quickCard() {
  const card = mk('section', 'wa-card quick-card wa-area-quick');
  card.id = 'wa-quick';
  if (me?.role !== 'owner' || !auto) { card.hidden = true; return card; }
  const v = { batch: auto?.auto_batch_size ?? 5, rest: auto?.auto_rest_min ?? 30, gmin: auto?.auto_gap_min ?? 5, gmax: auto?.auto_gap_max ?? 15 };
  const head = mk('div', 'quick-head');
  const live = mk('p', 'quick-live'); live.setAttribute('role', 'status');
  head.append(mk('h3', null, '⚡ Kawalan pantas'), live);
  card.append(head, mk('p', 'wa-note', 'Tekan butang, terus disimpan. Tak perlu tekan Simpan.'));

  const stepper = (label, unit, get, set, min, max, step) => {
    const w = mk('div', 'qstep'), minus = mk('button', 'qbtn', '−'), plus = mk('button', 'qbtn', '+'), val = mk('b', 'qval');
    minus.type = plus.type = 'button';
    minus.setAttribute('aria-label', label + ' kurang'); plus.setAttribute('aria-label', label + ' tambah');
    const paint = () => { val.textContent = get() + ' ' + unit; minus.disabled = get() <= min; plus.disabled = get() >= max; };
    minus.onclick = () => { set(Math.max(min, get() - step)); changed(); };
    plus.onclick = () => { set(Math.min(max, get() + step)); changed(); };
    const box = mk('div', 'qstep-row'); box.append(minus, val, plus);
    w.append(mk('small', null, label), box); w.paint = paint; return w;
  };

  // --- Rehat ---
  const r = mk('div', 'qsec'); r.append(mk('div', 'qsec-h', '😴 Rehat'));
  const restChips = mk('div', 'qchips');
  for (const m of REST_PRESETS) {
    const b = mk('button', 'qchip', m ? m + ' min' : 'Tiada'); b.type = 'button'; b.dataset.v = m;
    b.onclick = () => { v.rest = m; changed(); }; restChips.append(b);
  }
  const sBatch = stepper('Rehat selepas', 'mesej', () => v.batch, (x) => { v.batch = x; }, 1, 50, 1);
  const sRest = stepper('Lama rehat', 'min', () => v.rest, (x) => { v.rest = x; }, 0, 600, 5);
  const rGrid = mk('div', 'qgrid'); rGrid.append(sBatch, sRest);
  const rNote = mk('p', 'wa-note');
  r.append(restChips, rGrid, rNote);

  // --- Jarak rawak ---
  const g = mk('div', 'qsec'); g.append(mk('div', 'qsec-h', '🎲 Jarak antara mesej (rawak)'));
  const gapChips = mk('div', 'qchips');
  for (const [t, a, b2] of GAP_PRESETS) {
    const b = mk('button', 'qchip', `${t} ${a}–${b2}`); b.type = 'button'; b.dataset.a = a; b.dataset.b = b2;
    b.onclick = () => { v.gmin = a; v.gmax = b2; changed(); }; gapChips.append(b);
  }
  const sMin = stepper('Paling cepat', 'min', () => v.gmin, (x) => { v.gmin = x; if (v.gmax < x) v.gmax = x; }, 1, 180, 1);
  const sMax = stepper('Paling lambat', 'min', () => v.gmax, (x) => { v.gmax = x; if (v.gmin > x) v.gmin = x; }, 1, 180, 1);
  const gGrid = mk('div', 'qgrid'); gGrid.append(sMin, sMax);
  const gNote = mk('p', 'wa-note');
  g.append(gapChips, gGrid, gNote);

  // --- Nombor penghantar auto (V152) ---
  const n = mk('div', 'qsec'); n.append(mk('div', 'qsec-h', '📱 Nombor penghantar auto'));
  const numChips = mk('div', 'qchips'), nNote = mk('p', 'wa-note');
  let rot = !!auto?.auto_rotate;
  for (const [val, t] of [[false, 'Satu nombor (session asal)'], [true, 'Selang-seli 2 nombor']]) {
    const b = mk('button', 'qchip', t); b.type = 'button'; b.dataset.r = String(val);
    b.onclick = async () => {
      if (rot === val) return;
      const prevRot = rot; rot = val; paintNum(); nNote.textContent = 'Menyimpan...';
      const res = await client.rpc('tiktok_auto_rotate_set', { p_on: val });
      if (res.error) { rot = prevRot; paintNum(); nNote.textContent = 'Gagal simpan: ' + res.error.message; return; }
      if (res.data) auto = res.data;
      paintNum(); st.textContent = 'Disimpan ✓ ' + jamMY(Date.now()); st.dataset.s = 'ok'; const ar = document.querySelector('.auto-rot input'); if (ar && ar.checked !== rot) { ar.checked = rot; ar.dispatchEvent(new Event('paint')); }
    };
    numChips.append(b);
  }
  const paintNum = () => {
    for (const b of numChips.children) { const on = b.dataset.r === String(rot); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    nNote.textContent = rot
      ? 'Auto hantar bergilir: 011-5636 6925 → 011-1102 2216 → 011-5636 6925 … Jika satu nombor tak sedia, nombor yang satu lagi digunakan. Sejarah chat disemak pada kedua-dua nombor.'
      : 'Auto hantar dari session asal sahaja (Tetapan WAHA).';
  };
  paintNum();
  n.append(numChips, nNote);

  const st = mk('p', 'wa-note quick-st'); st.setAttribute('role', 'status');
  card.append(r, g, n, st);

  const paintLive = () => {
    if (!auto) { live.textContent = ''; return; }
    if (!auto.auto_enabled) { live.textContent = '○ Auto TUTUP'; live.dataset.s = 'off'; return; }
    if (auto.rest_until) { live.textContent = '😴 Rehat hingga ' + jamMY(auto.rest_until); live.dataset.s = 'rest'; return; }
    live.textContent = auto.next_at ? '⏱ Mesej seterusnya ~' + jamMY(auto.next_at) : '● Sedia hantar'; live.dataset.s = 'on';
  };
  const paint = () => {
    for (const b of restChips.children) { const on = Number(b.dataset.v) === v.rest; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    for (const b of gapChips.children) { const on = Number(b.dataset.a) === v.gmin && Number(b.dataset.b) === v.gmax; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    sBatch.paint(); sRest.paint(); sMin.paint(); sMax.paint();
    sBatch.classList.toggle('dim', !v.rest);
    rNote.textContent = v.rest ? `Hantar ${v.batch} mesej, kemudian rehat ${v.rest} minit.` : 'Tiada rehat — hantar terus ikut jarak masa.';
    const low = waha?.min_gap_sec && v.gmin * 60 < waha.min_gap_sec ? ` (Had minimum WAHA ${Math.round(waha.min_gap_sec / 60)} min tetap terpakai.)` : '';
    gNote.textContent = `Setiap mesej selang masa rawak ${v.gmin}–${v.gmax} minit.` + low;
    paintLive();
  };

  let timer = null, saving = false, again = false;
  const save = async () => {
    if (saving) { again = true; return; }
    saving = true; st.textContent = 'Menyimpan...'; st.dataset.s = '';
    const restChanged = v.batch !== auto?.auto_batch_size || v.rest !== auto?.auto_rest_min;
    const gapChanged = v.gmin !== auto?.auto_gap_min || v.gmax !== auto?.auto_gap_max;
    let res = { data: auto, error: null };
    if (restChanged) res = await client.rpc('tiktok_auto_rest_set', { p_batch: v.batch, p_rest: v.rest });
    if (!res.error && gapChanged) res = await client.rpc('tiktok_auto_gap_set', { p_min: v.gmin, p_max: v.gmax });
    saving = false;
    if (res.error) { st.textContent = 'Gagal simpan: ' + res.error.message; st.dataset.s = 'err'; return; }
    if (res.data) auto = res.data;
    st.textContent = 'Disimpan ✓ ' + jamMY(Date.now()); st.dataset.s = 'ok';
    paintLive(); renderTools();
    document.querySelector('.wa-area-hero')?.replaceWith(heroStats());
    if (again) { again = false; save(); }
  };
  const changed = () => { paint(); clearTimeout(timer); st.textContent = 'Menunggu...'; st.dataset.s = ''; timer = setTimeout(save, 600); };
  paint();
  return card;
}

// ---------- Auto susulan WAHA (server): hari & waktu ditetapkan owner ----------
const inpNum = (val, min, max, step) => { const i = document.createElement('input'); i.type = 'number'; i.inputMode = 'numeric'; i.min = min; i.max = max; i.step = step; i.value = val; return i; };
const HARI = [[6, 'Sab'], [0, 'Ahd'], [1, 'Isn'], [2, 'Sel'], [3, 'Rab'], [4, 'Kha'], [5, 'Jum']];
function autoCard() {
  const card = mk('form', 'wa-card auto-card wa-area-auto');
  card.id = 'wa-auto-settings'; card.tabIndex = -1;
  const a = auto || { auto_enabled: false, auto_days: [0, 1, 2, 3, 4, 6], auto_start: '09:00', auto_end: '18:00', auto_max_followups: 2, auto_link_enabled: true };
  const on = document.createElement('input'); on.type = 'checkbox'; on.checked = !!a.auto_enabled; on.setAttribute('role', 'switch'); on.setAttribute('aria-label', 'Auto susulan WAHA');
  const lo = mk('label', 'auto-toggle'); lo.append(on, mk('i'));
  const switchText = mk('span', 'auto-switch-text');
  const switchWrap = mk('div', 'auto-switch-wrap'); switchWrap.append(lo, switchText);
  const state = mk('p', 'auto-state');
  const paintOn = () => { state.textContent = on.checked ? '● AKTIF — hantar ikut jadual di bawah' : '○ TUTUP — tiada mesej auto dihantar'; switchText.textContent = on.checked ? 'ON' : 'OFF'; card.classList.toggle('is-on', on.checked); };
  on.onchange = paintOn; paintOn();
  const head = mk('div', 'auto-head'), ht = mk('div');
  ht.append(mk('h3', null, '🤖 Auto susulan WAHA'), state);
  head.append(ht, switchWrap);
  // V153: suis selang-seli 2 nombor (simpan terus bila tekan)
  const rotRow = mk('div', 'auto-rot');
  const rotOn = document.createElement('input'); rotOn.type = 'checkbox'; rotOn.checked = !!a.auto_rotate; rotOn.setAttribute('role', 'switch'); rotOn.setAttribute('aria-label', 'Selang-seli 2 nombor');
  const rotLbl = mk('label', 'auto-toggle'); rotLbl.append(rotOn, mk('i'));
  const rotTxt = mk('div', 'auto-rot-txt'), rotSt = mk('small', 'auto-rot-st'); rotSt.setAttribute('role', 'status');
  const paintRot = () => {
    rotTxt.replaceChildren(mk('b', null, '📱 Selang-seli 2 nombor: ' + (rotOn.checked ? 'ON' : 'OFF')),
      mk('small', null, rotOn.checked ? '011-5636 6925 ⇄ 011-1102 2216 bergilir setiap mesej' : 'Hantar dari session asal sahaja'));
    rotRow.classList.toggle('on', rotOn.checked);
  };
  rotOn.addEventListener('paint', paintRot);
  rotOn.onchange = async () => {
    const want = rotOn.checked; rotOn.disabled = true; rotSt.textContent = 'Menyimpan...'; paintRot();
    const res = await client.rpc('tiktok_auto_rotate_set', { p_on: want });
    rotOn.disabled = false;
    if (res.error) { rotOn.checked = !want; paintRot(); rotSt.textContent = 'Gagal simpan: ' + res.error.message; return; }
    if (res.data) auto = res.data;
    rotSt.textContent = 'Disimpan ✓ ' + jamMY(Date.now());
    document.getElementById('wa-quick')?.replaceWith(quickCard());
  };
  paintRot();
  rotRow.append(rotTxt, rotLbl, rotSt);
  card.append(head, rotRow, mk('p', 'wa-note', 'Sistem hantar sendiri dari server, satu mesej pada selang masa rawak, ikut had harian, jarak dan rehat yang ditetapkan. Halaman ini tak perlu dibuka. Lead yang pernah mesej kedai tidak diganggu.'));
  const sec = (n, t) => { const s = mk('div', 'auto-sec'); const h = mk('div', 'auto-sec-h'); h.append(mk('span', null, String(n)), mk('b', null, t)); s.append(h); card.append(s); return s; };

  // Mod: siapa yang dihantar mesej
  const MODES = [['new', 'Lead Baharu sahaja', 'Mesej pertama kepada lead yang belum pernah dihubungi'], ['followup', 'Susulan sahaja', 'Mesej susulan kepada lead yang pernah dihubungi tapi belum balas'], ['both', 'Kedua-dua', 'Lead Baharu dahulu, kemudian susulan']];
  let mode = a.auto_mode || 'both';
  const s1 = sec(1, 'Hantar kepada');
  const modes = mk('div', 'auto-modes'), modeNote = mk('p', 'wa-note');
  const paintMode = () => { for (const b of modes.children) { const on = b.dataset.m === mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } modeNote.textContent = MODES.find((m) => m[0] === mode)[2] + '. Lead yang pernah ada chat WhatsApp dilangkau.'; mx.disabled = mode === 'new'; };
  for (const [m, t] of MODES) { const b = mk('button', 'day', t); b.type = 'button'; b.dataset.m = m; b.onclick = () => { mode = m; paintMode(); }; modes.append(b); }
  s1.append(modes, modeNote);

  const s2 = sec(2, 'Jadual hantar');
  s2.append(mk('small', 'auto-lbl', 'Hari'));
  const days = mk('div', 'auto-days'); const picked = new Set((a.auto_days || []).map(Number));
  for (const [d, t] of HARI) {
    const b = mk('button', 'day' + (picked.has(d) ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(picked.has(d)));
    b.onclick = () => { picked.has(d) ? picked.delete(d) : picked.add(d); b.classList.toggle('on', picked.has(d)); b.setAttribute('aria-pressed', String(picked.has(d))); };
    days.append(b);
  }
  s2.append(days);

  const times = []; for (let h = 0; h <= 23; h++) for (const m of ['00', '30']) times.push(String(h).padStart(2, '0') + ':' + m);
  const sel = (list, val, dflt) => { const s = mk('select'); for (const t of list) { const o = mk('option', null, t); o.value = t; s.append(o); } s.value = list.includes(val) ? val : dflt; return s; };
  const st = sel(times, a.auto_start || '09:00', '09:00'), en = sel([...times.slice(1), '24:00'], a.auto_end || '18:00', '18:00');
  // Pintasan: 24 jam, 7 hari seminggu
  const full = mk('button', 'btn ghost auto-247', '⏱ 24 jam · 7 hari seminggu'); full.type = 'button';
  const warn = mk('p', 'wa-note auto-warn', 'Amaran: mesej waktu malam/subuh lebih mudah dilaporkan pelanggan dan boleh menyebabkan nombor kedai disekat. Had harian & jarak masa tetap terpakai.');
  const paintFull = () => { const is = picked.size === 7 && st.value === '00:00' && en.value === '24:00'; full.classList.toggle('on', is); warn.hidden = !is && !(st.value < '08:00' || en.value > '22:00'); };
  full.onclick = () => {
    for (const [d] of HARI) picked.add(d);
    for (const b of days.children) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
    st.value = '00:00'; en.value = '24:00'; paintFull();
  };
  st.onchange = en.onchange = paintFull;
  days.addEventListener('click', () => setTimeout(paintFull));
  const grid = mk('div', 'wa-grid');
  const l1 = mk('label', null, 'Mula jam'); l1.append(st);
  const l2 = mk('label', null, 'Tamat jam'); l2.append(en);
  grid.append(l1, l2); s2.append(grid, full, warn); paintFull();

  const grid2 = mk('div', 'wa-grid');
  const mx = mk('select'); for (const n of [1, 2, 3]) { const o = mk('option', null, n + ' kali'); o.value = n; mx.append(o); } mx.value = String(a.auto_max_followups || 2);
  const l3 = mk('label', null, 'Susulan auto setiap lead'); l3.append(mx);
  const lk = document.createElement('input'); lk.type = 'checkbox'; lk.checked = a.auto_link_enabled !== false;
  const l4 = mk('label', 'wa-check'); l4.append(lk, document.createTextNode(' Hantar pautan selepas pelanggan balas'));
  grid2.append(l3, l4); sec(3, 'Susulan & pautan').append(grid2); paintMode();

  const save = mk('button', 'btn primary', 'Simpan tetapan auto'); save.type = 'submit';
  const fst = mk('p', 'wa-note auto-sum'); fst.setAttribute('role', 'status');
  const summary = () => {
    if (!auto) return 'Tetapan belum dimuatkan.';
    const hari = HARI.filter(([d]) => (auto.auto_days || []).map(Number).includes(d)).map(([, t]) => t).join(', ') || '—';
    const masa = auto.auto_start === '00:00' && auto.auto_end === '24:00' ? '24 jam' : `${auto.auto_start}–${auto.auto_end}`;
    const modeT = { new: 'Lead Baharu', followup: 'Susulan', both: 'Baharu + susulan' }[auto.auto_mode] || '';
    const rehat = auto.auto_rest_min ? `${auto.auto_batch_size} mesej, rehat ${auto.auto_rest_min} min` : 'Tiada rehat';
    const jam = (d) => new Date(d).toLocaleTimeString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', hour: '2-digit', minute: '2-digit', hour12: false });
    const rehatNow = auto.rest_until ? ` · Sedang rehat hingga ${jam(auto.rest_until)}` : (auto.next_at && auto.auto_enabled ? ` · Mesej seterusnya ~${jam(auto.next_at)}` : '');
    const jarak = auto.auto_gap_min ? ` · Jarak ${auto.auto_gap_min}–${auto.auto_gap_max} min` : '';
    return `${auto.auto_enabled ? 'Aktif' : 'Tutup'} · ${modeT} · ${(auto.auto_days || []).length === 7 ? 'Setiap hari' : hari} · ${masa}${jarak} · ${rehat} · Auto hari ini: ${auto.auto_sent_today || 0}` + rehatNow + (auto.waha_enabled ? '' : ' · WAHA belum aktif');
  };
  fst.textContent = summary();
  const foot = mk('div', 'auto-foot'); foot.append(save, fst);
  card.append(foot);
  card.onsubmit = async (e) => {
    e.preventDefault();
    if (on.checked && !picked.size) { fst.textContent = 'Pilih sekurang-kurangnya satu hari.'; return; }
    if (st.value >= en.value) { fst.textContent = 'Masa mula mesti sebelum masa tamat.'; return; }
    save.disabled = true; fst.textContent = 'Menyimpan...';
    const { data, error } = await client.rpc('tiktok_auto_settings_set', { p_enabled: on.checked, p_days: [...picked], p_start: st.value, p_end: en.value, p_max: Number(mx.value), p_link: lk.checked, p_mode: mode });
    save.disabled = false;
    if (error) { fst.textContent = 'Gagal: ' + error.message; return; }
    auto = data; fst.textContent = 'Disimpan. ' + summary();
    renderTools();
    document.querySelector('.wa-area-hero')?.replaceWith(heroStats());
    document.querySelector('.wa-area-quick')?.replaceWith(quickCard());
    $('wa-panel-status').textContent = 'Tetapan auto susulan disimpan.';
  };
  return card;
}

// ---------- Status WhatsApp: bezakan Manual dan WAHA ----------
const fmt = (d) => new Date(d).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
function addSend(x, channel, status, sender_session = null) {
  x.sends = [{ channel, status, sender_session, sent_by: me.id, created_at: new Date().toISOString() }, ...(x.sends || [])];
  paintBadge(x);
}
function chip(cls, label, sub) {
  const c = mk('span', 'wa-chip ' + cls, label);
  if (sub) { c.append(' ', mk('small', null, sub)); }
  return c;
}
function paintBadge(x) {
  const list = x.sends || [];
  x.badge.replaceChildren();
  if (x.r.replied_at) { const c = chip('reply', 'Dah balas', fmt(x.r.replied_at)); if (x.r.last_reply) c.title = x.r.last_reply; x.badge.append(c); }
  if (!list.length) { if (!x.r.replied_at) x.badge.append(chip('none', 'Belum WhatsApp')); return; }
  const manual = list.filter((s) => s.channel === 'manual');
  const sent = list.filter((s) => s.channel === 'waha' && s.status === 'sent' && !s.auto);
  const autoSent = list.filter((s) => s.channel === 'waha' && s.status === 'sent' && s.auto);
  const failed = list.filter((s) => s.channel === 'waha' && s.status === 'failed');
  if (manual.length) x.badge.append(chip('manual', 'Manual' + (manual.length > 1 ? ' ×' + manual.length : ''), fmt(manual[0].created_at) + ' · ' + (hooks.senderName?.(manual[0].sent_by) || 'Tidak direkodkan')));
  if (sent.length) x.badge.append(chip('waha', 'WAHA dihantar' + (sent.length > 1 ? ' ×' + sent.length : ''), fmt(sent[0].created_at) + ' · ' + (hooks.senderName?.(sent[0].sent_by) || 'Tidak direkodkan') + (sent[0].sender_session ? ' · ' + senderLabel(sent[0].sender_session) : '')));
  if (autoSent.length) x.badge.append(chip('auto', 'Auto susulan' + (autoSent.length > 1 ? ' ×' + autoSent.length : ''), fmt(autoSent[0].created_at) + (autoSent[0].sender_session ? ' · 📱 ' + senderLabel(autoSent[0].sender_session) : '')));
  // Tunjuk gagal hanya jika ia cubaan WAHA terkini (selepas hantaran berjaya terakhir)
  const okAll = list.filter((s) => s.channel === 'waha' && s.status === 'sent');
  if (failed.length && (!okAll.length || new Date(failed[0].created_at) > new Date(okAll[0].created_at))) x.badge.append(chip('fail', 'WAHA gagal', fmt(failed[0].created_at) + (failed[0].sender_session ? ' · 📱 ' + senderLabel(failed[0].sender_session) : '')));
}
export async function loadBadges() {
  const items = leads.slice();
  if (!items.length) return;
  const { data, error } = await client.from('tiktok_wa_sends').select('lead_id,channel,status,created_at,sent_by,auto,sender_session')
    .in('lead_id', items.map((x) => x.r.id)).order('created_at', { ascending: false }).limit(1000);
  if (error) return; // jadual belum tersedia: biar kosong
  const by = new Map();
  for (const s of data || []) { if (!by.has(s.lead_id)) by.set(s.lead_id, []); by.get(s.lead_id).push(s); }
  for (const x of items) { if (!leads.includes(x)) continue; x.sends = by.get(x.r.id) || []; paintBadge(x); }
}
