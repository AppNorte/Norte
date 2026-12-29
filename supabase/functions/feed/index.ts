// NORTE — "feed": publica as contas do usuário como agenda iCal para assinar no Google Agenda.
// GET  ?t=<token>                         → text/calendar (sem login; o token secreto identifica o usuário)
// POST { action: "get" | "reset" | "off" } com o login do usuário → { url } (cria, troca ou desliga o endereço)
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { buildIcs, feedEvents, type FeedState } from "./ics.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const BASE = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
}

function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const feedUrl = (token: string) => `${BASE}/functions/v1/feed?t=${token}`;

function todayIn(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  if (req.method === "GET") {
    const token = new URL(req.url).searchParams.get("t") ?? "";
    if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Endereço inválido.", { status: 404 });
    const { data: row } = await admin.from("calendar_feeds").select("user_id, fetches").eq("token", token).maybeSingle();
    if (!row) return new Response("Endereço desativado.", { status: 404 });
    await admin
      .from("calendar_feeds")
      .update({ last_fetch: new Date().toISOString(), fetches: (row.fetches ?? 0) + 1, last_agent: (req.headers.get("user-agent") ?? "").slice(0, 200) })
      .eq("token", token);
    const { data: st } = await admin.from("app_state").select("data").eq("user_id", row.user_id).maybeSingle();
    const ics = buildIcs(feedEvents((st?.data ?? {}) as FeedState, todayIn("America/Sao_Paulo")));
    return new Response(ics, { headers: { ...CORS, "content-type": "text/calendar; charset=utf-8", "cache-control": "no-cache" } });
  }

  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Entre na sua conta para criar o endereço." }, 401);
  const uid = u.user.id;
  const body = (await req.json().catch(() => ({}))) as { action?: string };

  if (body.action === "off") {
    await admin.from("calendar_feeds").delete().eq("user_id", uid);
    return json({ url: null });
  }
  if (body.action !== "reset") {
    const { data: cur } = await admin.from("calendar_feeds").select("token, last_fetch, last_agent").eq("user_id", uid).maybeSingle();
    if (cur) return json({ url: feedUrl(cur.token), lastFetch: cur.last_fetch, google: /google/i.test(cur.last_agent ?? "") });
  }
  const token = newToken();
  const { error } = await admin.from("calendar_feeds").upsert({ user_id: uid, token, created_at: new Date().toISOString() });
  if (error) return json({ error: "Não consegui criar o endereço agora." }, 500);
  return json({ url: feedUrl(token) });
});
