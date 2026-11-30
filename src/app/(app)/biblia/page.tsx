"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, NotebookPen } from "lucide-react";
import { BibleLogForm } from "@/components/LifeLogs";
import { Hero } from "@/components/Hero";
import { Card, Modal, useToast } from "@/components/ui";
import { loadBook, loadIndex, VERSIONS, type BibleIndex, type VersionId } from "@/lib/bible";
import { bibleChapterUrl, usfmFor } from "@/lib/bibleLinks";
import { toDateKey } from "@/lib/dates";
import { bibleStatus, completeBibleToday } from "@/store/logic";
import { useAppState } from "@/store/StoreProvider";

const PREF = "norte:bible-version";

export default function Biblia() {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const today = toDateKey();
  const planCode = usfmFor(s.bible.book);
  const plan = bibleStatus(s, today);
  const [version, setVersion] = useState<VersionId>("nbv");
  const [index, setIndex] = useState<BibleIndex | null>(null);
  const [code, setCode] = useState<string>(planCode ?? "JHN");
  const [chapter, setChapter] = useState<number>(1);
  const [verses, setVerses] = useState<string[] | null>(null);
  const [mark, setMark] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Abre pelo endereço (?b=JHN&c=3&v=16-18), senão no capítulo do plano de leitura.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const v = localStorage.getItem(PREF);
      if (v === "nbv" || v === "livre") setVersion(v);
    } catch {}
    const b = q.get("b");
    if (b) {
      setCode(b.toUpperCase());
      setChapter(Math.max(1, Number(q.get("c")) || 1));
      const vm = /^(\d+)(?:-(\d+))?$/.exec(q.get("v") ?? "");
      if (vm) setMark([Number(vm[1]), Number(vm[2] ?? vm[1])]);
    } else if (planCode) {
      setChapter(Math.max(1, plan.completedToday ? s.bible.currentUnit - 1 : Math.min(s.bible.currentUnit, s.bible.totalUnits)));
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadIndex(version)
      .then(setIndex)
      .catch(() => setError("Não consegui abrir a Bíblia. Confira a internet (depois de aberto, o capítulo fica salvo no aparelho)."));
  }, [version]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVerses(null);
    loadBook(version, code)
      .then((chs) => {
        setVerses(chs[chapter - 1] ?? []);
        setError(null);
      })
      .catch(() => setError("Não consegui abrir esse livro agora."));
  }, [version, code, chapter]);

  useEffect(() => {
    if (!verses || !mark) return;
    document.getElementById(`v${mark[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [verses, mark]);

  const book = index?.books.find((b) => b.code === code);
  const bookIdx = index?.books.findIndex((b) => b.code === code) ?? -1;
  const go = (delta: number) => {
    if (!index || !book) return;
    let c = chapter + delta;
    let i = bookIdx;
    if (c < 1 && i > 0) {
      i -= 1;
      c = index.books[i].chapters;
    } else if (c > book.chapters && i < index.books.length - 1) {
      i += 1;
      c = 1;
    }
    if (c < 1 || c > index.books[i].chapters) return;
    setCode(index.books[i].code);
    setChapter(c);
    setMark(null);
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const isPlanChapter = planCode === code && chapter === s.bible.currentUnit && !plan.completedToday && !plan.finished;
  const chapters = useMemo(() => Array.from({ length: book?.chapters ?? 0 }, (_, i) => i + 1), [book]);
  const ycUrl = bibleChapterUrl(book?.name ?? "", chapter, s.bible.version ?? "NVI");

  return (
    <>
      <Hero title="Bíblia" sub={plan.finished ? "Escolha um livro para ler." : `Plano: ${s.bible.title}`} quote={{ text: "Lâmpada para os meus pés é a tua palavra.", ref: "Salmos 119:105" }} />
      <div className="sheet">
        <div ref={topRef} />
        <Card className="wide bible-bar">
          <div className="bible-pickers">
            <select className="select" value={code} onChange={(e) => (setCode(e.target.value), setChapter(1), setMark(null))} aria-label="Livro">
              {index?.books.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
            <select className="select" value={chapter} onChange={(e) => (setChapter(Number(e.target.value)), setMark(null))} aria-label="Capítulo">
              {chapters.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={version}
              onChange={(e) => {
                const v = e.target.value as VersionId;
                setVersion(v);
                try {
                  localStorage.setItem(PREF, v);
                } catch {}
              }}
              aria-label="Tradução"
            >
              {VERSIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.short}
                </option>
              ))}
            </select>
          </div>
        </Card>

        <Card className="wide bible-text">
          <h2 className="bible-title">
            {book?.name ?? ""} {chapter}
          </h2>
          {error && <p className="empty">{error}</p>}
          {!verses && !error && <p className="empty">Abrindo…</p>}
          {verses && (
            <div className="verses">
              {verses.map((t, i) =>
                t ? (
                  <p key={i} id={`v${i + 1}`} className={mark && i + 1 >= mark[0] && i + 1 <= mark[1] ? "marked" : ""}>
                    <sup>{i + 1}</sup> {t}
                  </p>
                ) : null,
              )}
            </div>
          )}
          <div className="bible-nav">
            <button type="button" className="btn sm" onClick={() => go(-1)} aria-label="Capítulo anterior">
              <ChevronLeft size={18} /> Anterior
            </button>
            <button type="button" className="btn sm" onClick={() => go(1)} aria-label="Próximo capítulo">
              Próximo <ChevronRight size={18} />
            </button>
          </div>
          {isPlanChapter && (
            <button
              type="button"
              className="btn primary block"
              style={{ marginTop: 12 }}
              onClick={() => {
                mutate((d) => completeBibleToday(d, today));
                toast(`${book?.name} ${chapter}: leitura do dia concluída.`);
              }}
            >
              <BookOpen size={18} /> Marcar como lido no plano
            </button>
          )}
        </Card>

        {book && (
          <button type="button" className="btn block wide" style={{ marginBottom: 12 }} onClick={() => setLogOpen(true)}>
            <NotebookPen size={18} /> Registrar leitura de hoje ({book.name} {chapter}
            {mark ? `:${mark[0]}${mark[1] > mark[0] ? `-${mark[1]}` : ""}` : ""})
          </button>
        )}
        <Modal open={logOpen} onClose={() => setLogOpen(false)} title="Leitura da Bíblia">
          {logOpen && book && (
            <BibleLogForm
              date={today}
              preset={`${book.name} ${chapter}${mark ? `:${mark[0]}${mark[1] > mark[0] ? `-${mark[1]}` : ""}` : ""}`}
              onClose={() => setLogOpen(false)}
            />
          )}
        </Modal>

        <p className="bible-credit wide">
          {index?.credit}
          {ycUrl && (
            <>
              {" "}
              <a href={ycUrl} target="_blank" rel="noopener noreferrer">
                Ler a NVI no YouVersion <ExternalLink size={13} />
              </a>
            </>
          )}
        </p>
      </div>
    </>
  );
}
