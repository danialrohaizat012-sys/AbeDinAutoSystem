-- Abe Din Auto V278: log sejarah Puspakom.
-- Setiap tambah / ubah / padam rekod Puspakom direkod: siapa, bila, medan mana, nilai lama -> baharu.
-- Diisi oleh trigger sahaja (tiada sesiapa boleh tulis atau padam log dari app). Selamat dijalankan semula.

create table if not exists public.puspakom_log (
  id          bigint generated always as identity primary key,
  plate       text not null,
  vehicle_id  uuid,
  aksi        text not null check (aksi in ('tambah','ubah','padam')),
  perubahan   jsonb not null default '{}'::jsonb,   -- { medan: { "lama": ..., "baru": ... } }
  oleh        uuid,
  oleh_nama   text,
  pada        timestamptz not null default now()
);
create index if not exists puspakom_log_plate_idx on public.puspakom_log (plate, pada desc);
create index if not exists puspakom_log_pada_idx on public.puspakom_log (pada desc);

create or replace function public.puspakom_log_tulis()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  medan text[] := array['vehicle_id','jenis','status','tarikh','masa','negeri','runner','dokumen','catatan','resit_path','resit_name'];
  k text;
  lama jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  baru jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  beza jsonb := '{}'::jsonb;
  siapa uuid := auth.uid();
  nama text;
begin
  foreach k in array medan loop
    if (lama -> k) is distinct from (baru -> k)
       and not (coalesce(lama -> k, 'null'::jsonb) in ('null'::jsonb, '{}'::jsonb)
                and coalesce(baru -> k, 'null'::jsonb) in ('null'::jsonb, '{}'::jsonb)) then
      beza := beza || jsonb_build_object(k, jsonb_build_object('lama', lama -> k, 'baru', baru -> k));
    end if;
  end loop;
  if tg_op = 'UPDATE' and beza = '{}'::jsonb then
    return null;
  end if;
  if siapa is not null then
    select p.full_name into nama from public.profiles p where p.id = siapa;
  end if;
  insert into public.puspakom_log (plate, vehicle_id, aksi, perubahan, oleh, oleh_nama)
  values (coalesce(new.plate, old.plate), coalesce(new.vehicle_id, old.vehicle_id),
          case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'padam' end,
          beza, siapa, nama);
  return null;
end
$$;
revoke all on function public.puspakom_log_tulis() from public, anon, authenticated;

drop trigger if exists puspakom_log_tulis on public.puspakom;
create trigger puspakom_log_tulis after insert or update or delete on public.puspakom
  for each row execute function public.puspakom_log_tulis();

alter table public.puspakom_log enable row level security;

drop policy if exists puspakom_log_select on public.puspakom_log;
create policy puspakom_log_select on public.puspakom_log
  for select to authenticated using (public.puspakom_role() is not null);

revoke all on public.puspakom_log from anon, authenticated;
grant select on public.puspakom_log to authenticated;
