// Registro da vida: tempo com a família, como foi o dia e cultos.
import type { AppState, ChurchService, DayAreaKey, DayLog, FamilyMember } from "./types";
import { uid } from "./id";

export const DAY_AREAS: { key: DayAreaKey; label: string; emoji: string }[] = [
  { key: "trabalho", label: "Trabalho", emoji: "💼" },
  { key: "familia", label: "Família", emoji: "👨‍👩‍👧" },
  { key: "comunhao", label: "Comunhão com Deus", emoji: "🙏" },
  { key: "igreja", label: "Igreja", emoji: "⛪" },
  { key: "saude", label: "Saúde e exercício", emoji: "💪" },
  { key: "estudo", label: "Estudo e leitura", emoji: "📚" },
  { key: "descanso", label: "Descanso e lazer", emoji: "🌿" },
  { key: "servico", label: "Servir / ajudar alguém", emoji: "🤝" },
  { key: "outro", label: "Outro", emoji: "✨" },
];

export const areaLabel = (k: DayAreaKey) => DAY_AREAS.find((a) => a.key === k)?.label ?? k;

/** Pessoas cujo tempo junto é lembrado (todas de Família, ou as escolhidas). */
export function reminderMembers(s: AppState): FamilyMember[] {
  const ids = s.life.familyReminder.memberIds;
  const all = [...s.family].sort((a, b) => a.sortOrder - b.sortOrder);
  return ids ? all.filter((m) => ids.includes(m.id)) : all;
}

export function familyMinutes(s: AppState, date: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of s.life.familyTime) if (l.date === date) out.set(l.memberId, (out.get(l.memberId) ?? 0) + l.minutes);
  return out;
}

/** Quem ainda não teve tempo registrado no dia. */
export function missingFamily(s: AppState, date: string): FamilyMember[] {
  const done = familyMinutes(s, date);
  return reminderMembers(s).filter((m) => !done.has(m.id));
}

export function addFamilyTime(s: AppState, memberId: string, minutes: number, date: string, activity = "") {
  s.life.familyTime.push({ id: uid(), date, memberId, minutes: Math.max(1, Math.round(minutes)), activity: activity.trim() });
}

export function updateFamilyTime(s: AppState, id: string, patch: { minutes?: number; activity?: string }) {
  const l = s.life.familyTime.find((x) => x.id === id);
  if (!l) return;
  if (patch.minutes != null) l.minutes = Math.max(1, Math.round(patch.minutes));
  if (patch.activity != null) l.activity = patch.activity.trim();
}

export function removeFamilyTime(s: AppState, id: string) {
  s.life.familyTime = s.life.familyTime.filter((l) => l.id !== id);
}

export function addFamilyMember(s: AppState, name: string, relationship = "") {
  const max = Math.max(0, ...s.family.map((m) => m.sortOrder));
  s.family.push({ id: uid(), name: name.trim(), relationship: relationship.trim(), sortOrder: max + 1 });
}

export function dayLog(s: AppState, date: string): DayLog {
  return s.life.days.find((d) => d.date === date) ?? { date, areas: [], rating: null, highlight: "" };
}

export function saveDayLog(s: AppState, log: DayLog) {
  s.life.days = [...s.life.days.filter((d) => d.date !== log.date), log].sort((a, b) => a.date.localeCompare(b.date));
}

/** Passagens do culto (registros antigos guardavam tudo num texto só). */
export function servicePassages(sv: Pick<ChurchService, "passage" | "passages">): string[] {
  if (sv.passages) return sv.passages;
  return sv.passage
    ? sv.passage
        .split(/\s*;\s*/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
}

export function saveService(s: AppState, sv: Omit<ChurchService, "id" | "passage"> & { id?: string; passage?: string }) {
  const passages = (sv.passages ?? servicePassages({ passage: sv.passage ?? "", passages: undefined })).map((p) => p.trim()).filter(Boolean);
  const clean = {
    ...sv,
    church: sv.church.trim(),
    preacher: sv.preacher.trim(),
    theme: sv.theme.trim(),
    passages,
    passage: passages.join("; "),
    notes: sv.notes.trim(),
    youtube: sv.youtube?.trim() || null,
  };
  if (sv.id) {
    const ex = s.life.services.find((x) => x.id === sv.id);
    if (ex) Object.assign(ex, clean);
    return;
  }
  s.life.services.push({ ...clean, id: uid() });
}

export function removeService(s: AppState, id: string) {
  s.life.services = s.life.services.filter((x) => x.id !== id);
}

/** Só aceita links do YouTube; devolve o endereço normalizado. */
export function youtubeUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Resumo de um mês da vida (para o relatório e para a tela). */
export function monthLife(s: AppState, month: string) {
  const inMonth = (d: string) => d.startsWith(month);
  const fam = s.life.familyTime.filter((l) => inMonth(l.date));
  const byMember = reminderMembers(s).map((m) => {
    const logs = fam.filter((l) => l.memberId === m.id);
    return { name: m.name, relationship: m.relationship, minutes: logs.reduce((a, l) => a + l.minutes, 0), days: new Set(logs.map((l) => l.date)).size, activities: logs.map((l) => l.activity).filter(Boolean).slice(-8) };
  });
  const days = s.life.days.filter((d) => inMonth(d.date));
  const areas = new Map<DayAreaKey, { days: number; hours: number }>();
  for (const d of days)
    for (const a of d.areas) {
      const cur = areas.get(a.key) ?? { days: 0, hours: 0 };
      areas.set(a.key, { days: cur.days + 1, hours: cur.hours + (a.hours ?? 0) });
    }
  const ratings = days.map((d) => d.rating).filter((r): r is number => r != null);
  const services = s.life.services.filter((x) => inMonth(x.date)).sort((a, b) => a.date.localeCompare(b.date));
  return {
    family: byMember,
    daysLogged: days.length,
    areas: [...areas.entries()].map(([k, v]) => ({ area: areaLabel(k), days: v.days, hours: Math.round(v.hours * 10) / 10 })),
    avgRating: ratings.length ? Math.round((ratings.reduce((a, r) => a + r, 0) / ratings.length) * 10) / 10 : null,
    highlights: days.map((d) => d.highlight).filter(Boolean).slice(-10),
    services: services.map((x) => ({ data: x.date, igreja: x.church, pregador: x.preacher, tema: x.theme, passagem: x.passage, anotacoes: x.notes.slice(0, 300) })),
  };
}
