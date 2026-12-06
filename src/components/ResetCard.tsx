"use client";

import { useState } from "react";
import { Eraser } from "lucide-react";
import { Card, CardHead, Field, Modal, Toggle, useToast } from "./ui";
import type { AppState } from "@/lib/types";
import { resetState, resetSummary, type ResetOptions } from "@/store/reset";
import { useAppState } from "@/store/StoreProvider";
import { saveSnapshot } from "@/store/SyncProvider";

/** Mais → Conta e backup: zerar Finanças, Registros ou tudo, com cópia antes e opção de desfazer. */
export function ResetCard() {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [o, setO] = useState<ResetOptions>({ finance: true, keepAccounts: true, life: false, everything: false });
  const [typed, setTyped] = useState("");
  const set = (p: Partial<ResetOptions>) => setO((x) => ({ ...x, ...p }));
  const nothing = !o.finance && !o.life && !o.everything;
  const items = resetSummary(s, o);

  return (
    <Card>
      <CardHead title="Começar do zero" sub="Zerar o que você escolher e recomeçar organizado. Sua conta e seu nome continuam." icon={<Eraser size={26} />} />
      <button type="button" className="btn block" onClick={() => setOpen(true)}>
        <Eraser size={18} /> Escolher o que zerar
      </button>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setTyped("");
        }}
        title="Começar do zero"
      >
        {open && (
          <div>
            <label className="row" style={{ cursor: "pointer" }}>
              <span className="row-main" style={{ fontSize: 15.5 }}>
                Finanças
                <small>Lançamentos, contas fixas, objetivos e limites de orçamento</small>
              </span>
              <Toggle checked={o.finance || o.everything} onChange={() => set({ finance: !o.finance, everything: false })} label="Zerar Finanças" />
            </label>
            {(o.finance || o.everything) && (
              <label className="row" style={{ cursor: "pointer", paddingLeft: 12 }}>
                <span className="row-main" style={{ fontSize: 15 }}>
                  Manter contas e cartões cadastrados
                  <small>Ficam com saldo zero; depois é só ajustar o saldo ou importar o extrato</small>
                </span>
                <Toggle checked={o.keepAccounts} onChange={() => set({ keepAccounts: !o.keepAccounts })} label="Manter contas e cartões" />
              </label>
            )}
            <label className="row" style={{ cursor: "pointer" }}>
              <span className="row-main" style={{ fontSize: 15.5 }}>
                Registros
                <small>Tempo com a família, leitura da Bíblia, exercícios, como foi o dia, cultos e relatórios</small>
              </span>
              <Toggle checked={o.life || o.everything} onChange={() => set({ life: !o.life, everything: false })} label="Zerar Registros" />
            </label>
            <label className="row" style={{ cursor: "pointer", borderBottom: 0 }}>
              <span className="row-main" style={{ fontSize: 15.5 }}>
                Tudo (como um app novo)
                <small>Também rotina, metas, casa e leitura voltam ao padrão. Mantém seu nome, família e Google Agenda.</small>
              </span>
              <Toggle checked={o.everything} onChange={() => set({ everything: !o.everything })} label="Zerar tudo" />
            </label>

            {!nothing && (
              <>
                <div className="note" style={{ marginTop: 8 }}>
                  <span>
                    <b>Será apagado:</b> {items.join(", ")}. Antes, o NORTE guarda uma cópia: dá para desfazer na hora ou restaurar depois em <b>Recuperar dados</b>.
                  </span>
                </div>
                <Field label='Para confirmar, digite "ZERAR"'>
                  <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" aria-label="Confirmação" />
                </Field>
              </>
            )}
            <button
              type="button"
              className="btn danger block"
              disabled={nothing || typed.trim().toUpperCase() !== "ZERAR"}
              onClick={() => {
                const before = structuredClone(s) as AppState;
                saveSnapshot(before, "antes de começar do zero");
                mutate((d) => resetState(d, o));
                setOpen(false);
                setTyped("");
                toast("Pronto! Tudo zerado para recomeçar.", () => mutate((d) => void Object.assign(d, before)));
              }}
            >
              <Eraser size={18} /> Zerar e começar do zero
            </button>
          </div>
        )}
      </Modal>
    </Card>
  );
}
