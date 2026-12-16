// WhatsApp Manager – dashboard (V186). Semua teks pelanggan dipapar guna textContent (bukan innerHTML).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const SB = 'https://buzpdyvvoiqgbeventwm.supabase.co';
const client = createClient(SB, 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0');
const $ = (id) => document.getElementById(id);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmt = (d) => d ? new Date(d).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-';
const STATUS = { WORKING: ['Online', 'ok'], SCAN_QR_CODE: ['Perlu scan QR', ''], STARTING: ['Memulakan…', ''], STOPPED: ['Berhenti', 'bad'], FAILED: ['Gagal', 'bad'], NOT_FOUND: ['Tiada di WAHA', 'bad'], ERROR: ['Tak dapat sambung', 'bad'] };
const autoSynced = new Set();
let hooksChecked = false;
let me = null, isOwner = false, tab = 'sesi', sessions = [], cur = null, timer = null, qrTimer = null;

async function api(action, body = {}) {
  const { data: { session } } = await client.auth.getSession();
  const r = await fetch(SB + '/functions/v1/wa-manager', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session?.access_token || ''), apikey: 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0' }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Ralat ' + r.status);
  return j;
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { alert(e.message || e); } };

// ---------- Sync sejarah chat ----------
const syncing = new Set();
async function syncSession(session, onProgress) {
  if (syncing.has(session)) return; syncing.add(session);
  try {
    let offset = 0, chats = 0, msgs = 0;
    for (let i = 0; i < 100; i++) {
      const j = await api('sync', { session, offset });
      chats += j.chats; msgs += j.msgs; offset = j.next;
      if (onProgress) onProgress(`${chats} chat, ${msgs} mesej disalin…`);
      if (j.done) break;
    }
    return { chats, msgs };
  } finally { syncing.delete(session); }
}
async function syncAll(onProgress) {
  await loadSessions();
  for (const s of sessions.filter((x) => x.status === 'WORKING')) await syncSession(s.session, (t) => onProgress && onProgress(s.label + ': ' + t));
}

// ---------- Nombor & QR ----------
async function loadSessions() { ({ data: sessions } = await client.from('wa_sessions').select('*').order('created_at')); sessions = sessions || []; }
async function renderSesi() {
  const v = $('v-sesi'); await loadSessions(); v.replaceChildren();
  if (isOwner) {
    const c = mk('div', 'card'); c.append(mk('b', '', 'Tambah nombor'), mk('p', 'mut', 'Nama sesi: huruf kecil/nombor sahaja (contoh: abedin, fixmobile). Selepas tambah, tekan "Tunjuk QR" dan scan dari WhatsApp › Peranti dipautkan.'));
    const r = mk('div', 'row'), n = mk('input'), l = mk('input'), b = mk('button', 'btn pri', 'Tambah');
    n.placeholder = 'nama sesi'; l.placeholder = 'label (cth. Abe Din Auto)';
    b.onclick = guard(async () => { b.disabled = true; try { await api('session_add', { session: n.value.trim().toLowerCase(), label: l.value.trim() }); renderSesi(); } finally { b.disabled = false; } });
    r.append(n, l, b); c.append(r); v.append(c);
  }
  if (isOwner && !hooksChecked) { hooksChecked = true; api('hooks_fix').catch(() => {}); }
  try { await api('status'); await loadSessions(); } catch (e) { v.append(mk('p', 'mut', 'Status WAHA: ' + e.message)); }
  if (!sessions.length) v.append(mk('p', 'mut', 'Belum ada nombor.'));
  for (const s of sessions) {
    const c = mk('div', 'card'), [t, cls] = STATUS[s.status] || [s.status, ''];
    const top = mk('div', 'row'); top.append(mk('b', '', s.label), mk('span', 'pill ' + cls, t), mk('span', 'mut', s.phone ? '+' + s.phone : ''));
    c.append(top);
    if (isOwner) {
      const r = mk('div', 'row'); r.style.marginTop = '8px';
      const q = mk('button', 'btn', 'Tunjuk QR'), st = mk('button', 'btn', 'Mula'), lo = mk('button', 'btn bad', 'Logout'), rm = mk('button', 'btn bad', 'Buang');
      const box = mk('div'); box.style.marginTop = '8px';
      q.onclick = guard(() => showQr(s.session, box));
      st.onclick = guard(async () => { await api('session_start', { session: s.session }); renderSesi(); });
      lo.onclick = guard(async () => { if (confirm('Putuskan nombor ' + s.label + '?')) { await api('session_logout', { session: s.session }); renderSesi(); } });
      rm.onclick = guard(async () => { if (confirm('Buang sesi ' + s.label + ' dan semua datanya dari dashboard?')) { await api('session_remove', { session: s.session }); renderSesi(); } });
      const sy = mk('button', 'btn', 'Sync chat'), sp = mk('span', 'mut');
      sy.onclick = guard(async () => { sy.disabled = true; try { const x = await syncSession(s.session, (t) => { sp.textContent = t; }); sp.textContent = `Siap: ${x?.chats || 0} chat, ${x?.msgs || 0} mesej baharu.`; } finally { sy.disabled = false; } });
      r.append(q, st, sy, lo, rm, sp); c.append(r, box);
      if (s.status === 'WORKING' && !autoSynced.has(s.session)) { autoSynced.add(s.session); client.from('wa_contacts').select('id', { count: 'exact', head: true }).eq('session', s.session).then(({ count }) => { if (!count) { sp.textContent = 'Menyalin chat sedia ada…'; syncSession(s.session, (t) => { sp.textContent = t; }).then(() => { sp.textContent = 'Chat sedia ada telah disalin ke Inbox.'; }).catch((e) => { sp.textContent = 'Sync gagal: ' + e.message; }); } }); }
    }
    v.append(c);
  }
}
async function showQr(session, box) {
  clearInterval(qrTimer);
  const tick = async () => {
    const j = await api('qr', { session });
    box.replaceChildren();
    if (j.image) { const i = mk('img', 'qr'); i.src = j.image; i.alt = 'QR WhatsApp'; box.append(i, mk('p', 'mut', 'Scan dengan WhatsApp › Peranti dipautkan. QR dikemas kini automatik.')); }
    else if (j.status === 'WORKING') { box.append(mk('p', '', 'Berjaya disambung' + (j.phone ? ': +' + j.phone : '') + '.')); clearInterval(qrTimer); setTimeout(renderSesi, 800); }
    else box.append(mk('p', 'mut', 'Status: ' + j.status + '. Tekan "Mula" jika sesi berhenti.'));
  };
  await tick(); qrTimer = setInterval(() => tick().catch(() => {}), 6000);
}

// ---------- Inbox ----------
let selChat = null;
async function renderInbox() {
  const v = $('v-inbox'); await loadSessions();
  if (!v.firstChild) {
    const g = mk('div', 'inbox'), l = mk('div', 'card'), t = mk('div', 'card');
    l.id = 'ix-l'; t.id = 'ix-t';
    const sel = mk('select'); sel.id = 'ix-s';
    const q = mk('input'); q.id = 'ix-q'; q.placeholder = 'Cari nama / nombor'; q.style.width = '100%'; q.oninput = () => loadContacts();
    const tg = mk('select'); tg.id = 'ix-tag'; tg.onchange = () => loadContacts();
    const imp = mk('button', 'btn', 'Import kontak'); imp.hidden = !isOwner; imp.onclick = () => importDialog();
    l.append(sel, q, tg, imp, mk('div', 'list')); l.lastChild.id = 'ix-list';
    t.append(mk('b', '', 'Pilih chat')); t.firstChild.id = 'ix-h';
    const meta = mk('div', 'row'); meta.id = 'ix-meta'; t.append(meta);
    const th = mk('div', 'thread'); th.id = 'ix-th';
    const rb = mk('div', 'row'), ta = mk('textarea'), send = mk('button', 'btn pri', 'Hantar'), as = mk('select');
    ta.id = 'ix-ta'; ta.rows = 2; ta.placeholder = 'Taip balasan… (Enter = hantar, Shift+Enter = baris baharu)'; as.id = 'ix-as'; as.title = 'Assign kepada staff';
    send.onclick = guard(async () => {
      if (!selChat || !ta.value.trim()) return; send.disabled = true;
      try { await api('reply', { session: selChat.session, chat_id: selChat.chat_id, text: ta.value }); ta.value = ''; await openChat(selChat); } finally { send.disabled = false; }
    });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!send.disabled) send.click(); } });
    as.onchange = guard(async () => { if (selChat) await client.from('wa_contacts').update({ assigned_to: as.value || null }).eq('id', selChat.id); });
    rb.append(as); t.append(th, ta, rb); rb.append(send);
    g.append(l, t); v.append(g);
    sel.onchange = () => loadContacts();
    const { data: st } = await client.from('profiles').select('id,full_name').eq('enabled', true);
    for (const p of [{ id: '', full_name: '— tiada assign —' }, ...(st || [])]) { const o = mk('option', '', p.full_name || 'Staff'); o.value = p.id; as.append(o); }
  }
  const sel = $('ix-s'); const keep = sel.value; sel.replaceChildren();
  for (const s of sessions) { const o = mk('option', '', s.label); o.value = s.session; sel.append(o); }
  if (keep) sel.value = keep;
  await loadContacts();
}
async function loadContacts() {
  const s = $('ix-s').value; const list = $('ix-list'); if (!s) return;
  let qy = client.from('wa_contacts').select('*').eq('session', s);
  const term = $('ix-q').value.trim().replace(/[%,()]/g, '');
  if (term) qy = qy.or(`name.ilike.%${term}%,phone.ilike.%${term}%`);
  if ($('ix-tag').value) qy = qy.contains('tags', [$('ix-tag').value]);
  const { data } = await qy.order('last_msg_at', { ascending: false, nullsFirst: false }).limit(100);
  const { data: allTags } = await client.from('wa_contacts').select('tags').eq('session', s).limit(1000);
  const tagSet = [...new Set((allTags || []).flatMap((x) => x.tags || []))].sort(), tsel = $('ix-tag'), keepTag = tsel.value;
  tsel.replaceChildren(); const o0 = mk('option', '', 'Semua tag'); o0.value = ''; tsel.append(o0);
  for (const t of tagSet) { const o = mk('option', '', t); o.value = t; tsel.append(o); }
  tsel.value = tagSet.includes(keepTag) ? keepTag : '';
  list.replaceChildren();
  for (const c of data || []) {
    const d = mk('div', 'ct' + (selChat?.id === c.id ? ' on' : '')); d.append(mk('b', '', (c.name || c.phone || c.chat_id) + (c.unread ? ` (${c.unread})` : '')), mk('span', 'mut', (c.phone || '') + ' · ' + fmt(c.last_msg_at) + (c.opted_out ? ' · berhenti' : '') + (c.tags?.length ? ' · #' + c.tags.join(' #') : '')));
    d.onclick = () => openChat(c); list.append(d);
  }
  if (!data?.length) list.append(mk('p', 'mut', 'Belum ada chat. Mesej masuk akan muncul di sini.'));
}
async function openChat(c) {
  selChat = c; $('ix-h').textContent = (c.name || c.phone) + ' · ' + (c.phone || ''); $('ix-as').value = c.assigned_to || '';
  const { data } = await client.from('wa_messages').select('*').eq('session', c.session).eq('chat_id', c.chat_id).order('created_at', { ascending: false }).limit(60);
  const th = $('ix-th'); th.replaceChildren();
  for (const m of (data || []).reverse()) { const e = mk('div', 'm ' + m.direction, m.body || '(media)'); e.append(mk('small', '', fmt(m.created_at) + (m.auto ? ' · auto' : ''))); th.append(e); }
  th.scrollTop = th.scrollHeight;
  renderMeta(c);
  if (c.unread) { await client.from('wa_contacts').update({ unread: 0 }).eq('id', c.id); c.unread = 0; }
  loadContacts();
}

async function renderMeta(c) {
  const m = $('ix-meta'); m.replaceChildren();
  const tags = mk('input'); tags.value = (c.tags || []).join(', '); tags.placeholder = 'tag, dipisah koma'; tags.style.flex = '1';
  const sv = mk('button', 'btn', 'Simpan tag');
  sv.onclick = guard(async () => {
    const t = [...new Set(tags.value.split(',').map((x) => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 12);
    const { error } = await client.from('wa_contacts').update({ tags: t }).eq('id', c.id); if (error) throw error; c.tags = t; loadContacts();
  });
  m.append(tags, sv);
  // Pautan ke TikTok Lead (jika nombor sama & staff ada akses)
  if (c.phone) {
    const { data: ld } = await client.from('tiktok_leads').select('id,name,status').eq('phone', c.phone).limit(1);
    if (ld?.length) {
      const L = { new: 'Baharu', contacted: 'Dihubungi', interested: 'Berminat', closed: 'Selesai', not_interested: 'Tidak berminat' };
      const a = mk('a', 'btn', 'TikTok Lead: ' + (L[ld[0].status] || ld[0].status)); a.href = '/tiktok-leads.html'; m.append(a);
    }
  }
}
function importDialog() {
  const sesi = $('ix-s').value; if (!sesi) return alert('Tambah nombor dahulu.');
  const text = prompt('Tampal senarai kontak (satu baris: nama,nombor). Contoh:\nAli,0123456789\nKontak import hanya untuk rekod dan tag. Mereka TIDAK akan dapat kempen sehingga mereka sendiri mesej kedai.');
  if (!text) return;
  const rows = [], bad = [];
  for (const line of text.split('\n')) {
    const t = line.trim(); if (!t) continue;
    const parts = t.split(/[,;\t]/).map((x) => x.trim()); const raw = (parts[1] || parts[0] || '').replace(/\D/g, ''); const name = parts.length > 1 ? parts[0] : '';
    const num = raw.startsWith('60') ? raw : raw.startsWith('0') ? '6' + raw : raw;
    if (/^601\d{8,9}$/.test(num)) rows.push({ session: sesi, chat_id: num + '@c.us', phone: '+' + num, name: name.slice(0, 80) || null, source: 'import', tags: ['import'] }); else bad.push(t);
  }
  guard(async () => {
    if (!rows.length) throw new Error('Tiada nombor sah (format 01x...).');
    const { error } = await client.from('wa_contacts').upsert(rows, { onConflict: 'session,chat_id', ignoreDuplicates: true });
    if (error) throw error;
    alert(`${rows.length} kontak diimport.` + (bad.length ? ` ${bad.length} baris tidak sah dilangkau.` : '')); loadContacts();
  })();
}

// ---------- Kempen ----------
async function statsCard() {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const cnt = async (f) => { let q = client.from('wa_messages').select('id', { count: 'exact', head: true }).gte('created_at', since); q = f(q); const { count } = await q; return count || 0; };
  const [inn, out, camp, rep] = await Promise.all([cnt((q) => q.eq('direction', 'in')), cnt((q) => q.eq('direction', 'out')), cnt((q) => q.eq('auto', 'campaign')), cnt((q) => q.eq('auto', 'reply'))]);
  const c = mk('div', 'card'); c.append(mk('b', '', 'Statistik 7 hari'), mk('p', 'mut', `Diterima ${inn} · Dihantar ${out} · Kempen ${camp} · Auto-reply ${rep}`));
  return c;
}
async function renderKempen() {
  const v = $('v-kempen'); await loadSessions(); v.replaceChildren();
  v.append(await statsCard());
  v.append(mk('p', 'mut', 'Kempen hanya dihantar kepada kontak yang pernah mesej kedai dan belum berhenti melanggan. Hantaran ikut had batch + rehat dan dalam waktu operasi sahaja.'));
  if (isOwner) {
    const c = mk('div', 'card'); c.append(mk('b', '', 'Kempen baharu (draf)'));
    const name = mk('input'), ses = mk('select'), tpl = mk('textarea'), nums = mk('div', 'row');
    const tagIn = mk('input'); tagIn.placeholder = 'Sasar tag (kosong = semua kontak layak)'; name.placeholder = 'Nama kempen'; for (const s of sessions) { const o = mk('option', '', s.label); o.value = s.session; ses.append(o); }
    tpl.rows = 6; tpl.placeholder = 'Satu ayat setiap baris (boleh banyak variasi). Guna {nama} untuk nama pelanggan. Tiada pautan dalam ayat pertama.';
    const mkn = (ph, val) => { const i = mk('input'); i.type = 'number'; i.value = val; i.title = ph; i.style.width = '90px'; return [i, mk('span', 'mut', ph)]; };
    const [bs, l1] = mkn('mesej/batch', 5), [rs, l2] = mkn('rehat minit', 30), [g1, l3] = mkn('jarak min', 5), [g2, l4] = mkn('jarak maks', 15);
    nums.append(bs, l1, rs, l2, g1, l3, g2, l4);
    const b = mk('button', 'btn pri', 'Simpan draf');
    b.onclick = guard(async () => {
      const templates = tpl.value.split('\n').map((x) => x.trim()).filter(Boolean);
      if (!name.value.trim() || !templates.length || !ses.value) throw new Error('Isi nama, nombor dan sekurang-kurangnya satu ayat.');
      const { error } = await client.from('wa_campaigns').insert({ name: name.value.trim(), session: ses.value, templates, batch_size: +bs.value, rest_min: +rs.value, gap_min: +g1.value, gap_max: Math.max(+g2.value, +g1.value), created_by: me.id, tag: tagIn.value.trim().toLowerCase().replace(/^#/, '') || null });
      if (error) throw error; renderKempen();
    });
    c.append(name, ses, tagIn, tpl, nums, b); v.append(c);
  }
  const { data } = await client.from('wa_campaigns').select('*').order('created_at', { ascending: false }).limit(30);
  for (const k of data || []) {
    const { data: recs } = await client.from('wa_campaign_recipients').select('status,sent_at,wa_contacts(last_in_at)').eq('campaign_id', k.id);
    const cnt = (s) => (recs || []).filter((r) => r.status === s).length;
    const c = mk('div', 'card'), top = mk('div', 'row');
    top.append(mk('b', '', k.name), mk('span', 'pill', k.status), mk('span', 'mut', k.tag ? '#' + k.tag : ''), mk('span', 'mut', `hantar ${cnt('sent')} · dibalas ${(recs || []).filter((r) => r.status === 'sent' && r.wa_contacts?.last_in_at && r.wa_contacts.last_in_at > r.sent_at).length} · tunggu ${cnt('pending')} · gagal ${cnt('failed')} · langkau ${cnt('skipped')}`));
    c.append(top);
    const prev = mk('p', 'mut', 'Contoh ayat: ' + k.templates[0].slice(0, 160)); c.append(prev);
    if (k.rest_until && new Date(k.rest_until) > new Date()) c.append(mk('p', 'mut', 'Rehat sehingga ' + fmt(k.rest_until)));
    if (isOwner) {
      const r = mk('div', 'row');
      if (k.status === 'draft') { const s = mk('button', 'btn pri', 'Mula'); s.onclick = guard(async () => { if (!confirm(`Mulakan "${k.name}"? Contoh ayat:\n\n${k.templates[0]}\n\nHantar kepada kontak yang pernah mesej kedai.`)) return; const j = await api('campaign_start', { campaign_id: k.id }); alert(j.recipients + ' penerima dijadualkan.'); renderKempen(); }); r.append(s); }
      if (k.status === 'running') { const p = mk('button', 'btn', 'Jeda'); p.onclick = guard(async () => { await client.from('wa_campaigns').update({ status: 'paused' }).eq('id', k.id); renderKempen(); }); r.append(p); }
      if (k.status === 'paused') { const p = mk('button', 'btn pri', 'Sambung'); p.onclick = guard(async () => { await client.from('wa_campaigns').update({ status: 'running', next_at: null }).eq('id', k.id); renderKempen(); }); r.append(p); }
      if (k.status !== 'running') { const d = mk('button', 'btn bad', 'Padam'); d.onclick = guard(async () => { if (confirm('Padam kempen?')) { await client.from('wa_campaigns').delete().eq('id', k.id); renderKempen(); } }); r.append(d); }
      c.append(r);
    }
    v.append(c);
  }
}

// ---------- Auto-reply ----------
async function renderAuto() {
  const v = $('v-auto'); await loadSessions(); v.replaceChildren();
  v.append(mk('p', 'mut', 'Balasan automatik sekali sahaja setiap pelanggan dalam 6 jam. Kata kunci dipisah dengan koma. Kosongkan kata kunci + tandakan "luar waktu" untuk mesej di luar waktu operasi. Pelanggan yang taip STOP tidak akan dibalas dan tidak masuk kempen.'));
  if (isOwner) {
    const c = mk('div', 'card'), lb = mk('input'), kw = mk('input'), rp = mk('textarea'), ow = mk('input'), r = mk('div', 'row'), b = mk('button', 'btn pri', 'Simpan');
    lb.placeholder = 'Label (cth. Harga)'; kw.placeholder = 'kata kunci: harga, berapa, price'; rp.rows = 3; rp.placeholder = 'Balasan. {nama} = nama pelanggan'; ow.type = 'checkbox';
    const ol = mk('label', 'mut'); ol.append(ow, ' hanya luar waktu operasi');
    b.onclick = guard(async () => {
      if (!lb.value.trim() || !rp.value.trim()) throw new Error('Isi label dan balasan.');
      const { error } = await client.from('wa_autoreplies').insert({ label: lb.value.trim(), keywords: kw.value.split(',').map((x) => x.trim()).filter(Boolean), reply: rp.value.trim(), only_outside_hours: ow.checked });
      if (error) throw error; renderAuto();
    });
    r.append(ol, b); c.append(lb, kw, rp, r); v.append(c);
  }
  const { data } = await client.from('wa_autoreplies').select('*').order('created_at');
  for (const a of data || []) {
    const c = mk('div', 'card'), r = mk('div', 'row');
    r.append(mk('b', '', a.label), mk('span', 'pill ' + (a.active ? 'ok' : ''), a.active ? 'aktif' : 'mati'), mk('span', 'mut', a.only_outside_hours ? 'luar waktu' : a.keywords.join(', ')));
    c.append(r, mk('p', 'mut', a.reply));
    if (isOwner) {
      const t = mk('button', 'btn', a.active ? 'Matikan' : 'Aktifkan'), d = mk('button', 'btn bad', 'Padam');
      t.onclick = guard(async () => { await client.from('wa_autoreplies').update({ active: !a.active }).eq('id', a.id); renderAuto(); });
      d.onclick = guard(async () => { if (confirm('Padam?')) { await client.from('wa_autoreplies').delete().eq('id', a.id); renderAuto(); } });
      c.append(t, ' ', d);
    }
    v.append(c);
  }
}

// ---------- Tetapan ----------
async function renderSet() {
  const v = $('v-set'); v.replaceChildren();
  if (!isOwner) { v.append(mk('p', 'mut', 'Hanya owner.')); return; }
  const { data: s } = await client.rpc('wa_settings_get');
  const c = mk('div', 'card'); c.append(mk('b', '', 'Waktu operasi (untuk auto-reply luar waktu & kempen)'));
  const st = mk('input'), en = mk('input'); st.type = en.type = 'time'; st.value = String(s.open_start).slice(0, 5); en.value = String(s.open_end).slice(0, 5);
  const days = mk('div', 'row'), names = ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'], boxes = [];
  names.forEach((n, i) => { const l = mk('label', 'mut'), b = mk('input'); b.type = 'checkbox'; b.checked = s.open_days.includes(i); boxes.push(b); l.append(b, ' ' + n); days.append(l); });
  const b = mk('button', 'btn pri', 'Simpan');
  b.onclick = guard(async () => { const { error } = await client.rpc('wa_settings_set', { p_days: boxes.map((x, i) => x.checked ? i : -1).filter((i) => i >= 0), p_start: st.value, p_end: en.value }); if (error) throw error; alert('Disimpan.'); });
  c.append(days, st, ' – ', en, ' ', b); v.append(c);
  const { data: tok } = await client.rpc('wa_hook_url_token');
  const n = mk('div', 'card'); n.append(mk('b', '', 'Webhook'), mk('p', 'mut', 'Didaftarkan automatik pada setiap sesi yang ditambah di sini (token: ' + String(tok).slice(0, 4) + '…). Sesi lama yang ditambah di luar halaman ini perlu ditambah semula melalui "Tambah nombor" supaya inbox menerima mesej.'));
  v.append(n);
}

// ---------- Realtime: chat masuk serta-merta ----------
let rtTimer = null;
function liveRefresh() {
  clearTimeout(rtTimer);
  rtTimer = setTimeout(() => { if (tab !== 'inbox' || !$('ix-s')) return; loadContacts(); if (selChat) openChat(selChat); }, 250);
}
client.channel('wa-live')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_messages' }, liveRefresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_contacts' }, liveRefresh)
  .subscribe();

const RENDER = { sesi: renderSesi, inbox: renderInbox, kempen: renderKempen, auto: renderAuto, set: renderSet };
async function show(t) {
  tab = t; clearInterval(timer); clearInterval(qrTimer);
  for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.t === t);
  for (const k of Object.keys(RENDER)) $('v-' + k).hidden = k !== t;
  await RENDER[t]().catch((e) => $('v-' + t).append(mk('p', 'mut', 'Ralat: ' + e.message)));
  if (t === 'inbox') timer = setInterval(() => { loadContacts(); if (selChat) openChat(selChat); }, 20000);
}
$('tabs').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) show(b.dataset.t); };

(async () => {
  const { data: { session } } = await client.auth.getSession();
  if (!session) { $('msg').replaceChildren(mk('p', '', 'Sila log masuk di sistem dahulu, kemudian buka semula halaman ini.')); return; }
  const { data: p } = await client.from('profiles').select('id,full_name,role,enabled,permissions').eq('id', session.user.id).maybeSingle();
  me = p; isOwner = p?.enabled === true && p.role === 'owner';
  if (!(isOwner || (p?.enabled === true && p.permissions?.wa === true))) { $('msg').replaceChildren(mk('p', '', 'Anda tiada akses ke modul WhatsApp. Minta owner benarkan.')); return; }
  $('who').textContent = p.full_name || ''; $('msg').remove(); show('sesi');
})();
