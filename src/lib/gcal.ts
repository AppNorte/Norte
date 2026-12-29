// Google Agenda automático, como no app da DaylinTech: o usuário instala um Google Apps Script (código abaixo)
// como "App da Web"; o NORTE manda a lista completa de eventos e o script cria, atualiza e apaga no Google Agenda.
// Só mexe em eventos com a etiqueta "norte" (os outros compromissos do usuário ficam intactos).
import { feedEvents, type FeedState } from "./norteEvents";
import { toDateKey } from "./dates";

export const GCAL_WINDOW = { back: 2, ahead: 14 }; // meses

export function newSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function gcalScript(secret: string): string {
  return `// NORTE → Google Agenda. Cole tudo isto em script.google.com e implante como "App da Web".
const SEGREDO = '${secret}';
const TAG = 'norte';

function doGet() { return saida({ ok: true, app: 'NORTE' }); }

function doPost(e) {
  const req = JSON.parse(e.postData.contents);
  if (req.segredo !== SEGREDO) return saida({ erro: 'segredo' });
  const cal = CalendarApp.getDefaultCalendar();
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const existentes = {};
    cal.getEvents(new Date(req.de), new Date(req.ate)).forEach(function (ev) {
      const id = ev.getTag(TAG); if (id) (existentes[id] = existentes[id] || []).push(ev);
    });
    let criados = 0, apagados = 0;
    (req.eventos || []).forEach(function (x) {
      const evs = existentes[x.id] || []; delete existentes[x.id];
      const atual = evs.shift(); evs.forEach(function (d) { d.deleteEvent(); apagados++; });
      if (atual && atual.getTag(TAG + '_h') === x.h) return;
      if (atual) { atual.deleteEvent(); apagados++; }
      const op = { description: x.desc || '' };
      let ev;
      if (x.dia) { const p = x.dia.split('-'); ev = cal.createAllDayEvent(x.titulo, new Date(+p[0], +p[1] - 1, +p[2], 12), op); }
      else ev = cal.createEvent(x.titulo, new Date(x.inicio), new Date(x.fim), op);
      ev.setTag(TAG, x.id); ev.setTag(TAG + '_h', x.h);
      ev.removeAllReminders(); (x.lembretes || []).forEach(function (m) { ev.addPopupReminder(m); });
      if (x.cor) ev.setColor(x.cor);
      criados++;
    });
    Object.keys(existentes).forEach(function (k) { existentes[k].forEach(function (d) { d.deleteEvent(); apagados++; }); });
    return saida({ ok: true, criados: criados, apagados: apagados });
  } finally { lock.releaseLock(); }
}

function saida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
`;
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

export interface GcalEvent {
  id: string;
  titulo: string;
  dia?: string;
  inicio?: string;
  fim?: string;
  desc: string;
  cor?: string;
  lembretes?: number[];
  h: string;
}

function monthStart(today: string, n: number) {
  const [y, m] = today.split("-").map(Number);
  return new Date(y, m - 1 + n, 1);
}

/** Pacote para o script: eventos do NORTE de 2 meses atrás até 14 meses à frente. */
export function gcalPackage(s: FeedState, today = toDateKey()) {
  const events: GcalEvent[] = feedEvents(s, today, GCAL_WINDOW.back, GCAL_WINDOW.ahead).map((e) => {
    const t = e.title;
    const pending = !t.startsWith("✓") && /^(💸|💳 Fatura|🎯)/.test(t) && e.date >= today;
    const cor = t.includes("💰") ? "2" : t.startsWith("💸") || t.includes("💳 Fatura") ? "11" : t.startsWith("⛪") ? "9" : t.startsWith("🎯") ? "5" : undefined;
    const base: Omit<GcalEvent, "h"> = { id: e.uid.replace(/@norte$/, ""), titulo: t, desc: e.description, cor, lembretes: pending ? [15 * 60] : [] };
    if (e.time) {
      const ini = new Date(`${e.date}T${e.time}:00`);
      const fim = new Date(ini.getTime() + Math.max(1, e.minutes ?? 30) * 60_000);
      Object.assign(base, { inicio: ini.toISOString(), fim: fim.toISOString() });
    } else base.dia = e.date;
    return { ...base, h: hash(JSON.stringify([base.titulo, base.dia, base.inicio, base.fim, base.desc, base.cor, base.lembretes])) };
  });
  return { de: monthStart(today, -GCAL_WINDOW.back).toISOString(), ate: monthStart(today, GCAL_WINDOW.ahead + 1).toISOString(), eventos: events };
}

const LAST = "norte:gcal";

export type GcalResult = { ok: true; criados: number; apagados: number; total: number } | { ok: false; error: string };

let running = false;

/** Manda tudo para o Google Agenda. Sem "force", só manda se algo mudou (ou uma vez por dia). */
export async function syncGcal(cfg: { url: string; secret: string }, s: FeedState, force = false): Promise<GcalResult | null> {
  if (running) return null;
  const pkg = gcalPackage(s);
  const sig = `${hash(JSON.stringify(pkg.eventos.map((e) => e.id + e.h)))}|${toDateKey()}|${hash(cfg.url)}`;
  if (!force && localStorage.getItem(LAST) === sig) return null;
  running = true;
  try {
    const r = await fetch(cfg.url, { method: "POST", body: JSON.stringify({ segredo: cfg.secret, ...pkg }), signal: AbortSignal.timeout(120_000) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string; criados?: number; apagados?: number };
    if (j.erro === "segredo") return { ok: false, error: "O código do script não confere. Copie o código de novo, cole no script e implante outra vez." };
    if (!j.ok) return { ok: false, error: "O Google Agenda não respondeu certo. Confira os passos (Qualquer pessoa, autorizar) e o link." };
    localStorage.setItem(LAST, sig);
    localStorage.setItem("norte:gcal-at", String(Date.now()));
    return { ok: true, criados: j.criados ?? 0, apagados: j.apagados ?? 0, total: pkg.eventos.length };
  } catch {
    return { ok: false, error: "Não foi possível falar com o Google Agenda. Confira o link do script e a internet." };
  } finally {
    running = false;
  }
}

export const validScriptUrl = (u: string) => /^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u.trim());
