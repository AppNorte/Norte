"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Sparkles } from "lucide-react";
import { Hero } from "@/components/Hero";
import { Rich } from "@/components/RichText";
import { Card, CardHead, useToast } from "@/components/ui";
import { advisorConfigured, askReport, financeSnapshot } from "@/lib/advisor";
import { toDateKey } from "@/lib/dates";
import { addMonths, dateInMonth, daysInMonth, money, monthLabel, monthOf, monthSummary } from "@/lib/finance/logic";
import { monthLife } from "@/lib/life";
import { useAppState } from "@/store/StoreProvider";
import { useSync } from "@/store/SyncProvider";

function fmtMin(m: number) {
  const h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}` : `${m} min`;
}

export default function Relatorio() {
  const { s, mutate } = useAppState();
  const sync = useSync();
  const toast = useToast();
  const today = toDateKey();
  // No começo do mês, o padrão é o relatório do mês que acabou.
  const [month, setMonth] = useState(Number(today.slice(8, 10)) <= 7 ? addMonths(monthOf(today), -1) : monthOf(today));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => void advisorConfigured().then(setReady), []);

  const end = month < monthOf(today) ? dateInMonth(month, daysInMonth(month)) : today;
  const life = monthLife(s, month);
  const fin = monthSummary(s.finance, month, end);
  const readings = s.bibleReadings.filter((r) => r.date.startsWith(month)).length;
  const saved = s.life.reports.find((r) => r.month === month);
  const nextLabel = monthLabel(addMonths(month, 1));

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const snapshot = { financas: financeSnapshot(s, end), vida: life, leitura_biblica: { capitulos_lidos_no_mes: readings, plano: s.bible.title } };
      const r = await askReport(monthLabel(month), nextLabel, snapshot);
      mutate((d) => {
        d.life.reports = [...d.life.reports.filter((x) => x.month !== month), { month, text: r.answer, createdAt: new Date().toISOString() }];
      });
      toast("Relatório pronto.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Hero title="Relatório do mês" sub="Finanças, família, Deus e o dia a dia — e o que mudar no próximo mês." quote={{ text: "Examinem-se para ver se vocês estão na fé.", ref: "2 Coríntios 13:5" }} />
      <div className="sheet">
        <div className="month-switch fin-month">
          <button type="button" className="icon-btn" aria-label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft size={22} />
          </button>
          <b>{monthLabel(month)}</b>
          <button type="button" className="icon-btn" aria-label="Próximo mês" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= monthOf(today)}>
            <ChevronRight size={22} />
          </button>
        </div>

        <Card>
          <CardHead title="Números do mês" icon={<FileText size={26} />} />
          <ul className="list">
            <li className="row">
              <span className="row-main">Receitas · Despesas</span>
              <b>
                <span className="pos">{money(fin.income, s.finance.hideValues)}</span> · <span className="neg">{money(fin.expense, s.finance.hideValues)}</span>
              </b>
            </li>
            {life.family.map((m) => (
              <li key={m.name} className="row">
                <span className="row-main">
                  Tempo com {m.name}
                  <small>{m.days} {m.days === 1 ? "dia" : "dias"} com registro</small>
                </span>
                <b>{fmtMin(m.minutes)}</b>
              </li>
            ))}
            <li className="row">
              <span className="row-main">Dias registrados</span>
              <b>
                {life.daysLogged}
                {life.avgRating ? ` · nota ${life.avgRating}` : ""}
              </b>
            </li>
            <li className="row">
              <span className="row-main">
                Dias com leitura da Bíblia
                <small>{life.leitura_biblica_registrada.passagens.length} passagens registradas</small>
              </span>
              <b>{life.leitura_biblica_registrada.dias}</b>
            </li>
            <li className="row">
              <span className="row-main">
                Exercício
                <small>
                  {life.exercicios.dias} {life.exercicios.dias === 1 ? "dia" : "dias"}
                  {life.exercicios.km ? ` · ${String(life.exercicios.km).replace(".", ",")} km` : ""}
                </small>
              </span>
              <b>{fmtMin(life.exercicios.minutos)}</b>
            </li>
            <li className="row">
              <span className="row-main">Cultos · capítulos da Bíblia</span>
              <b>
                {life.services.length} · {readings}
              </b>
            </li>
          </ul>
        </Card>

        <Card className="wide">
          <CardHead title="Relatório com IA" sub={saved ? `Gerado em ${new Date(saved.createdAt).toLocaleDateString("pt-BR")}` : `A IA analisa o mês e diz o que mudar em ${nextLabel.split(" ")[0].toLowerCase()}.`} icon={<Sparkles size={26} />} />
          {saved && <Rich text={saved.text} />}
          {ready === false && <p className="empty">A IA ainda não foi ligada no NORTE (falta a chave da Anthropic no servidor). Os números acima já mostram o resumo do mês.</p>}
          {ready && !sync.user && (
            <p className="empty">
              Entre na sua conta em <Link href="/conta">Conta e backup</Link> para gerar o relatório.
            </p>
          )}
          {ready && sync.user && !s.me.aiConsent && (
            <button type="button" className="btn block" onClick={() => mutate((d) => void (d.me.aiConsent = true))}>
              Permitir que a IA leia o resumo do mês
            </button>
          )}
          {ready && sync.user && s.me.aiConsent && (
            <button type="button" className="btn primary block" style={{ marginTop: saved ? 12 : 0 }} disabled={busy} onClick={() => void generate()}>
              <Sparkles size={18} /> {busy ? "Escrevendo o relatório… (pode levar 1 minuto)" : saved ? "Gerar de novo" : `Gerar relatório de ${monthLabel(month).split(" ")[0].toLowerCase()}`}
            </button>
          )}
          {error && (
            <p className="note" role="alert" style={{ marginTop: 10 }}>
              {error}
            </p>
          )}
          <p className="field-hint">A IA recebe só o resumo do mês (totais, tempo com a família, registros, cultos e leitura). Quanto mais você registrar, melhor o relatório.</p>
        </Card>
      </div>
    </>
  );
}
