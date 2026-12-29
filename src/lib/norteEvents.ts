// NORTE — tudo o que tem data no NORTE, como eventos (Google Agenda automático e agenda iCal).
// Cópia de supabase/functions/feed/ics.ts (mantenha os dois iguais): sem dependências.

type Tx = {
  id: string;
  kind: string;
  amount: number;
  date: string;
  description: string;
  cardId: string | null;
  paid: boolean;
  isAdjust?: boolean;
  recurringId: string | null;
  installment?: { n: number; total: number } | null;
  invoiceMonth?: string | null;
  time?: string | null;
};
type Rec = { id: string; kind: string; amount: number; description: string; cardId: string | null; day: number; startMonth: string; active: boolean };
type Card = { id: string; name: string; dueDay: number; archived: boolean };
type SGoal = { id: string; name: string; target: number; deadline: string | null; archived: boolean; entries?: { id: string; date: string; amount: number; note: string }[] };

export interface FeedState {
  finance?: { transactions?: Tx[]; recurring?: Rec[]; cards?: Card[]; goals?: SGoal[] };
  agenda?: { id: string; title: string; date: string; time: string | null; status: string }[];
  family?: { id: string; name: string }[];
  growth?: { goals?: { id: string; title: string; deadline: string | null; status: string }[] };
  life?: {
    services?: { id: string; date: string; church: string; preacher: string; theme: string; passage: string; passages?: string[]; youtube: string | null }[];
    exercises?: { id: string; date: string; type: string; time: string | null; minutes: number; distanceKm: number | null; note: string }[];
    bibleLogs?: { id: string; date: string; passages: string[]; note: string }[];
    familyTime?: { id: string; date: string; memberId: string; minutes: number; activity: string }[];
  };
}

export interface FeedEvent {
  uid: string;
  date: string; // YYYY-MM-DD
  time?: string | null; // "HH:MM" (sem horário = dia inteiro)
  minutes?: number; // duração quando há horário
  title: string;
  description: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const money = (c: number) => BRL.format(c / 100).replace(/\u00a0/g, " ");

function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function dateInMonth(month: string, day: number): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${pad(Math.min(Math.max(1, day), last))}`;
}

const APP = "https://appnorte.github.io/Norte";
const okTime = (t: string | null | undefined) => (t && /^\d{2}:\d{2}$/.test(t) ? t : null);
const EXERCISE: Record<string, string> = {
  caminhada: "Caminhada",
  corrida: "Corrida",
  academia: "Academia",
  bicicleta: "Bicicleta",
  natacao: "Natação",
  alongamento: "Alongamento",
  esporte: "Esporte",
  outro: "Exercício",
};

/**
 * Tudo o que tem data no NORTE, de 12 meses atrás até 14 meses à frente:
 * lançamentos, fixas ainda não lançadas, faturas, objetivos, compromissos, cultos e registros do dia.
 * A agenda é um espelho: o que for apagado no NORTE some do Google na próxima atualização.
 */
export function feedEvents(s: FeedState, today: string, back = 12, ahead = 14): FeedEvent[] {
  const f = s.finance ?? {};
  const txs = f.transactions ?? [];
  const first = addMonths(today.slice(0, 7), -back);
  const last = addMonths(today.slice(0, 7), ahead);
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  const inWindow = (d: string | null | undefined) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d.slice(0, 7) >= first && d.slice(0, 7) <= last;
  const out: FeedEvent[] = [];
  const add = (e: FeedEvent) => inWindow(e.date) && out.push({ ...e, uid: `${e.uid}@norte` });

  const bill = (
    uid: string,
    date: string,
    kind: "expense" | "income" | "invoice" | "card",
    label: string,
    amount: number,
    paid: boolean,
    note = "",
    time: string | null = null,
  ) => {
    const icon = kind === "income" ? "💰" : kind === "invoice" || kind === "card" ? "💳" : "💸";
    const state = kind === "card" ? "Compra no cartão" : paid ? (kind === "income" ? "Recebido" : "Pago") : date < today ? "Atrasado" : kind === "income" ? "A receber" : "A pagar";
    add({
      uid,
      date,
      time,
      minutes: 15,
      title: `${paid && kind !== "card" ? "✓ " : ""}${icon} ${label} · ${money(amount)}`,
      description: [`${state}${note ? ` · ${note}` : ""}`, `Abrir no NORTE: ${APP}/financas/`].join("\n"),
    });
  };

  // Finanças: todos os lançamentos (receitas, despesas e compras no cartão).
  for (const t of txs) {
    if (t.isAdjust || (t.kind !== "expense" && t.kind !== "income")) continue;
    const note = t.installment ? `parcela ${t.installment.n}/${t.installment.total}` : t.recurringId ? "fixa" : "";
    if (t.cardId) bill(t.id, t.date, "card", t.description || "Compra", t.amount, true, note, okTime(t.time));
    else bill(t.id, t.date, t.kind as "expense" | "income", t.description || (t.kind === "income" ? "Receita" : "Conta"), t.amount, t.paid, note, okTime(t.time));
  }

  // Fixas ("todo dia 10") dos meses que o app ainda não lançou.
  for (const r of f.recurring ?? []) {
    if (!r.active || r.cardId) continue;
    for (const m of months) {
      if (r.startMonth > m) continue;
      const date = dateInMonth(m, r.day);
      if (date < today) continue; // o passado já foi lançado (ou aparece pelo lançamento)
      if (txs.some((t) => t.recurringId === r.id && t.date.slice(0, 7) === m)) continue;
      bill(`rec-${r.id}-${m}`, date, r.kind === "income" ? "income" : "expense", r.description || "Conta fixa", r.amount, false, "fixa");
    }
  }

  for (const c of f.cards ?? []) {
    if (c.archived) continue;
    for (const m of months) {
      const items = txs.filter((t) => t.cardId === c.id && t.invoiceMonth === m);
      const total = items.filter((t) => t.kind === "expense").reduce((a, t) => a + t.amount, 0);
      if (total <= 0) continue;
      const paid = items.filter((t) => t.kind === "card_payment" && t.paid).reduce((a, t) => a + t.amount, 0);
      const remaining = Math.max(0, total - paid);
      const note = remaining > 0 && paid > 0 ? `faltam ${money(remaining)} de ${money(total)}` : "";
      bill(`inv-${c.id}-${m}`, dateInMonth(m, c.dueDay), "invoice", `Fatura ${c.name}`, remaining > 0 ? remaining : total, remaining === 0, note);
    }
  }

  // Objetivos de dinheiro: prazo e cada valor guardado.
  for (const g of f.goals ?? []) {
    if (g.archived) continue;
    const saved = (g.entries ?? []).reduce((a, e) => a + e.amount, 0);
    if (g.deadline)
      add({
        uid: `goal-${g.id}`,
        date: g.deadline,
        title: `🎯 Prazo: ${g.name} · ${money(g.target)}`,
        description: `Guardado até agora: ${money(saved)} de ${money(g.target)}\nAbrir no NORTE: ${APP}/financas/objetivos/`,
      });
    for (const e of g.entries ?? [])
      add({
        uid: `goal-${g.id}-${e.id}`,
        date: e.date,
        title: `${e.amount >= 0 ? "🐷 Guardado" : "↩️ Retirado"}: ${g.name} · ${money(Math.abs(e.amount))}`,
        description: `${e.note ? `${e.note}\n` : ""}Abrir no NORTE: ${APP}/financas/objetivos/`,
      });
  }

  // Compromissos e metas criados no NORTE.
  for (const a of s.agenda ?? []) {
    if (a.status === "cancelled") continue;
    add({
      uid: `ag-${a.id}`,
      date: a.date,
      time: okTime(a.time),
      minutes: 60,
      title: `${a.status === "done" ? "✓ " : ""}📌 ${a.title}`,
      description: `Abrir no NORTE: ${APP}/agenda/`,
    });
  }
  for (const g of s.growth?.goals ?? []) {
    if (g.status === "paused" || !g.deadline) continue;
    add({ uid: `meta-${g.id}`, date: g.deadline, title: `${g.status === "done" ? "✓ " : ""}🏁 Meta: ${g.title}`, description: `Abrir no NORTE: ${APP}/metas/` });
  }

  // Registros: cultos, Bíblia, exercícios e tempo com a família.
  const life = s.life ?? {};
  for (const c of life.services ?? []) {
    const passages = (c.passages?.length ? c.passages : c.passage ? [c.passage] : []).join("; ");
    add({
      uid: `culto-${c.id}`,
      date: c.date,
      title: `⛪ Culto${c.church ? ` · ${c.church}` : ""}${c.theme ? ` · ${c.theme}` : ""}`,
      description: [c.preacher && `Pregador: ${c.preacher}`, passages && `Passagens: ${passages}`, c.youtube && `YouTube: ${c.youtube}`, `Abrir no NORTE: ${APP}/igreja/`]
        .filter(Boolean)
        .join("\n"),
    });
  }
  for (const b of life.bibleLogs ?? [])
    add({
      uid: `biblia-${b.id}`,
      date: b.date,
      title: `📖 Leitura: ${b.passages.join("; ") || "Bíblia"}`,
      description: `${b.note ? `${b.note}\n` : ""}Abrir no NORTE: ${APP}/registro/`,
    });
  for (const x of life.exercises ?? [])
    add({
      uid: `exerc-${x.id}`,
      date: x.date,
      time: okTime(x.time),
      minutes: Math.max(10, x.minutes || 30),
      title: `🏃 ${EXERCISE[x.type] ?? "Exercício"} · ${x.minutes} min${x.distanceKm ? ` · ${String(x.distanceKm).replace(".", ",")} km` : ""}`,
      description: `${x.note ? `${x.note}\n` : ""}Abrir no NORTE: ${APP}/registro/`,
    });
  const names = new Map((s.family ?? []).map((m) => [m.id, m.name]));
  for (const t of life.familyTime ?? [])
    add({
      uid: `familia-${t.id}`,
      date: t.date,
      title: `👨‍👩‍👧 ${names.get(t.memberId) ?? "Família"} · ${t.minutes} min${t.activity ? ` · ${t.activity}` : ""}`,
      description: `Tempo com a família\nAbrir no NORTE: ${APP}/registro/`,
    });

  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
}

function esc(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Quebra linhas longas em 75 bytes (RFC 5545), sem partir caracteres. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const ymd = (d: string) => d.replace(/-/g, "");
function nextDay(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day + 1));
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}`;
}

export function buildIcs(events: FeedEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NORTE//Agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:NORTE",
    "X-WR-CALDESC:Finanças\\, compromissos\\, cultos e registros do NORTE",
    "X-WR-TIMEZONE:America/Sao_Paulo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    "BEGIN:VTIMEZONE",
    "TZID:America/Sao_Paulo",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0300",
    "TZOFFSETTO:-0300",
    "TZNAME:-03",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      ...(e.time
        ? [`DTSTART;TZID=America/Sao_Paulo:${ymd(e.date)}T${e.time.replace(":", "")}00`, `DURATION:PT${Math.max(1, e.minutes ?? 30)}M`]
        : [`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${nextDay(e.date)}`]),
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.description)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
