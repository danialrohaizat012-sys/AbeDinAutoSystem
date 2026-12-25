-- V253: salinan kecil gambar kereta dibuat SENDIRI (fungsi gambar-kecil + cron setiap minit), ganti Supabase Image Transformations yang bercaj.
-- Dipasang sebagai migration v253_gambar_kecil_sendiri; definisi penuh ada dalam supabase_migrations.schema_migrations.
-- Jadual: gambar_kecil (status setiap gambar), gambar_kecil_token (kunci dalaman). Bucket awam: gambar-kecil/{240|720|1200}/{bucket asal}/{nama}.webp
-- Fungsi: gambar_kecil_jalan(had) cari gambar baharu/dipadam dan panggil edge function; gambar_kecil_ambil/_siap dipakai oleh edge function sahaja.
select cron.schedule('gambar-kecil', '* * * * *', 'select public.gambar_kecil_jalan(3)');
-- Had: paling banyak 3-4 serentak. Lebih daripada itu edge function melebihi had CPU (ralat 546).
-- Semak: select siap, count(*), max(ralat) from gambar_kecil group by 1;
-- Cuba semula yang gagal: update gambar_kecil set cuba = 0, kunci_at = null where not siap;
