// Sistem Tuisyen — urus akaun (projek abedinauto's Project)
// Tindakan: daftar_pusat (awam), tambah_guru (pemilik), aktif_ibubapa (awam, perlu kod akses)
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL = Deno.env.get('SUPABASE_URL')!;
const SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(URL, SVC, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const salah = (m: string, s = 400) => res({ error: m }, s);
const digits = (t: unknown) => { let d = String(t ?? '').replace(/\D/g, ''); if (d.startsWith('60')) d = d.slice(1); return d; };
const emailIbu = (d: string) => `ib${d}@ibubapa.tuisyen.abedinauto.my`;
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'pusat';
const emelSah = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const sudahAda = (m: string) => /already|registered|exists/i.test(m);

async function pemanggil(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  return error ? null : data.user;
}

async function cariIdEmel(email: string) {
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) return u.id;
    if (data.users.length < 200) break;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const b = await req.json();
    const a = b.action;

    if (a === 'daftar_pusat') {
      const namaPusat = String(b.nama_pusat ?? '').trim();
      const nama = String(b.nama ?? '').trim();
      const email = String(b.email ?? '').trim().toLowerCase();
      const password = String(b.password ?? '');
      const tel = String(b.tel ?? '').trim();
      if (namaPusat.length < 3 || nama.length < 2) return salah('Isi nama pusat dan nama anda.');
      if (!emelSah(email)) return salah('E-mel tidak sah.');
      if (password.length < 8) return salah('Kata laluan minimum 8 aksara.');
      if (digits(tel).length < 9) return salah('Nombor telefon tidak sah.');
      const { data: cu, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { nama } });
      if (ce) return salah(sudahAda(ce.message) ? 'E-mel ini sudah ada akaun. Sila log masuk.' : ce.message);
      const base = slugify(namaPusat);
      let slug = base;
      for (let i = 2; i < 60; i++) {
        const { data: ex } = await admin.from('tu_pusat').select('id').eq('slug', slug).maybeSingle();
        if (!ex) break;
        slug = `${base}-${i}`;
      }
      const { data: p, error: pe } = await admin.from('tu_pusat').insert({ slug, nama: namaPusat, telefon: tel }).select().single();
      if (pe) { await admin.auth.admin.deleteUser(cu.user.id); return salah(pe.message); }
      const { error: ae } = await admin.from('tu_ahli').insert({ pusat_id: p.id, user_id: cu.user.id, peranan: 'pemilik', nama, email, tel: digits(tel) });
      if (ae) return salah(ae.message);
      return res({ ok: true, slug });
    }

    if (a === 'tambah_guru') {
      const u = await pemanggil(req);
      if (!u) return salah('Sila log masuk semula.', 401);
      const { data: me } = await admin.from('tu_ahli').select('id').eq('pusat_id', b.pusat_id).eq('user_id', u.id).eq('peranan', 'pemilik').eq('aktif', true).maybeSingle();
      if (!me) return salah('Hanya pemilik pusat boleh tambah guru.', 403);
      const nama = String(b.nama ?? '').trim();
      const email = String(b.email ?? '').trim().toLowerCase();
      const password = String(b.password ?? '');
      if (nama.length < 2) return salah('Isi nama guru.');
      if (!emelSah(email)) return salah('E-mel tidak sah.');
      let uid: string | null = null;
      let sedia = false;
      const { data: cu, error: ce } = await admin.auth.admin.createUser({ email, password: password.length >= 8 ? password : crypto.randomUUID(), email_confirm: true, user_metadata: { nama } });
      if (ce) {
        if (!sudahAda(ce.message)) return salah(ce.message);
        uid = await cariIdEmel(email);
        sedia = true;
        if (!uid) return salah('E-mel ini sudah wujud tetapi tidak dijumpai.');
      } else {
        if (password.length < 8) { await admin.auth.admin.deleteUser(cu.user.id); return salah('Kata laluan minimum 8 aksara.'); }
        uid = cu.user.id;
      }
      const { data: ex } = await admin.from('tu_ahli').select('id,peranan').eq('pusat_id', b.pusat_id).eq('user_id', uid).maybeSingle();
      if (ex) {
        if (ex.peranan !== 'guru') return salah('Akaun ini sudah berdaftar dengan peranan lain di pusat ini.');
        await admin.from('tu_ahli').update({ aktif: true, nama }).eq('id', ex.id);
        return res({ ok: true, id: ex.id, sedia_ada: true });
      }
      const { data: ins, error: ie } = await admin.from('tu_ahli').insert({ pusat_id: b.pusat_id, user_id: uid, peranan: 'guru', nama, email }).select('id').single();
      if (ie) return salah(ie.message);
      return res({ ok: true, id: ins.id, sedia_ada: sedia });
    }

    if (a === 'aktif_ibubapa') {
      const d = digits(b.tel);
      const kod = String(b.kod ?? '').trim();
      const password = String(b.password ?? '');
      if (d.length < 9) return salah('Nombor telefon tidak sah.');
      if (!/^\d{6}$/.test(kod)) return salah('Kod akses mesti 6 digit.');
      if (password.length < 8) return salah('Kata laluan minimum 8 aksara.');
      const { data: rows } = await admin.from('tu_akses').select('pusat_id').eq('tel_digits', d).eq('kod', kod);
      if (!rows?.length) return salah('Nombor telefon atau kod akses salah.');
      const email = emailIbu(d);
      let uid: string | null = null;
      const { data: cu, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { tel: d } });
      if (ce) {
        if (!sudahAda(ce.message)) return salah(ce.message);
        const { data: lama } = await admin.from('tu_ahli').select('user_id').eq('tel', d).eq('peranan', 'ibubapa').limit(1).maybeSingle();
        uid = lama?.user_id ?? await cariIdEmel(email);
        if (!uid) return salah('Ralat akaun. Sila hubungi pusat.');
        await admin.auth.admin.updateUserById(uid, { password });
      } else uid = cu.user.id;
      for (const r of rows) {
        const { data: anak } = await admin.from('tu_pelajar').select('wali,tel').eq('pusat_id', r.pusat_id);
        const w = (anak ?? []).find((x) => digits(x.tel) === d);
        const { data: ex } = await admin.from('tu_ahli').select('id').eq('pusat_id', r.pusat_id).eq('user_id', uid).maybeSingle();
        if (!ex) await admin.from('tu_ahli').insert({ pusat_id: r.pusat_id, user_id: uid, peranan: 'ibubapa', nama: w?.wali ?? 'Ibu bapa', tel: d });
        await admin.from('tu_akses').update({ digunakan_oleh: uid }).eq('pusat_id', r.pusat_id).eq('tel_digits', d);
      }
      return res({ ok: true, email });
    }

    return salah('Tindakan tidak dikenali.');
  } catch (e) {
    return res({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
