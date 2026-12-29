"use client";
// Leva o NORTE para o Google Agenda: um endereço secreto (iCal) que o Google assina e atualiza sozinho.
// Tudo o que tem data no NORTE aparece lá; o que for apagado aqui some de lá na próxima atualização do Google.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarSync, Copy, ExternalLink } from "lucide-react";
import { Card, CardHead, useToast } from "@/components/ui";
import { PUBLIC_CONFIG } from "@/lib/publicConfig";
import { getSupabase } from "@/lib/supabase";

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL || PUBLIC_CONFIG.supabaseUrl;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || PUBLIC_CONFIG.supabaseAnonKey;
const CACHE = "norte:feed-url";

type FeedInfo = { url: string | null; lastFetch?: string | null; google?: boolean };

async function callFeed(action: "get" | "reset" | "off"): Promise<FeedInfo> {
  const sb = getSupabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  if (!data.session) throw new Error("login");
  const r = await fetch(`${URL_BASE}/functions/v1/feed`, {
    method: "POST",
    headers: { apikey: KEY, authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ action }),
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await r.json().catch(() => ({}))) as FeedInfo & { error?: string };
  if (!r.ok) throw new Error(j.error || "Não consegui falar com o servidor agora.");
  return { url: j.url ?? null, lastFetch: j.lastFetch ?? null, google: j.google };
}

export function googleAddUrl(feed: string) {
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed.replace(/^https:/, "webcal:"))}`;
}

export function GoogleFeedCard() {
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [last, setLast] = useState<{ at: string | null; google: boolean } | null>(null);

  useEffect(() => {
    const cached = localStorage.getItem(CACHE);
    setUrl(cached);
    if (cached)
      callFeed("get")
        .then((i) => {
          setUrl(i.url);
          setLast({ at: i.lastFetch ?? null, google: Boolean(i.google) });
        })
        .catch(() => {});
  }, []);

  async function run(action: "get" | "reset" | "off") {
    setBusy(true);
    setErr(null);
    try {
      const info = await callFeed(action);
      const u = info.url;
      setUrl(u);
      setLast({ at: info.lastFetch ?? null, google: Boolean(info.google) });
      if (u) localStorage.setItem(CACHE, u);
      else localStorage.removeItem(CACHE);
      if (action === "reset") toast("Endereço trocado. Adicione o novo no Google Agenda.");
      if (action === "off") toast("O NORTE parou de enviar para o Google Agenda.");
    } catch (e) {
      if ((e as Error).message === "login") setNeedLogin(true);
      else setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="wide">
      <CardHead
        title="NORTE no Google Agenda"
        sub="Lançamentos, contas, fixas, faturas, objetivos, cultos e registros aparecem numa agenda “NORTE” no Google. Apagou aqui, some de lá."
        icon={<CalendarSync size={26} />}
      />
      {needLogin ? (
        <p className="note">
          Entre na sua conta do NORTE para criar o endereço: <Link href="/conta">Mais → Conta e backup</Link>.
        </p>
      ) : !url ? (
        <button type="button" className="btn primary block" disabled={busy} onClick={() => void run("get")}>
          <CalendarSync size={18} /> {busy ? "Criando…" : "Mandar o NORTE para o Google Agenda"}
        </button>
      ) : (
        <>
          <a className="btn primary block" href={googleAddUrl(url)} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={18} /> Adicionar no Google Agenda
          </a>
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="feed-url">Endereço da agenda NORTE (secreto)</label>
            <div className="btn-row">
              <input id="feed-url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1, minWidth: 0 }} />
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(url);
                  toast("Endereço copiado!");
                }}
              >
                <Copy size={16} /> Copiar
              </button>
            </div>
          </div>
          <ol className="steps-list">
            <li>Toque em “Adicionar no Google Agenda” e confirme “Adicionar”. Se pedir, use o navegador do computador (o app do Google no celular não adiciona por link).</li>
            <li>Ou, no computador: Google Agenda → Outras agendas → + → “Do URL” → cole o endereço.</li>
            <li>Pronto: a agenda “NORTE” aparece também no celular. O Google atualiza sozinho, normalmente em algumas horas.</li>
          </ol>
          {last && (
            <p className={last.at ? "fix-ok" : "card-sub"} style={{ margin: "4px 0" }}>
              {last.at
                ? `✓ ${last.google ? "O Google Agenda" : "Sua agenda"} buscou o NORTE pela última vez em ${new Date(last.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.`
                : "O Google ainda não buscou esta agenda. Depois de adicionar, pode levar algumas horas."}
            </p>
          )}
          <p className="card-sub">Não compartilhe este endereço: quem tiver ele vê suas contas.</p>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button type="button" className="link" disabled={busy} onClick={() => void run("reset")}>
              Trocar endereço
            </button>
            <button type="button" className="link" disabled={busy} onClick={() => void run("off")}>
              Parar de enviar
            </button>
          </div>
        </>
      )}
      {err && (
        <p className="note" role="alert">
          {err}
        </p>
      )}
    </Card>
  );
}
