-- V162: Gaji Manual (V161) memintas semua halangan kehadiran.
-- Draf manual dikenal pasti melalui review_reference bermula "Gaji manual:" (dijana oleh js/payroll-manual.mjs).
-- Hanya Owner boleh mencipta draf (hr_create_payroll_handoff / hr_record_payroll), jadi pintasan ini tidak membuka akses baharu.

create or replace function public.hr_open_punch_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_days text; v_row jsonb := to_jsonb(new); v_ref text;
begin
  -- Gaji manual: abaikan semakan punch balik.
  v_ref := coalesce(v_row->'payload'->>'review_reference', v_row->>'review_reference', '');
  if v_ref ilike 'Gaji manual:%' then return new; end if;

  -- Hari "terbuka": punch masuk/balik terakhir pada hari itu ialah masuk (sama seperti computeDays).
  select string_agg(to_char(d.day, 'DD/MM/YYYY'), ', ' order by d.day) into v_days
    from (select (p.punched_at at time zone 'Asia/Kuala_Lumpur')::date as day,
                 (array_agg(p.kind order by p.punched_at desc))[1] as last_kind
            from public.attendance_punches p
           where p.staff_id = new.staff_id and p.kind in ('in', 'out')
             and p.punched_at >= (new.pay_month::timestamp at time zone 'Asia/Kuala_Lumpur')
             and p.punched_at <  ((new.pay_month + interval '1 month') at time zone 'Asia/Kuala_Lumpur')
           group by 1) d
   where d.last_kind = 'in';
  if v_days is not null then
    raise exception 'Draf gaji ditahan: tiada punch balik pada %. Betulkan rekod Kehadiran dahulu.', v_days;
  end if;
  return new;
end $$;
revoke all on function public.hr_open_punch_guard() from public, anon, authenticated;
