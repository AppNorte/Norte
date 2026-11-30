"use client";

import { useState } from "react";
import { BookOpen, Dumbbell, FileClock, Pencil, Plus, Trash2 } from "lucide-react";
import { PassagePicker, PassageText } from "./Passage";
import { Card, CardHead, Field, Modal, useToast } from "./ui";
import { clearDraft, draftTime, readDraft, useAutoDraft } from "@/lib/draft";
import { EXERCISE_TYPES, exerciseLabel, FEELINGS, removeBibleLog, removeExercise, saveBibleLog, saveExercise, weekExerciseMinutes } from "@/lib/life";
import type { BibleLog, ExerciseLog, ExerciseType } from "@/lib/types";
import { useAppState } from "@/store/StoreProvider";

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function DraftNote({ at, onDiscard }: { at: number; onDiscard: () => void }) {
  return (
    <div className="note draft-note">
      <span>
        <FileClock size={16} aria-hidden="true" /> Rascunho recuperado (guardado às {draftTime(at)}).
      </span>
      <button type="button" className="btn sm ghost" onClick={onDiscard}>
        Descartar rascunho
      </button>
    </div>
  );
}

// ======================= Leitura da Bíblia =======================

interface BibleDraft {
  passages: string[];
  note: string;
}

export function BibleLogForm({ date, log, preset, onClose }: { date: string; log?: BibleLog; preset?: string; onClose: () => void }) {
  const { mutate } = useAppState();
  const toast = useToast();
  const key = `biblia:${log?.id ?? `novo:${date}`}`;
  const [original] = useState<BibleDraft>(() => ({ passages: log?.passages ?? (preset ? [preset] : []), note: log?.note ?? "" }));
  const [restored, setRestored] = useState(() => readDraft<BibleDraft>(key));
  const init = restored?.value ?? original;
  const [passages, setPassages] = useState<string[]>(init.passages);
  const [note, setNote] = useState(init.note);
  const savedAt = useAutoDraft<BibleDraft>(key, { passages, note }, original);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!passages.length) return;
        mutate((d) => saveBibleLog(d, { id: log?.id, date, passages, note }));
        clearDraft(key);
        toast(log ? "Leitura atualizada." : "Leitura registrada. A palavra é lâmpada para os seus pés!");
        onClose();
      }}
    >
      {restored && (
        <DraftNote
          at={restored.savedAt}
          onDiscard={() => {
            clearDraft(key);
            setRestored(null);
            setPassages(original.passages);
            setNote(original.note);
          }}
        />
      )}
      <Field label={passages.length ? `O que você leu (${passages.length})` : "O que você leu"} group>
        {passages.map((p, i) => (
          <PassageText key={`${p}-${i}`} text={p} onRemove={() => setPassages((l) => l.filter((_, j) => j !== i))} compact />
        ))}
        <PassagePicker onAdd={(p) => setPassages((l) => (l.includes(p) ? l : [...l, p]))} />
      </Field>
      <Field label="Nota (opcional)">
        <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="O que Deus falou com você, uma aplicação, uma oração…" />
      </Field>
      <p className="draft-status">{savedAt ? `Rascunho salvo automaticamente às ${draftTime(savedAt)}` : "O rascunho é salvo automaticamente."}</p>
      <button type="submit" className="btn primary block" disabled={!passages.length}>
        {log ? "Salvar alterações" : "Registrar leitura"}
      </button>
      {!passages.length && <p className="field-hint">Escolha o livro e o capítulo acima e toque em “Adicionar passagem”.</p>}
    </form>
  );
}

export function BibleDayCard({ date, isToday }: { date: string; isToday: boolean }) {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const [form, setForm] = useState<BibleLog | "new" | null>(null);
  const logs = s.life.bibleLogs.filter((b) => b.date === date);
  return (
    <Card>
      <CardHead
        title={isToday ? "Leu a Bíblia hoje?" : "Leitura da Bíblia"}
        sub={logs.length ? `Sim ✓ — ${logs.flatMap((l) => l.passages).length} ${logs.flatMap((l) => l.passages).length === 1 ? "passagem" : "passagens"}` : "Registre o livro, o capítulo e os versículos."}
        icon={<BookOpen size={26} />}
      />
      {logs.map((l) => (
        <div key={l.id} className="log-item">
          {l.passages.map((p) => (
            <PassageText key={p} text={p} compact />
          ))}
          {l.note && <p className="log-note">{l.note}</p>}
          <div className="log-actions">
            <button type="button" className="chip" onClick={() => setForm(l)} aria-label="Editar leitura">
              <Pencil size={14} /> Editar
            </button>
            <button
              type="button"
              className="chip danger-chip"
              aria-label="Apagar leitura"
              onClick={() => {
                const snap = l;
                mutate((d) => removeBibleLog(d, l.id));
                toast("Leitura apagada.", () => mutate((d) => void d.life.bibleLogs.push(snap)));
              }}
            >
              <Trash2 size={14} /> Apagar
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn block" onClick={() => setForm("new")}>
        <Plus size={18} /> {logs.length ? "Adicionar outra leitura" : "Registrar leitura"}
      </button>
      <Modal open={form !== null} onClose={() => setForm(null)} title={form === "new" ? "Leitura da Bíblia" : "Editar leitura"}>
        {form !== null && <BibleLogForm key={form === "new" ? "new" : form.id} date={date} log={form === "new" ? undefined : form} onClose={() => setForm(null)} />}
      </Modal>
    </Card>
  );
}

// ======================= Exercício =======================

interface ExerciseDraft {
  type: ExerciseType;
  time: string;
  minutes: string;
  distance: string;
  feeling: number | null;
  note: string;
}

export function ExerciseForm({ date, ex, onClose }: { date: string; ex?: ExerciseLog; onClose: () => void }) {
  const { mutate } = useAppState();
  const toast = useToast();
  const key = `exercicio:${ex?.id ?? `novo:${date}`}`;
  const [original] = useState<ExerciseDraft>(() => ({
    type: ex?.type ?? "caminhada",
    time: ex?.time ?? nowTime(),
    minutes: ex ? String(ex.minutes) : "30",
    distance: ex?.distanceKm != null ? String(ex.distanceKm).replace(".", ",") : "",
    feeling: ex?.feeling ?? null,
    note: ex?.note ?? "",
  }));
  const [restored, setRestored] = useState(() => readDraft<ExerciseDraft>(key));
  const [v, setV] = useState<ExerciseDraft>(restored?.value ?? original);
  const savedAt = useAutoDraft<ExerciseDraft>(key, v, original);
  const set = (p: Partial<ExerciseDraft>) => setV((x) => ({ ...x, ...p }));
  const type = EXERCISE_TYPES.find((t) => t.key === v.type)!;
  const minutes = Number(v.minutes);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!minutes) return;
        const km = v.distance.trim() ? Number(v.distance.replace(",", ".")) : null;
        mutate((d) =>
          saveExercise(d, { id: ex?.id, date, type: v.type, time: v.time || null, minutes, distanceKm: type.distance && km && Number.isFinite(km) ? km : null, feeling: v.feeling, note: v.note }),
        );
        clearDraft(key);
        toast(ex ? "Exercício atualizado." : `${type.label} registrada: ${minutes} min. Corpo é templo! 💪`);
        onClose();
      }}
    >
      {restored && (
        <DraftNote
          at={restored.savedAt}
          onDiscard={() => {
            clearDraft(key);
            setRestored(null);
            setV(original);
          }}
        />
      )}
      <Field label="O que você fez" group>
        <div className="area-grid">
          {EXERCISE_TYPES.map((t) => (
            <button key={t.key} type="button" className="area-chip" aria-pressed={v.type === t.key} onClick={() => set({ type: t.key })}>
              <span aria-hidden="true">{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid-2">
        <Field label="Horário">
          <input className="input" type="time" value={v.time} onChange={(e) => set({ time: e.target.value })} />
        </Field>
        <Field label="Quanto tempo (min)">
          <input className="input" type="number" inputMode="numeric" min={1} value={v.minutes} onChange={(e) => set({ minutes: e.target.value })} />
        </Field>
      </div>
      {type.distance && (
        <Field label="Distância (km, opcional)">
          <input className="input" inputMode="decimal" value={v.distance} onChange={(e) => set({ distance: e.target.value })} placeholder="Ex.: 3,5" />
        </Field>
      )}
      <Field label="Como foi" group>
        <div className="chips">
          {FEELINGS.map((f, i) => (
            <button key={f} type="button" className="chip" aria-pressed={v.feeling === i + 1} onClick={() => set({ feeling: v.feeling === i + 1 ? null : i + 1 })}>
              {f}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Nota (opcional)">
        <input className="input" value={v.note} onChange={(e) => set({ note: e.target.value })} placeholder="Ex.: caminhei com a Bia na praça, senti o joelho…" />
      </Field>
      <p className="draft-status">{savedAt ? `Rascunho salvo automaticamente às ${draftTime(savedAt)}` : "O rascunho é salvo automaticamente."}</p>
      <button type="submit" className="btn primary block" disabled={!minutes}>
        {ex ? "Salvar alterações" : "Registrar exercício"}
      </button>
    </form>
  );
}

export function ExerciseDayCard({ date, isToday }: { date: string; isToday: boolean }) {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const [form, setForm] = useState<ExerciseLog | "new" | null>(null);
  const list = s.life.exercises.filter((e) => e.date === date).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const week = weekExerciseMinutes(s, date);
  return (
    <Card>
      <CardHead
        title={isToday ? "Fez exercício hoje?" : "Exercício"}
        sub={`${list.length ? `Sim ✓ — ${list.reduce((a, e) => a + e.minutes, 0)} min` : "Caminhada, academia, corrida…"} · ${week} min nos últimos 7 dias`}
        icon={<Dumbbell size={26} />}
      />
      {list.map((e) => {
        const t = EXERCISE_TYPES.find((x) => x.key === e.type);
        return (
          <div key={e.id} className="log-item">
            <div className="ex-line">
              <b>
                {t?.emoji} {exerciseLabel(e.type)}
              </b>
              <span>
                {[e.time, `${e.minutes} min`, e.distanceKm ? `${String(e.distanceKm).replace(".", ",")} km` : null, e.feeling ? FEELINGS[e.feeling - 1] : null].filter(Boolean).join(" · ")}
              </span>
            </div>
            {e.note && <p className="log-note">{e.note}</p>}
            <div className="log-actions">
              <button type="button" className="chip" onClick={() => setForm(e)} aria-label={`Editar ${exerciseLabel(e.type)}`}>
                <Pencil size={14} /> Editar
              </button>
              <button
                type="button"
                className="chip danger-chip"
                aria-label={`Apagar ${exerciseLabel(e.type)}`}
                onClick={() => {
                  const snap = e;
                  mutate((d) => removeExercise(d, e.id));
                  toast("Exercício apagado.", () => mutate((d) => void d.life.exercises.push(snap)));
                }}
              >
                <Trash2 size={14} /> Apagar
              </button>
            </div>
          </div>
        );
      })}
      <button type="button" className="btn block" onClick={() => setForm("new")}>
        <Plus size={18} /> {list.length ? "Adicionar outro exercício" : "Registrar exercício"}
      </button>
      <Modal open={form !== null} onClose={() => setForm(null)} title={form === "new" ? "Exercício" : "Editar exercício"}>
        {form !== null && <ExerciseForm key={form === "new" ? "new" : form.id} date={date} ex={form === "new" ? undefined : form} onClose={() => setForm(null)} />}
      </Modal>
    </Card>
  );
}
