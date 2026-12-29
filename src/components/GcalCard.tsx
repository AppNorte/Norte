"use client";
// Ligar o Google Agenda automático (igual ao app da DaylinTech): copiar o código, colar em script.google.com,
// implantar como App da Web e colar o link aqui. Depois tudo vai sozinho: criou, mudou ou apagou no NORTE → muda no Google.
import { useEffect, useState } from "react";
import { CalendarCheck2, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { Card, CardHead, Field, useToast } from "@/components/ui";
import { gcalScript, newSecret, syncGcal, validScriptUrl } from "@/lib/gcal";
import type { FeedState } from "@/lib/norteEvents";
import { useAppState } from "@/store/StoreProvider";

export function GcalCard() {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const cfg = s.calendar.gcal ?? null;
  const [secret] = useState(() => cfg?.secret ?? newSecret());
  const [url, setUrl] = useState(cfg?.url ?? "");
  const [setup, setSetup] = useState(!cfg);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    const v = Number(localStorage.getItem("norte:gcal-at"));
    setLastAt(v || null);
  }, [busy]);

  async function test(c: { url: string; secret: string }) {
    setBusy(true);
    setMsg({ ok: true, text: "Enviando para o Google Agenda… (a primeira vez pode levar 1 minuto)" });
    const r = await syncGcal(c, s as unknown as FeedState, true);
    setBusy(false);
    if (!r) return setMsg(null);
    if (r.ok) {
      setMsg({
        ok: true,
        text: `Funcionando! ${r.total} evento${r.total === 1 ? "" : "s"} do NORTE no Google Agenda (${r.criados} criado${r.criados === 1 ? "" : "s"}, ${r.apagados} apagado${r.apagados === 1 ? "" : "s"}).`,
      });
      return true;
    }
    setMsg({ ok: false, text: r.error });
    return false;
  }

  if (cfg && !setup)
    return (
      <Card className="wide">
        <CardHead
          title="Google Agenda automático"
          sub="Ligado. Tudo o que você lança, muda ou apaga no NORTE vai sozinho para o Google Agenda."
          icon={<CalendarCheck2 size={26} />}
        />
        <p className="fix-ok" style={{ margin: "0 0 8px" }}>
          ✓ Ligado{lastAt ? ` · última atualização ${new Date(lastAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}
        </p>
        <p className="card-sub">Vão para lá: lançamentos, contas e fixas, faturas, objetivos, cultos, leitura da Bíblia, exercícios e tempo com a família.</p>
        <div className="btn-row">
          <button type="button" className="btn sm primary" disabled={busy} onClick={() => void test(cfg)}>
            <RefreshCw size={16} className={busy ? "spin" : ""} /> Atualizar agora
          </button>
          <a className="btn sm" href="https://calendar.google.com/" target="_blank" rel="noopener noreferrer">
            <ExternalLink size={16} /> Abrir o Google Agenda
          </a>
        </div>
        {msg && (
          <p className={msg.ok ? "card-sub" : "note"} role="status" style={{ marginTop: 8 }}>
            {msg.text}
          </p>
        )}
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button type="button" className="link" onClick={() => setSetup(true)}>
            Trocar o link
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              if (!confirm("Desligar o Google Agenda automático? Os eventos que já estão lá continuam (apague pelo Google se quiser).")) return;
              mutate((d) => void (d.calendar.gcal = null));
              localStorage.removeItem("norte:gcal");
              toast("Google Agenda automático desligado.");
            }}
          >
            Desligar
          </button>
        </div>
      </Card>
    );

  return (
    <Card className="wide">
      <CardHead
        title="Ligar o Google Agenda automático"
        sub="Igual ao app da DaylinTech: uma vez só, uns 5 minutos. Depois, tudo o que você lança, muda ou apaga no NORTE muda sozinho no Google Agenda, com aviso no celular."
        icon={<CalendarCheck2 size={26} />}
      />
      <ol className="steps-list">
        <li>
          Toque em <b>Copiar código</b>.{" "}
          <button
            type="button"
            className="btn sm primary"
            onClick={() => {
              const code = gcalScript(secret);
              Promise.resolve(navigator.clipboard?.writeText(code))
                .then(() => toast("Código copiado!"))
                .catch(() => setShowCode(true));
            }}
          >
            <Copy size={15} /> Copiar código
          </button>
          {showCode && (
            <textarea
              className="input"
              readOnly
              data-no-fix
              rows={6}
              value={gcalScript(secret)}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Código do script"
              style={{ marginTop: 8, fontFamily: "monospace", fontSize: 12 }}
            />
          )}
          {!showCode && (
            <button type="button" className="link" onClick={() => setShowCode(true)}>
              Ver o código
            </button>
          )}
        </li>
        <li>
          Abra{" "}
          <a href="https://script.google.com/create" target="_blank" rel="noopener noreferrer">
            <b>script.google.com/create</b>
          </a>{" "}
          com a sua conta Google (a do Agenda). Apague o que estiver escrito e <b>cole</b> o código. Dê o nome “NORTE Agenda” e salve (ícone do disquete).
        </li>
        <li>
          Clique em <b>Implantar → Nova implantação</b>. Na engrenagem, escolha <b>App da Web</b>. Em “Executar como”, deixe <b>Eu</b>; em “Quem pode acessar”, escolha{" "}
          <b>Qualquer pessoa</b>. Clique em <b>Implantar</b>.
        </li>
        <li>
          O Google pede autorização: <b>Autorizar acesso</b> → sua conta → <b>Avançado</b> → <b>Acessar NORTE Agenda (não seguro)</b> → <b>Permitir</b>. O aviso aparece porque o
          script é seu, não de uma empresa verificada.
        </li>
        <li>
          Copie o <b>URL do app da Web</b> (começa com https://script.google.com/macros/s/…) e cole aqui:
        </li>
      </ol>
      <Field label="URL do app da Web">
        <input className="input" inputMode="url" data-no-fix value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" />
      </Field>
      <p className="card-sub">Dica: faça no computador, é mais fácil. O código é só seu: ele só cria e apaga os eventos que o NORTE mandou.</p>
      <div className="btn-row">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            const u = url.trim();
            if (!validScriptUrl(u)) return setMsg({ ok: false, text: "Cole o URL do app da Web do script (https://script.google.com/macros/s/…/exec)." });
            const c = { url: u, secret };
            localStorage.removeItem("norte:gcal");
            if (await test(c)) {
              mutate((d) => void (d.calendar.gcal = { ...c, since: new Date().toISOString() }));
              setSetup(false);
              toast("Google Agenda automático ligado!");
            }
          }}
        >
          {busy ? "Testando…" : "Salvar e testar"}
        </button>
        {cfg && (
          <button type="button" className="btn" onClick={() => setSetup(false)}>
            Cancelar
          </button>
        )}
      </div>
      {msg && (
        <p className={msg.ok ? "card-sub" : "note"} role="status" style={{ marginTop: 8 }}>
          {msg.text}
        </p>
      )}
    </Card>
  );
}
