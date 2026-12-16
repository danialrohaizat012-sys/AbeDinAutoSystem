-- V188: tag kontak, import kontak (source='import', tiada last_in_at -> tak layak kempen), tag sasaran kempen
-- (dijalankan pada Supabase 16 Dis 2026 melalui migration v188_wa_tags_import)
alter table public.wa_contacts add column if not exists tags text[] not null default '{}';
alter table public.wa_contacts add column if not exists source text not null default 'whatsapp';
alter table public.wa_campaigns add column if not exists tag text;
create index if not exists wa_contacts_tags on public.wa_contacts using gin (tags);
-- grant update(tags), insert(...) untuk authenticated; polisi wa_contacts_ins: owner sahaja, source='import', last_in_at null
