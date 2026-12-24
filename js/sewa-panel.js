// Abe Din Auto – panel "Sewa" dalam dashboard.
// V230: modul Sewa kini dalam projek Supabase utama yang sama dengan dashboard,
// jadi panel ini terus guna sesi login dashboard (tiada sewa-bridge / projek berasingan).
import { mountSewa } from './sewa.js?v=gabung1';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function info(host, msg, retry, opts) {
  host.innerHTML = `<div style="max-width:420px;margin:24px auto;padding:20px;border:1px solid #2a3233;border-radius:18px;background:#121718;color:#f3eee2;font:15px/1.45 Inter,-apple-system,sans-serif">
    <b style="display:block;margin-bottom:6px">Sewa</b><span style="color:${retry ? '#f08a7e' : '#969da8'}">${esc(msg)}</span>
    ${retry ? '<button type="button" data-retry style="display:block;margin-top:14px;font:inherit;font-weight:700;border-radius:12px;border:1px solid #d8ad57;background:#d8ad57;color:#0b0d0e;padding:10px 16px;cursor:pointer">Cuba lagi</button>' : ''}</div>`;
  if (retry) host.querySelector('[data-retry]').onclick = () => mountSewaPanel(host, opts);
}

export async function mountSewaPanel(host, opts = {}) {
  info(host, 'Menyambung ke Sewa…', false, opts);
  try {
    const client = opts.mainClient;
    if (!client) throw new Error('Sambungan dashboard tiada.');
    const { data: { session } } = await client.auth.getSession();
    if (!session) throw new Error('Sila log masuk dashboard dahulu.');
    const { data: role } = await client.rpc('sewa_role');
    if (!role) throw new Error('Akaun anda dinyahaktifkan dalam Sewa. Minta Owner aktifkan di Sewa → 👤 Staff.');
    const { data: row } = await client.from('sewa_profiles').select('id,full_name,role,enabled').eq('id', session.user.id).maybeSingle();
    const profile = row || { id: session.user.id, full_name: session.user.email, role, enabled: true };
    profile.role = role;
    host.innerHTML = '<div data-sewa-mod></div>';
    mountSewa(host.querySelector('[data-sewa-mod]'), { client, profile, formPath: opts.formPath || 'sewa.html', publicFormUrl: 'https://abedinauto.my/sewa.html', manageStaff: true });
  } catch (e) {
    info(host, e?.message || String(e), true, opts);
  }
}
