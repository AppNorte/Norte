"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { loadBook, loadIndex, parseRef, readerHref, type BibleIndex, type VersionId } from "@/lib/bible";

/** Tradução escolhida no leitor da Bíblia (padrão: Nova Bíblia Viva). */
function prefVersion(): VersionId {
  try {
    return localStorage.getItem("norte:bible-version") === "livre" ? "livre" : "nbv";
  } catch {
    return "nbv";
  }
}

/** Mostra o texto de uma passagem ("João 3:16-18"). Sem versículos, mostra o começo do capítulo. */
export function PassageText({ text, onRemove, compact = false }: { text: string; onRemove?: () => void; compact?: boolean }) {
  const ref = parseRef(text);
  const [verses, setVerses] = useState<{ n: number; t: string }[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ref) return;
    let alive = true;
    loadBook(prefVersion(), ref.code)
      .then((chs) => {
        if (!alive) return;
        const ch = chs[ref.chapter - 1] ?? [];
        const from = ref.from ?? 1;
        const to = ref.from ? (ref.to ?? ref.from) : Math.min(ch.length, 5);
        setVerses(
          ch
            .map((t, i) => ({ n: i + 1, t }))
            .filter((v) => v.n >= from && v.n <= to && v.t),
        );
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className={`passage ${compact ? "compact" : ""}`}>
      <div className="passage-head">
        <Link href={readerHref(ref)} className="passage-ref" aria-label={`Ler ${text}`}>
          <BookOpen size={15} /> {text}
        </Link>
        {onRemove && (
          <button type="button" className="icon-btn" aria-label={`Excluir passagem ${text}`} onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        )}
      </div>
      {!ref && <p className="passage-text muted">Não reconheci esta passagem.</p>}
      {ref && failed && <p className="passage-text muted">Não consegui carregar o texto agora (confira a internet).</p>}
      {ref && !failed && !verses && <p className="passage-text muted">Carregando…</p>}
      {verses && verses.length > 0 && (
        <p className="passage-text">
          {verses.map((v) => (
            <span key={v.n}>
              <sup>{v.n}</sup> {v.t}{" "}
            </span>
          ))}
          {!ref?.from && "…"}
        </p>
      )}
      {verses && verses.length === 0 && <p className="passage-text muted">Esses versículos não existem neste capítulo.</p>}
    </div>
  );
}

/** Escolher livro, capítulo e versículos e adicionar a passagem. */
export function PassagePicker({ onAdd }: { onAdd: (passage: string) => void }) {
  const [index, setIndex] = useState<BibleIndex | null>(null);
  const [code, setCode] = useState("");
  const [chapter, setChapter] = useState(1);
  const [count, setCount] = useState(0); // versículos do capítulo
  const [from, setFrom] = useState(0); // 0 = capítulo inteiro
  const [to, setTo] = useState(0);

  useEffect(() => {
    loadIndex(prefVersion())
      .then(setIndex)
      .catch(() => setIndex(null));
  }, []);

  useEffect(() => {
    if (!code) return;
    loadBook(prefVersion(), code)
      .then((chs) => setCount((chs[chapter - 1] ?? []).length))
      .catch(() => setCount(0));
  }, [code, chapter]);

  const book = index?.books.find((b) => b.code === code);
  const label = book ? `${book.name} ${chapter}${from ? `:${from}${to > from ? `-${to}` : ""}` : ""}` : "";
  const nums = (n: number, start = 1) => Array.from({ length: Math.max(0, n - start + 1) }, (_, i) => i + start);

  return (
    <div className="passage-picker">
      <div className="pp-row">
        <select
          className="select"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setChapter(1);
            setFrom(0);
            setTo(0);
          }}
          aria-label="Livro da passagem"
        >
          <option value="">Livro…</option>
          {index?.books.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={chapter}
          disabled={!book}
          onChange={(e) => {
            setChapter(Number(e.target.value));
            setFrom(0);
            setTo(0);
          }}
          aria-label="Capítulo da passagem"
        >
          {nums(book?.chapters ?? 1).map((c) => (
            <option key={c} value={c}>
              Cap. {c}
            </option>
          ))}
        </select>
      </div>
      <div className="pp-row">
        <select
          className="select"
          value={from}
          disabled={!book || !count}
          onChange={(e) => {
            const v = Number(e.target.value);
            setFrom(v);
            setTo(v);
          }}
          aria-label="Versículo inicial"
        >
          <option value={0}>Capítulo todo</option>
          {nums(count).map((v) => (
            <option key={v} value={v}>
              Vers. {v}
            </option>
          ))}
        </select>
        <select className="select" value={to} disabled={!from} onChange={(e) => setTo(Number(e.target.value))} aria-label="Versículo final">
          {from ? (
            nums(count, from).map((v) => (
              <option key={v} value={v}>
                até {v}
              </option>
            ))
          ) : (
            <option value={0}>até…</option>
          )}
        </select>
      </div>
      {label && <PassageText key={label} text={label} compact />}
      <button
        type="button"
        className="btn sm"
        disabled={!label}
        onClick={() => {
          onAdd(label);
          setCode("");
          setChapter(1);
          setFrom(0);
          setTo(0);
        }}
      >
        <Plus size={16} /> Adicionar passagem{label ? ` (${label})` : ""}
      </button>
    </div>
  );
}
