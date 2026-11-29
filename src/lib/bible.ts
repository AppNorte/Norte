"use client";
// Leitor da Bíblia do NORTE: textos de uso livre em public/biblia/<versão>/ (um arquivo por livro).
// - nbv: Biblica® Open Nova Bíblia Viva (CC BY-SA 4.0) — linguagem moderna.
// - livre: Bíblia Livre (CC BY 3.0 BR) — baseada na Almeida.
import { asset } from "./paths";
import { usfmFor } from "./bibleLinks";

export const VERSIONS = [
  { id: "nbv", short: "NBV", name: "Nova Bíblia Viva (Biblica® Open)" },
  { id: "livre", short: "BLIVRE", name: "Bíblia Livre" },
] as const;
export type VersionId = (typeof VERSIONS)[number]["id"];

export interface BibleIndex {
  id: string;
  name: string;
  credit: string;
  books: { code: string; name: string; chapters: number }[];
}

const cache = new Map<string, Promise<unknown>>();
function getJson<T>(url: string): Promise<T> {
  if (!cache.has(url))
    cache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      }),
    );
  const p = cache.get(url)! as Promise<T>;
  p.catch(() => cache.delete(url));
  return p;
}

export const loadIndex = (v: VersionId) => getJson<BibleIndex>(asset(`/biblia/${v}/index.json`));
export const loadBook = (v: VersionId, code: string) => getJson<string[][]>(asset(`/biblia/${v}/${code}.json`));

export interface BibleRef {
  code: string;
  chapter: number;
  from?: number;
  to?: number;
}

/** "João 3:16-21", "Sl 23", "1 Coríntios 13:4" → referência. Nulo se não reconhecer o livro. */
export function parseRef(text: string): BibleRef | null {
  const m = /^\s*((?:[1-3]\s*)?[A-Za-zÀ-ÿ.]+(?:\s+(?:dos|de|da)?\s*[A-Za-zÀ-ÿ.]+)*?)\s*(\d+)(?:\s*[:.,]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/.exec(text);
  if (!m) return null;
  const code = usfmFor(m[1].replace(/\.$/, "").replace(/^([1-3])(?=\S)/, "$1 "));
  if (!code) return null;
  const chapter = Number(m[2]);
  const from = m[3] ? Number(m[3]) : undefined;
  const to = m[4] ? Number(m[4]) : from;
  return { code, chapter, from, to };
}

export function readerHref(ref: BibleRef | null): string {
  if (!ref) return "/biblia";
  const v = ref.from ? `&v=${ref.from}${ref.to && ref.to !== ref.from ? `-${ref.to}` : ""}` : "";
  return `/biblia?b=${ref.code}&c=${ref.chapter}${v}`;
}
