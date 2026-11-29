"use client";

import { useEffect, useState } from "react";
import { Church, FileClock, Pencil, PlaySquare, Plus, Trash2 } from "lucide-react";
import { clearDraft, draftTime, readDraft, useAutoDraft } from "@/lib/draft";
import { PassagePicker, PassageText } from "@/components/Passage";
import { Hero } from "@/components/Hero";
import { Card, CardHead, Cta, Field, Modal, useToast } from "@/components/ui";
import { toDateKey } from "@/lib/dates";
import { removeService, saveService, servicePassages, youtubeUrl } from "@/lib/life";
import type { ChurchService } from "@/lib/types";
import { useAppState } from "@/store/StoreProvider";

export default function Igreja() {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const [edit, setEdit] = useState<ChurchService | "new" | null>(null);
  const [del, setDel] = useState<ChurchService | null>(null);
  // Rascunho de um culto novo ainda não salvo (lido de novo sempre que a janela fecha)
  const [pendingDraft, setPendingDraft] = useState<ReturnType<typeof readDraft<ServiceDraft>>>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (edit === null) setPendingDraft(readDraft<ServiceDraft>("culto:novo"));
  }, [edit]);
  const list = [...s.life.services].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <Hero title="Igreja" sub="Cultos, palavras e o que Deus falou." quote={{ text: "Não deixemos de congregar-nos.", ref: "Hebreus 10:25" }} />
      <div className="sheet">
        {pendingDraft && (
          <button type="button" className="card draft-card" onClick={() => setEdit("new")}>
            <FileClock size={22} aria-hidden="true" />
            <span>
              <b>Rascunho de culto</b>
              <small>
                {pendingDraft.value.theme || pendingDraft.value.preacher || "Sem título"} · guardado às {draftTime(pendingDraft.savedAt)}. Toque para continuar.
              </small>
            </span>
          </button>
        )}
        {list.length === 0 && (
          <Card>
            <CardHead title="Nenhum culto registrado" icon={<Church size={26} />} />
            <p className="card-sub">Depois do culto, registre a palavra, o pastor, a passagem bíblica e o link do YouTube (se tiver). Fica tudo guardado para relembrar.</p>
          </Card>
        )}
        {list.map((sv) => {
          const passages = servicePassages(sv);
          return (
            <Card key={sv.id}>
              <button type="button" className="service-head" onClick={() => setEdit(sv)} aria-label={`Editar culto de ${sv.date}`}>
                <span className="service-date">{new Date(`${sv.date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" })}</span>
                <b>{sv.theme || "Culto"}</b>
                <small>{[sv.preacher, sv.church].filter(Boolean).join(" · ")}</small>
              </button>
              {passages.map((p) => (
                <PassageText key={p} text={p} compact />
              ))}
              {sv.notes && <p className="service-notes">{sv.notes}</p>}
              <div className="service-actions">
                {sv.youtube && (
                  <a className="chip" href={sv.youtube} target="_blank" rel="noopener noreferrer">
                    <PlaySquare size={15} /> Assistir
                  </a>
                )}
                <button type="button" className="chip" onClick={() => setEdit(sv)} aria-label={`Editar o culto de ${sv.date}`}>
                  <Pencil size={15} /> Editar
                </button>
                <button type="button" className="chip danger-chip" onClick={() => setDel(sv)} aria-label={`Apagar o culto de ${sv.date}`}>
                  <Trash2 size={15} /> Apagar
                </button>
              </div>
            </Card>
          );
        })}
        <Cta onClick={() => setEdit("new")} tagline="A fé vem pelo ouvir a palavra.">
          Registrar culto
        </Cta>
      </div>
      <Modal open={del !== null} onClose={() => setDel(null)} title="Apagar culto?">
        {del && (
          <div>
            <p className="card-sub" style={{ marginTop: -6 }}>
              O registro de <b>{del.theme || "culto"}</b> ({new Date(`${del.date}T12:00:00`).toLocaleDateString("pt-BR")}) será apagado, com as passagens e anotações.
            </p>
            <div className="btn-row">
              <button type="button" className="btn ghost" onClick={() => setDel(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn danger"
                style={{ marginLeft: "auto" }}
                onClick={() => {
                  const snapshot = del;
                  mutate((d) => removeService(d, snapshot.id));
                  setDel(null);
                  toast("Culto apagado.", () => mutate((d) => void d.life.services.push(snapshot)));
                }}
              >
                <Trash2 size={16} /> Apagar
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={edit !== null} onClose={() => setEdit(null)} title={edit === "new" ? "Registrar culto" : "Editar culto"}>
        {edit !== null && <ServiceForm key={edit === "new" ? "new" : edit.id} service={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />}
      </Modal>
    </>
  );
}

interface ServiceDraft {
  date: string;
  church: string;
  preacher: string;
  theme: string;
  passages: string[];
  notes: string;
  yt: string;
}

function ServiceForm({ service, onClose }: { service?: ChurchService; onClose: () => void }) {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const last = [...s.life.services].sort((a, b) => b.date.localeCompare(a.date))[0];
  // Rascunho automático: o que está sendo escrito fica guardado neste aparelho até salvar ou descartar.
  const draftKey = `culto:${service?.id ?? "novo"}`;
  const [original] = useState<ServiceDraft>(() => ({
    date: service?.date ?? toDateKey(),
    church: service?.church ?? last?.church ?? "",
    preacher: service?.preacher ?? "",
    theme: service?.theme ?? "",
    passages: service ? servicePassages(service) : [],
    notes: service?.notes ?? "",
    yt: service?.youtube ?? "",
  }));
  const [restored, setRestored] = useState(() => readDraft<ServiceDraft>(draftKey));
  const init = restored?.value ?? original;
  const [date, setDate] = useState(init.date);
  const [church, setChurch] = useState(init.church);
  const [preacher, setPreacher] = useState(init.preacher);
  const [theme, setTheme] = useState(init.theme);
  const [passages, setPassages] = useState<string[]>(init.passages);
  const [notes, setNotes] = useState(init.notes);
  const [yt, setYt] = useState(init.yt);
  const savedAt = useAutoDraft<ServiceDraft>(draftKey, { date, church, preacher, theme, passages, notes, yt }, original);
  const discard = () => {
    clearDraft(draftKey);
    setRestored(null);
    setDate(original.date);
    setChurch(original.church);
    setPreacher(original.preacher);
    setTheme(original.theme);
    setPassages(original.passages);
    setNotes(original.notes);
    setYt(original.yt);
  };
  const [confirmDel, setConfirmDel] = useState(false);
  const ytOk = !yt.trim() || Boolean(youtubeUrl(yt));
  const preachers = [...new Set(s.life.services.map((x) => x.preacher).filter(Boolean))].slice(0, 8);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!ytOk) return;
        mutate((d) => saveService(d, { id: service?.id, date, church, preacher, theme, passages, notes, youtube: yt.trim() ? youtubeUrl(yt) : null }));
        clearDraft(draftKey);
        toast(service ? "Culto atualizado." : "Culto registrado. Que a palavra frutifique!");
        onClose();
      }}
    >
      {restored && (
        <div className="note draft-note">
          <span>
            <FileClock size={16} aria-hidden="true" /> Rascunho recuperado (guardado às {draftTime(restored.savedAt)}).
          </span>
          <button type="button" className="btn sm ghost" onClick={discard}>
            Descartar rascunho
          </button>
        </div>
      )}
      <div className="grid-2">
        <Field label="Data">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Field label="Igreja">
          <input className="input" value={church} onChange={(e) => setChurch(e.target.value)} placeholder="Nome da igreja" />
        </Field>
      </div>
      <Field label="Pastor / pregador">
        <input className="input" list="preachers" value={preacher} onChange={(e) => setPreacher(e.target.value)} placeholder="Quem pregou" />
        <datalist id="preachers">
          {preachers.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </Field>
      <Field label="Tema / palavra">
        <input className="input" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Ex.: A fé que vence" />
      </Field>
      <Field label={passages.length ? `Passagens bíblicas (${passages.length})` : "Passagens bíblicas"} group>
        {passages.map((p, i) => (
          <PassageText key={`${p}-${i}`} text={p} onRemove={() => setPassages((l) => l.filter((_, j) => j !== i))} />
        ))}
        <PassagePicker onAdd={(p) => setPassages((l) => (l.includes(p) ? l : [...l, p]))} />
      </Field>
      <Field label="O que o pastor falou (anotações)">
        <textarea className="input" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pontos principais, aplicações, o que Deus falou com você…" />
      </Field>
      <Field label="Link do YouTube (opcional)">
        <input className="input" inputMode="url" autoCapitalize="none" value={yt} onChange={(e) => setYt(e.target.value)} placeholder="https://youtube.com/…" />
        {!ytOk && <small className="field-hint neg">Use um link do YouTube (youtube.com ou youtu.be).</small>}
      </Field>
      <p className="draft-status" aria-live="polite">{savedAt ? `Rascunho salvo automaticamente às ${draftTime(savedAt)}` : "O rascunho é salvo automaticamente enquanto você escreve."}</p>
      <button type="submit" className="btn primary block" disabled={!ytOk}>
        <Plus size={18} /> {service ? "Salvar alterações" : "Registrar culto"}
      </button>
      {service &&
        (confirmDel ? (
          <div className="btn-row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn danger sm"
              onClick={() => {
                mutate((d) => removeService(d, service.id));
                toast("Culto apagado.");
                onClose();
              }}
            >
              Apagar mesmo
            </button>
            <button type="button" className="btn sm" onClick={() => setConfirmDel(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className="btn ghost block" style={{ marginTop: 10 }} onClick={() => setConfirmDel(true)}>
            <Trash2 size={16} /> Apagar culto
          </button>
        ))}
    </form>
  );
}
