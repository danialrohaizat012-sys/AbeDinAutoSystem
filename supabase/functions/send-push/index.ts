// Abe Din Auto – Edge Function send-push (V82 + V185)
// Dipanggil oleh trigger pangkalan data (pg_net) bila notifikasi baharu dicipta.
// * Web Push (pelayar / PWA): seperti sebelum ini.
// * App Android: langganan "fcm:<token>" dihantar melalui Firebase Cloud Messaging HTTP v1.
//   Perlukan secret FCM_SERVICE_ACCOUNT (JSON akaun servis Firebase). Tanpa secret, FCM dilangkau.
// Padam langganan yang sudah tamat (Web Push 404/410, FCM UNREGISTERED/NOT_FOUND).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";
import { SignJWT, importPKCS8 } from "npm:jose@5";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
let cfg: { vapid_public: string; vapid_private: string; fn_secret: string } | null = null;

// ---------- FCM ----------
type SA = { project_id: string; client_email: string; private_key: string };
let sa: SA | null | undefined;
let fcmTok: { token: string; exp: number } | null = null;
function serviceAccount(): SA | null {
  if (sa !== undefined) return sa;
  try { const raw = Deno.env.get("FCM_SERVICE_ACCOUNT"); sa = raw ? JSON.parse(raw) : null; } catch { sa = null; }
  return sa;
}
async function fcmAccessToken(s: SA): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (fcmTok && fcmTok.exp - 60 > now) return fcmTok.token;
  const key = await importPKCS8(s.private_key, "RS256");
  const jwt = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(s.client_email).setSubject(s.client_email)
    .setAudience("https://oauth2.googleapis.com/token").setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error("FCM auth: " + JSON.stringify(j));
  fcmTok = { token: j.access_token, exp: now + (j.expires_in || 3600) };
  return fcmTok.token;
}
async function sendFcm(s: SA, token: string, n: any): Promise<"ok" | "gone" | "fail"> {
  const at = await fcmAccessToken(s);
  const data: Record<string, string> = { title: String(n.title || "Abe Din Auto"), body: String(n.body || ""), page: String(n.page || ""), kind: String(n.kind || ""), id: String(n.id ?? "") };
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${s.project_id}/messages:send`, {
    method: "POST", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, notification: { title: data.title, body: data.body }, data,
      android: { priority: "HIGH", ttl: "86400s", notification: { channel_id: "ada-umum", default_sound: true, tag: "ada-" + data.id } } } }),
  });
  if (r.ok) return "ok";
  const t = await r.text();
  if (r.status === 404 || /UNREGISTERED|NOT_FOUND|INVALID_ARGUMENT.*registration/i.test(t)) return "gone";
  console.error("FCM", r.status, t.slice(0, 300));
  return "fail";
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("method", { status: 405 });
    if (!cfg) {
      const { data, error } = await sb.rpc("push_config_get");
      if (error || !data) return new Response("config", { status: 500 });
      cfg = data;
      webpush.setVapidDetails("mailto:admin@abedinauto.my", cfg!.vapid_public, cfg!.vapid_private);
    }
    if (req.headers.get("x-push-secret") !== cfg!.fn_secret) return new Response("forbidden", { status: 403 });
    const n = await req.json();
    const { data: subs, error } = await sb.rpc("push_targets", { p_user: n.user_id });
    if (error) return new Response(error.message, { status: 500 });
    const payload = JSON.stringify({ title: n.title || "Abe Din Auto", body: n.body || "", page: n.page || "", kind: n.kind || "", id: n.id });
    const ok: number[] = [], gone: number[] = [];
    const s = serviceAccount();
    await Promise.all((subs || []).map(async (x: any) => {
      try {
        if (String(x.endpoint).startsWith("fcm:")) {
          if (!s) return;
          const r = await sendFcm(s, String(x.endpoint).slice(4), n);
          if (r === "ok") ok.push(x.id); else if (r === "gone") gone.push(x.id);
          return;
        }
        await webpush.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, payload, { TTL: 86400, urgency: "high" });
        ok.push(x.id);
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) gone.push(x.id);
      }
    }));
    if (ok.length || gone.length) await sb.rpc("push_result", { p_ok: ok, p_gone: gone });
    return new Response(JSON.stringify({ sent: ok.length, removed: gone.length }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
