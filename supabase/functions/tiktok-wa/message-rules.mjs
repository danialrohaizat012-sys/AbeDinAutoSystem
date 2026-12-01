export const OPT_OUT = "Jika tidak mahu menerima mesej lanjut, balas STOP.";

export const RULES_STYLE = `Bahasa Melayu Malaysia yang mesra, tenang, ringkas dan profesional. Gunakan sapaan yang neutral. Emoji tidak wajib dan jangan berlebihan.
Sediakan 2–3 ayat pendek, maksimum 300 aksara sebelum nota berhenti. Gunakan {nama} tepat sekali. Nyatakan identiti AbeDin Auto dengan jelas. Tanya paling banyak satu soalan relevan; susulan penutup boleh tanpa soalan.
Hanya untuk pelanggan yang benar-benar mengisi borang minat dan bersetuju dihubungi melalui WhatsApp. Jangan mendakwa persetujuan jika tidak direkodkan. Jangan gunakan mesej ini untuk pelanggan yang sudah berhenti, menolak atau menarik persetujuan.
Jangan gunakan desakan, urgensi palsu, janji kelulusan pinjaman, tawaran atau harga rekaan, huruf besar berlebihan, maklumat peribadi sensitif, pautan, nombor telefon, atau hashtag. Jangan minta IC, OTP atau butiran bank.
Jangan menyamar sebagai pelanggan atau rakan peribadi. Jangan menggunakan variasi bahasa untuk memintas pengesanan atau had platform.
Sistem akan menambah nota berhenti yang seragam; jangan tulis nota itu sendiri. Jangan gunakan perkataan STOP dalam draf.`;

export function rulesFor(kind) {
  return (kind === 'followup'
    ? "Mesej susulan: nyatakan ini daripada AbeDin Auto dan berkaitan pertanyaan kereta terdahulu. Tanya sama ada pelanggan masih memerlukan bantuan atau tutup pertanyaan dengan sopan. Jangan tegur pelanggan kerana tidak membalas. Jangan desak atau anggap mereka masih berminat."
    : "Mesej pertama: nyatakan AbeDin Auto dan rujuk borang minat kereta di TikTok. Ucap terima kasih atau salam. Tawarkan bantuan tentang model, bajet, kegunaan kereta atau masa yang sesuai untuk berbual. Jangan anggap mereka telah membeli atau memohon pinjaman.")
    + "\n" + RULES_STYLE;
}

const INDO = /\b(nggak|ngga|gak|enggak|banget|aja|gimana|udah|dong|sih|kok|mobil|lho|deh|kayak|pengen|mau|tuh|silakan)\b/i;
const PRESSURE = /\b(?:confirm lulus|gerenti lulus|jamin(?:an)? lulus|pasti lulus|100\s*%\s*lulus|loan confirm|cepat sebelum habis|wajib beli|submit ic|hantar ic|nombor otp|kata laluan|butiran bank)\b/i;

export function cleanTemplate(s, kind) {
  if (typeof s !== 'string') return null;
  const t = s.replace(/\{\s*nama\s*\}/gi, "{nama}").trim();
  if ((t.match(/\{nama\}/g) || []).length !== 1) return null;
  if (Array.from(t).length < 10 || Array.from(t).length > 300) return null;
  if (!/\babe\s*din\s+auto\b/i.test(t)) return null;
  if (kind !== 'followup' && !/\btiktok\b/i.test(t)) return null;
  if (/\d{7,}/.test(t.replace(/\s|-/g, ""))) return null;
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|my|ly|net|org|co|link|me)\b/i.test(t)) return null;
  if (INDO.test(t) || PRESSURE.test(t) || /#|\bSTOP\b|!{2,}|\b[A-Z]{4,}\b/.test(t)) return null;
  if ((t.match(/\?/g) || []).length > 1) return null;
  return t + "\n\n" + OPT_OUT;
}
