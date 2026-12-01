"use client";

import { useEffect, useState } from "react";
import { History, RotateCcw } from "lucide-react";
import { Card, CardHead, Modal, useToast } from "./ui";
import { getSupabase } from "@/lib/supabase";
import type { AppState } from "@/lib/types";
import { migrate } from "@/store/migrate";
import { stateCounts, unionMerge } from "@/store/merge";
import { useAppState } from "@/store/StoreProvider";
import { readSnapshots, useSync } from "@/store/SyncProvider";

interface Copy {
  id: string;
  label: string;
  at: number;
  counts: ReturnType<typeof stateCounts>;
  load: () => Promise<AppState | null>;
}

function summary(c: ReturnType<typeof stateCounts>) {
  const parts = [
    `${c.lancamentos} lançamentos`,
    `${c.contas} contas`,
    c.cartoes ? `${c.cartoes} cartões` : "",
    `${c.cultos} cultos`,
    c.leituras ? `${c.leituras} leituras` : "",
    c.exercicios ? `${c.exercicios} exercícios` : "",
    c.familia ? `${c.familia} registros de família` : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

/** Mais → Conta e backup: cópias guardadas (neste aparelho e na nuvem) para trazer de volta o que sumiu. */
export function RecoverCard() {
  const { s, mutate } = useAppState();
  const sync = useSync();
  const toast = useToast();
  const [copies, setCopies] = useState<Copy[]>([]);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Copy | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const list: Copy[] = [];
    // Cópia antiga (versões anteriores do app guardavam aqui a versão do aparelho ao trocar pela nuvem)
    try {
      const raw = localStorage.getItem("norte:backup");
      const st = raw ? migrate(JSON.parse(raw)) : null;
      if (st) list.push({ id: "legacy", label: "Cópia automática deste aparelho", at: st.updatedAt, counts: stateCounts(st), load: async () => st });
    } catch {}
    readSnapshots().forEach((sn, i) => {
      list.push({ id: `snap${i}`, label: `Cópia deste aparelho (${sn.reason})`, at: sn.at, counts: stateCounts(sn.state), load: async () => migrate(sn.state) });
    });
    const sb = getSupabase();
    const done = () => setCopies([...list].sort((a, b) => b.at - a.at));
    if (!sb || !sync.user) return done();
    void Promise.resolve(sb.rpc("app_state_versions")).then(({ data }) => {
      for (const v of (Array.isArray(data) ? data : []) as { id: number; saved_at: string; lancamentos: number; cultos: number; contas: number; leituras: number; exercicios: number }[]) {
        list.push({
          id: `cloud${v.id}`,
          label: "Versão guardada na nuvem",
          at: Date.parse(v.saved_at),
          counts: { lancamentos: v.lancamentos, contas: v.contas, cartoes: 0, cultos: v.cultos, leituras: v.leituras, exercicios: v.exercicios, familia: 0 },
          load: async () => {
            const { data: row } = await sb.from("app_state_history").select("data").eq("id", v.id).maybeSingle();
            return row ? migrate(row.data) : null;
          },
        });
      }
      done();
    });
  }, [open, sync.user]);

  const now = stateCounts(s);

  return (
    <Card>
      <CardHead title="Recuperar dados" sub="Trazer de volta lançamentos, cultos e registros que sumiram." icon={<History size={26} />} />
      {!open ? (
        <button type="button" className="btn block" onClick={() => setOpen(true)}>
          <RotateCcw size={18} /> Ver cópias guardadas
        </button>
      ) : (
        <>
          <p className="card-sub">Agora: {summary(now)}.</p>
          {copies.length === 0 && <p className="empty">Nenhuma cópia encontrada neste aparelho{sync.user ? " nem na nuvem" : ""}.</p>}
          <ul className="list">
            {copies.map((c) => (
              <li key={c.id} className="copy-row">
                <span className="row-main">
                  {c.label}
                  <small>
                    {new Date(c.at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · {summary(c.counts)}
                  </small>
                </span>
                <button type="button" className="btn sm" onClick={() => setConfirm(c)}>
                  Recuperar
                </button>
              </li>
            ))}
          </ul>
          <label className="btn sm" style={{ width: "fit-content", marginTop: 8 }}>
            <RotateCcw size={16} /> Recuperar de um arquivo de backup (.json)
            <input
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const j = JSON.parse(await f.text());
                  const st = migrate(j?.state ?? j);
                  if (!st) throw new Error();
                  setConfirm({ id: "file", label: `Arquivo ${f.name}`, at: st.updatedAt || f.lastModified, counts: stateCounts(st), load: async () => st });
                } catch {
                  toast("Esse arquivo não é um backup do NORTE.");
                }
              }}
            />
          </label>
          <p className="field-hint">Recuperar traz de volta só o que está faltando; o que você tem agora continua. Se algo apagado de propósito voltar, é só apagar de novo.</p>
        </>
      )}
      <Modal open={confirm !== null} onClose={() => setConfirm(null)} title="Recuperar desta cópia?">
        {confirm && (
          <div>
            <p className="card-sub" style={{ marginTop: -6 }}>
              {confirm.label} de {new Date(confirm.at).toLocaleString("pt-BR")}: {summary(confirm.counts)}.
            </p>
            <p className="card-sub">O que existe nessa cópia e não existe agora volta para o NORTE. Nada do que você tem hoje é apagado.</p>
            <div className="btn-row">
              <button type="button" className="btn ghost" onClick={() => setConfirm(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn primary"
                style={{ marginLeft: "auto" }}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const copy = await confirm.load().catch(() => null);
                  setBusy(false);
                  if (!copy) {
                    toast("Não consegui abrir essa cópia.");
                    return;
                  }
                  const before = stateCounts(s);
                  mutate((d) => {
                    const merged = unionMerge(d, copy) as AppState;
                    Object.assign(d, merged);
                  });
                  setConfirm(null);
                  setOpen(false);
                  setTimeout(() => setOpen(true), 50);
                  const after = stateCounts(unionMerge(s, copy));
                  toast(`Recuperado: +${after.lancamentos - before.lancamentos} lançamentos, +${after.cultos - before.cultos} cultos.`);
                }}
              >
                <RotateCcw size={16} /> Recuperar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
