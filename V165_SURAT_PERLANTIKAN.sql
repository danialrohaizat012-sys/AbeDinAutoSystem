-- V165: Surat perlantikan automatik — salinan tandatangan syarikat (Owner) pada surat yang diterbitkan.
-- Tandatangan diambil dari hr_my_signatures milik Owner yang menerbitkan surat; klien tidak boleh menetapkannya sendiri.
alter table public.hr_letters add column if not exists issuer_signature text;
alter table public.hr_letters add column if not exists issuer_name text;

create or replace function public.hr_letter_issuer_sig_trg()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.state = 'issued' then
    new.issuer_signature := (select image from public.hr_my_signatures where user_id = new.created_by);
    new.issuer_name := (select full_name from public.profiles where id = new.created_by);
  else
    new.issuer_signature := null; new.issuer_name := null;
  end if;
  return new;
end $$;
drop trigger if exists hr_letter_issuer_sig on public.hr_letters;
create trigger hr_letter_issuer_sig before insert on public.hr_letters for each row execute function public.hr_letter_issuer_sig_trg();
