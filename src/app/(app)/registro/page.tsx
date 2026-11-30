"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Church, Heart, Pencil, Plus, Star, Trash2, UserPlus } from "lucide-react";
import { Hero } from "@/components/Hero";
import { BibleDayCard, ExerciseDayCard } from "@/components/LifeLogs";
import { Card, CardHead, Field, Modal, useToast } from "@/components/ui";
import { addDays, toDateKey } from "@/lib/dates";
import { addFamilyMember, addFamilyTime, DAY_AREAS, dayLog, familyMinutes, reminderMembers, removeFamilyTime, saveDayLog, updateFamilyTime } from "@/lib/life";
import type { DayAreaKey, DayLog, FamilyMember, FamilyTimeLog } from "@/lib/types";
import { useAppState } from "@/store/StoreProvider";

function fmtMin(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${String(r).padStart(2, "0")}` : `${h}h`;
}

export default function Registro() {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const today = toDateKey();
  const [date, setDate] = useState(today);
  const [detail, setDetail] = useState<FamilyMember | null>(null);
  const [editLog, setEditLog] = useState<FamilyTimeLog | null>(null);
  const [newName, setNewName] = useState("");
  const [newRel, setNewRel] = useState("");
  const members = reminderMembers(s);
  const minutes = familyMinutes(s, date);
  const logs = s.life.familyTime.filter((l) => l.date === date);

  return (
    <>
      <Hero title="Registro do dia" sub="Família, trabalho, Deus e o que mais importa." quote={{ text: "Ensina-nos a contar os nossos dias.", ref: "Salmos 90:12" }} />
      <div className="sheet">
        <div className="chips day-switch wide" role="group" aria-label="Dia">
          {[0, -1, -2].map((k) => {
            const d = addDays(today, k);
            return (
              <button key={d} type="button" className="chip" aria-pressed={date === d} onClick={() => setDate(d)}>
                {k === 0 ? "Hoje" : k === -1 ? "Ontem" : new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" })}
              </button>
            );
          })}
        </div>

        <Card>
          <CardHead title="Tempo com a família" sub="Toque para somar o tempo que passaram juntos." icon={<Heart size={26} />} />
          {members.length === 0 && <p className="empty">Adicione as pessoas da sua família para registrar o tempo com cada uma.</p>}
          <ul className="list">
            {members.map((m) => {
              const mins = minutes.get(m.id) ?? 0;
              return (
                <li key={m.id} className="fam-row">
                  <span className="fam-main">
                    <b>{m.name}</b>
                    <small className={mins ? "pos" : ""}>{mins ? `${fmtMin(mins)} hoje` : date === today ? "ainda não registrado" : "sem registro"}</small>
                  </span>
                  <span className="fam-btns">
                    {[15, 30, 60].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="chip"
                        onClick={() => {
                          mutate((d) => addFamilyTime(d, m.id, n, date));
                          toast(`+${fmtMin(n)} com ${m.name}.`);
                        }}
                        aria-label={`Somar ${n} minutos com ${m.name}`}
                      >
                        +{n < 60 ? n : "1h"}
                      </button>
                    ))}
                    <button type="button" className="chip" onClick={() => setDetail(m)} aria-label={`Detalhar tempo com ${m.name}`}>
                      <Plus size={14} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          {logs.length > 0 && (
            <ul className="fam-logs">
              {logs.map((l) => (
                <li key={l.id}>
                  <span>
                    {s.family.find((m) => m.id === l.memberId)?.name ?? "—"} · {fmtMin(l.minutes)}
                    {l.activity ? ` · ${l.activity}` : ""}
                  </span>
                  <span className="fam-log-btns">
                    <button type="button" className="icon-btn" aria-label="Editar registro" onClick={() => setEditLog(l)}>
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Apagar registro"
                      onClick={() => {
                        const snapshot = l;
                        mutate((d) => removeFamilyTime(d, l.id));
                        toast("Registro apagado.", () => mutate((d) => void d.life.familyTime.push(snapshot)));
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <form
            className="fam-add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              mutate((d) => addFamilyMember(d, newName, newRel));
              setNewName("");
              setNewRel("");
            }}
          >
            <input className="input" placeholder="Nome (ex.: esposa, filho…)" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Nome da pessoa" />
            <input className="input" placeholder="Relação" value={newRel} onChange={(e) => setNewRel(e.target.value)} aria-label="Relação" />
            <button type="submit" className="btn sm" disabled={!newName.trim()} aria-label="Adicionar pessoa">
              <UserPlus size={16} />
            </button>
          </form>
          <p className="field-hint">
            Se faltar registro de alguém, o NORTE avisa à noite ({String(s.life.familyReminder.hour).padStart(2, "0")}h). Ajuste em <Link href="/avisos">Avisos</Link>.
          </p>
        </Card>

        <BibleDayCard key={`b-${date}`} date={date} isToday={date === today} />
        <ExerciseDayCard key={`e-${date}`} date={date} isToday={date === today} />

        <DayCard key={date} date={date} />

        <Link href="/igreja" className="card church-cta">
          <Church size={24} />
          <span>
            <b>Foi ao culto?</b>
            <small>Registre a palavra, o pastor, a passagem e o link do YouTube.</small>
          </span>
        </Link>
      </div>

      <Modal open={editLog !== null} onClose={() => setEditLog(null)} title="Editar tempo com a família">
        {editLog && <EditLogForm log={editLog} onClose={() => setEditLog(null)} />}
      </Modal>
      <Modal open={detail !== null} onClose={() => setDetail(null)} title={detail ? `Tempo com ${detail.name}` : ""}>
        {detail && <DetailForm member={detail} date={date} onClose={() => setDetail(null)} />}
      </Modal>
    </>
  );
}

function EditLogForm({ log, onClose }: { log: FamilyTimeLog; onClose: () => void }) {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const [mins, setMins] = useState(String(log.minutes));
  const [activity, setActivity] = useState(log.activity);
  const name = s.family.find((m) => m.id === log.memberId)?.name ?? "";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(mins);
        if (!n) return;
        mutate((d) => updateFamilyTime(d, log.id, { minutes: n, activity }));
        toast(`Tempo com ${name} atualizado.`);
        onClose();
      }}
    >
      <Field label={`Quanto tempo com ${name} (minutos)`}>
        <input className="input" type="number" inputMode="numeric" min={1} value={mins} onChange={(e) => setMins(e.target.value)} />
      </Field>
      <Field label="O que fizeram juntos">
        <input className="input" value={activity} onChange={(e) => setActivity(e.target.value)} />
      </Field>
      <button type="submit" className="btn primary block">
        Salvar
      </button>
    </form>
  );
}

function DetailForm({ member, date, onClose }: { member: FamilyMember; date: string; onClose: () => void }) {
  const { mutate } = useAppState();
  const toast = useToast();
  const [mins, setMins] = useState("30");
  const [activity, setActivity] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(mins);
        if (!n) return;
        mutate((d) => addFamilyTime(d, member.id, n, date, activity));
        toast(`Registrado: ${n} min com ${member.name}.`);
        onClose();
      }}
    >
      <Field label="Quanto tempo (minutos)">
        <input className="input" type="number" inputMode="numeric" min={1} value={mins} onChange={(e) => setMins(e.target.value)} />
      </Field>
      <Field label="O que fizeram juntos (opcional)">
        <input className="input" value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Ex.: brincamos, oramos juntos, passeio…" />
      </Field>
      <button type="submit" className="btn primary block">
        Registrar
      </button>
    </form>
  );
}

function DayCard({ date }: { date: string }) {
  const { s, mutate } = useAppState();
  const [log, setLog] = useState<DayLog>(() => dayLog(s, date));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      mutate((d) => saveDayLog(d, log));
      setDirty(false);
    }, 600);
    return () => clearTimeout(t);
  }, [log, dirty, mutate]);

  const change = (p: Partial<DayLog>) => {
    setLog((l) => ({ ...l, ...p }));
    setDirty(true);
  };
  const has = (k: DayAreaKey) => log.areas.some((a) => a.key === k);
  const toggle = (k: DayAreaKey) => change({ areas: has(k) ? log.areas.filter((a) => a.key !== k) : [...log.areas, { key: k, hours: null, note: "" }] });
  const patchArea = (k: DayAreaKey, p: Partial<{ hours: number | null; note: string }>) => change({ areas: log.areas.map((a) => (a.key === k ? { ...a, ...p } : a)) });

  return (
    <Card>
      <CardHead title="Como foi o dia" sub="Marque o que fez parte do seu dia. Salva sozinho." />
      <div className="area-grid">
        {DAY_AREAS.map((a) => (
          <button key={a.key} type="button" className="area-chip" aria-pressed={has(a.key)} onClick={() => toggle(a.key)}>
            <span aria-hidden="true">{a.emoji}</span> {a.label}
          </button>
        ))}
      </div>
      {log.areas.map((a) => (
        <div key={a.key} className="area-row">
          <b>{DAY_AREAS.find((x) => x.key === a.key)?.label}</b>
          <input
            className="input"
            type="number"
            inputMode="decimal"
            step="0.5"
            min={0}
            placeholder="horas"
            value={a.hours ?? ""}
            onChange={(e) => patchArea(a.key, { hours: e.target.value ? Number(e.target.value) : null })}
            aria-label={`Horas em ${a.key}`}
          />
          <input className="input" placeholder="anotação (opcional)" value={a.note} onChange={(e) => patchArea(a.key, { note: e.target.value })} aria-label={`Anotação de ${a.key}`} />
        </div>
      ))}
      <div className="rating" role="group" aria-label="Nota do dia">
        <span>Nota do dia</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`Nota ${n}`} aria-pressed={(log.rating ?? 0) >= n} onClick={() => change({ rating: log.rating === n ? null : n })}>
            <Star size={22} fill={(log.rating ?? 0) >= n ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      <Field label="O melhor do dia / gratidão">
        <input className="input" value={log.highlight} onChange={(e) => change({ highlight: e.target.value })} placeholder="Ex.: jantar com a família, Deus respondeu uma oração…" />
      </Field>
      {dirty ? <small className="field-hint">Salvando…</small> : log.areas.length || log.highlight ? <small className="field-hint">Salvo ✓</small> : null}
    </Card>
  );
}
