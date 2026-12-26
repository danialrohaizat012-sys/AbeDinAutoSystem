-- V262: Permohonan staff (cuti, advance, tuntutan) -> WhatsApp automatik kepada owner (wa_settings.alert_phone).
-- Trigger INSERT masukkan mesej ke giliran wa_permohonan, kemudian panggil wa-manager?permohonan=<token> serta-merta.
-- Jika WhatsApp terputus, watchdog (setiap 3 minit) cuba lagi sehingga 24 jam. Permohonan staff tidak pernah gagal kerana WhatsApp.
create table if not exists public.wa_permohonan (
  id bigserial primary key,
  kind text not null, ref_id uuid not null, body text not null,
  created_at timestamptz not null default now(),
  locked_at timestamptz, sent_at timestamptz,
  unique (kind, ref_id)
);
create index if not exists wa_permohonan_belum on public.wa_permohonan (created_at) where sent_at is null;
alter table public.wa_permohonan enable row level security;
revoke all on public.wa_permohonan from anon, authenticated;
revoke all on sequence public.wa_permohonan_id_seq from anon, authenticated;

create or replace function public.wa_permohonan_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new); v_name text; v_kind text; v_body text; v_nota text;
begin
  if (r->>'status') is distinct from (case tg_table_name when 'staff_advances' then 'requested' else 'pending' end) then return new; end if;
  select full_name into v_name from public.profiles where id = (r->>'staff_id')::uuid;
  v_name := coalesce(nullif(trim(v_name), ''), 'Staff');
  if tg_table_name = 'staff_leaves' then
    v_kind := 'cuti'; v_nota := r->>'reason';
    v_body := E'📋 *Permohonan Cuti*\n\nStaff: ' || v_name || E'\nJenis: ' ||
      case r->>'kind' when 'annual' then 'Cuti Tahunan' when 'mc' then 'Cuti Sakit (MC)' when 'hosp' then 'Hospitalisasi' when 'unpaid' then 'Cuti Tanpa Gaji'
        when 'paternity' then 'Cuti Paterniti' when 'maternity' then 'Cuti Bersalin' when 'emergency' then 'Cuti Kecemasan' else 'Lain-lain' end ||
      E'\nTarikh: ' || to_char((r->>'date_from')::date, 'DD/MM/YYYY') ||
      case when r->>'date_to' <> r->>'date_from' then ' – ' || to_char((r->>'date_to')::date, 'DD/MM/YYYY') else '' end ||
      ' (' || trim_scale((r->>'days')::numeric)::text || ' hari)';
  elsif tg_table_name = 'staff_advances' then
    v_kind := 'advance'; v_nota := r->>'note';
    v_body := E'📋 *Permohonan Advance*\n\nStaff: ' || v_name || E'\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      E'\nPotongan: ' || public.notif_rm((r->>'monthly')::numeric) || ' × ' || (r->>'months') || ' bulan, mula ' || to_char(to_date(r->>'start_month', 'YYYY-MM'), 'MM/YYYY');
  else
    v_kind := 'tuntutan'; v_nota := r->>'description';
    v_body := E'📋 *Permohonan Tuntutan*\n\nStaff: ' || v_name || E'\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      E'\nKategori: ' || initcap(replace(r->>'category', '_', ' ')) || E'\nTarikh: ' || to_char((r->>'claim_date')::date, 'DD/MM/YYYY') ||
      E'\nResit: ' || case when nullif(r->>'receipt_path', '') is null then 'tiada' else 'ada' end;
  end if;
  v_body := v_body || coalesce(E'\nCatatan: ' || left(nullif(trim(v_nota), ''), 300), '') || E'\n\nLulus atau tolak:\nwww.abedinauto.my/app.html?admin=1&page=staf';
  insert into public.wa_permohonan (kind, ref_id, body) values (v_kind, new.id, v_body) on conflict do nothing;
  perform net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?permohonan=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then
  raise warning 'wa_permohonan_trg: %', sqlerrm;
  return new;
end $$;
revoke all on function public.wa_permohonan_trg() from public, anon, authenticated;

drop trigger if exists wa_permohonan_cuti on public.staff_leaves;
create trigger wa_permohonan_cuti after insert on public.staff_leaves for each row execute function public.wa_permohonan_trg();
drop trigger if exists wa_permohonan_advance on public.staff_advances;
create trigger wa_permohonan_advance after insert on public.staff_advances for each row execute function public.wa_permohonan_trg();
drop trigger if exists wa_permohonan_tuntutan on public.staff_claims;
create trigger wa_permohonan_tuntutan after insert on public.staff_claims for each row execute function public.wa_permohonan_trg();

-- Ambil mesej belum dihantar dan kunci 2 minit supaya dua panggilan serentak tidak hantar dua kali.
create or replace function public.wa_permohonan_ambil() returns table (id bigint, body text)
language sql security definer set search_path = public as $$
  update public.wa_permohonan p set locked_at = now()
   where p.id in (select q.id from public.wa_permohonan q
      where q.sent_at is null and q.created_at > now() - interval '24 hours' and (q.locked_at is null or q.locked_at < now() - interval '2 minutes')
      order by q.id limit 10 for update skip locked)
  returning p.id, p.body;
$$;
revoke all on function public.wa_permohonan_ambil() from public, anon, authenticated;
grant execute on function public.wa_permohonan_ambil() to service_role;
