// Gera os arquivos da Bíblia usados pelo leitor do NORTE (public/biblia/<versão>/<LIVRO>.json).
// Fonte: eBible.org, formato "VPL" (um versículo por linha: "GEN 1:1 texto").
// Uso: node scripts/build-bible.mjs <arquivo_vpl.txt> <id> "<nome>" "<crédito/licença>"
import fs from "node:fs";
import path from "node:path";

const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const NAMES = [
  "Gênesis", "Êxodo", "Levítico", "Números", "Deuteronômio", "Josué", "Juízes", "Rute", "1 Samuel", "2 Samuel", "1 Reis", "2 Reis", "1 Crônicas", "2 Crônicas", "Esdras", "Neemias", "Ester", "Jó",
  "Salmos", "Provérbios", "Eclesiastes", "Cânticos", "Isaías", "Jeremias", "Lamentações", "Ezequiel", "Daniel", "Oseias", "Joel", "Amós", "Obadias", "Jonas", "Miqueias", "Naum", "Habacuque",
  "Sofonias", "Ageu", "Zacarias", "Malaquias", "Mateus", "Marcos", "Lucas", "João", "Atos", "Romanos", "1 Coríntios", "2 Coríntios", "Gálatas", "Efésios", "Filipenses", "Colossenses",
  "1 Tessalonicenses", "2 Tessalonicenses", "1 Timóteo", "2 Timóteo", "Tito", "Filemom", "Hebreus", "Tiago", "1 Pedro", "2 Pedro", "1 João", "2 João", "3 João", "Judas", "Apocalipse",
];

const [file, id, name, credit] = process.argv.slice(2);
if (!file || !id) throw new Error("uso: build-bible.mjs <vpl.txt> <id> <nome> <crédito>");
const order = []; // códigos do arquivo na ordem em que aparecem (o eBible usa nomes próprios: SOL, EZE, JOH…)
const books = new Map();
for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
  const m = /^(\S+) (\d+):(\d+) (.*)$/.exec(line.replace(/^﻿/, ""));
  if (!m) continue;
  const [, code, ch, vs, text] = m;
  if (!books.has(code)) {
    books.set(code, []);
    order.push(code);
  }
  const chapters = books.get(code);
  const c = Number(ch) - 1;
  chapters[c] ??= [];
  chapters[c][Number(vs) - 1] = text.trim();
}
const canon = order.slice(0, 66);
if (canon.length !== 66) throw new Error(`esperava 66 livros, achei ${canon.length}`);
const out = path.resolve("public/biblia", id);
fs.mkdirSync(out, { recursive: true });
const index = [];
canon.forEach((code, i) => {
  const chapters = books.get(code).map((c) => (c ?? []).map((v) => v ?? ""));
  fs.writeFileSync(path.join(out, `${USFM[i]}.json`), JSON.stringify(chapters));
  index.push({ code: USFM[i], name: NAMES[i], chapters: chapters.length });
});
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify({ id, name, credit, books: index }));
console.log(id, "ok:", index.length, "livros,", index.reduce((a, b) => a + b.chapters, 0), "capítulos");
