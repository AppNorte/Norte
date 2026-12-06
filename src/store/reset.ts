// "Começar do zero": zera partes do NORTE mantendo a conta, o nome e as preferências.
import type { AppState } from "@/lib/types";
import { defaultFinance } from "@/lib/finance/defaults";
import { defaultLife } from "@/lib/defaults";
import { buildInitialState } from "@/lib/seed";

export interface ResetOptions {
  finance: boolean; // lançamentos, contas fixas, objetivos e orçamentos
  keepAccounts: boolean; // manter contas e cartões cadastrados (saldo inicial zerado)
  life: boolean; // registros: família, Bíblia, exercício, dia, cultos e relatórios
  everything: boolean; // como um app novo (mantém nome, conta, família e Google Agenda)
}

export function resetState(s: AppState, o: ResetOptions) {
  if (o.everything) {
    const oldAccounts = s.finance.accounts.map((a) => ({ ...a, initialBalance: 0 }));
    const oldCards = s.finance.cards.map((c) => ({ ...c }));
    const fresh = buildInitialState();
    const keep = {
      profile: { ...fresh.profile, displayName: s.profile.displayName },
      family: s.family,
      calendar: s.calendar,
      me: s.me,
    };
    Object.assign(s, fresh, keep, { onboarded: true });
    if (o.keepAccounts) {
      s.finance.accounts = oldAccounts;
      s.finance.cards = oldCards;
    }
    return;
  }
  if (o.finance) {
    const before = s.finance;
    s.finance = { ...defaultFinance(), categories: before.categories.map((c) => ({ ...c, budget: null })), hideValues: before.hideValues };
    if (o.keepAccounts) {
      s.finance.accounts = before.accounts.map((a) => ({ ...a, initialBalance: 0 }));
      s.finance.cards = before.cards.map((c) => ({ ...c }));
    }
  }
  if (o.life) {
    const reminder = s.life.familyReminder;
    s.life = { ...defaultLife(), familyReminder: reminder };
    s.bibleReadings = [];
    s.bible = { ...s.bible, currentUnit: 1 };
  }
}

/** O que será apagado (para a confirmação). */
export function resetSummary(s: AppState, o: ResetOptions) {
  const f = s.finance;
  const items: string[] = [];
  if (o.everything || o.finance) {
    items.push(`${f.transactions.length} lançamentos`);
    if (f.recurring.length) items.push(`${f.recurring.length} contas fixas`);
    if (f.goals.length) items.push(`${f.goals.length} objetivos`);
    if (!o.keepAccounts) items.push(`${f.accounts.length} contas e ${f.cards.length} cartões`);
  }
  if (o.everything || o.life) {
    const l = s.life;
    const n = l.familyTime.length + l.days.length + l.bibleLogs.length + l.exercises.length;
    items.push(`${n} registros do dia`, `${l.services.length} cultos`);
  }
  if (o.everything) items.push("rotina, metas, casa e leitura voltam ao padrão");
  return items;
}
