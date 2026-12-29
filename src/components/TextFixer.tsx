"use client";
// Corretor de português: quando você toca num campo de texto, aparece "✓ Corrigir português" logo abaixo.
// Confere com o LanguageTool (grátis, só quando você toca no botão) e mostra as sugestões para aplicar ou ignorar.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const CORR_URL = "https://api.languagetool.org/v2/check";

type Field = HTMLInputElement | HTMLTextAreaElement;
interface Match {
  offset: number;
  length: number;
  message: string;
  replacements: { value: string }[];
}
type Panel = { kind: "loading" } | { kind: "ok" } | { kind: "error"; text: string } | { kind: "list"; text: string; matches: Match[]; ignored: number[] } | null;

function fixable(el: EventTarget | null): el is Field {
  if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement)) return false;
  if (el.readOnly || el.disabled || el.dataset.noFix !== undefined) return false;
  if (el instanceof HTMLInputElement) {
    if (el.type !== "text") return false;
    const mode = el.getAttribute("inputmode");
    if (mode && mode !== "text") return false;
  }
  return Boolean(el.closest(".field, .modal, form"));
}

async function check(text: string): Promise<Match[]> {
  const r = await fetch(CORR_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ text, language: "pt-BR" }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(r.status === 429 ? "limite" : "rede");
  const j = (await r.json()) as { matches?: Match[] };
  return (j.matches ?? []).filter((m) => m.replacements?.length);
}

/** Troca o valor de um campo controlado pelo React e avisa a tela. */
function setValue(el: Field, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function apply(el: Field, changes: { offset: number; length: number; value: string }[]) {
  let v = el.value;
  for (const c of [...changes].sort((a, b) => b.offset - a.offset)) v = v.slice(0, c.offset) + c.value + v.slice(c.offset + c.length);
  setValue(el, v);
}

export function TextFixer() {
  const [target, setTarget] = useState<Field | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const root = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    if (!target || !target.isConnected) return setPos(null);
    const r = target.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return setPos(null);
    setPos({ top: r.bottom + window.scrollY + 4, left: r.left + window.scrollX, width: r.width });
  }, [target]);

  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      if (fixable(e.target)) {
        setTarget((cur) => {
          if (cur !== e.target) setPanel(null);
          return e.target as Field;
        });
      } else {
        setTarget(null);
        setPanel(null);
      }
    };
    const onOut = () =>
      setTimeout(() => {
        const a = document.activeElement;
        if (root.current?.contains(a)) return;
        if (!fixable(a)) {
          setTarget(null);
          setPanel(null);
        }
      }, 150);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  useEffect(() => {
    place();
    if (!target) return;
    const upd = () => requestAnimationFrame(place);
    window.addEventListener("scroll", upd, true);
    window.addEventListener("resize", upd);
    target.addEventListener("input", upd);
    const t = setInterval(place, 500); // modais que abrem/animam
    return () => {
      window.removeEventListener("scroll", upd, true);
      window.removeEventListener("resize", upd);
      target.removeEventListener("input", upd);
      clearInterval(t);
    };
  }, [target, place, panel]);

  async function run() {
    if (!target) return;
    const text = target.value;
    if (!text.trim()) return setPanel({ kind: "error", text: "Escreva o texto primeiro." });
    setPanel({ kind: "loading" });
    try {
      const matches = await check(text);
      if (target.value !== text) return setPanel(null);
      setPanel(matches.length ? { kind: "list", text, matches, ignored: [] } : { kind: "ok" });
    } catch (e) {
      setPanel({
        kind: "error",
        text: (e as Error).message === "limite" ? "Muitas correções seguidas. Espere um minuto e tente de novo." : "Não foi possível conferir agora. Confira a internet.",
      });
    }
  }

  if (!target || !pos) return null;
  const visible = panel?.kind === "list" ? panel.matches.map((m, i) => ({ m, i })).filter(({ i }) => !panel.ignored.includes(i)) : [];

  return createPortal(
    <div
      ref={root}
      className="fix-root"
      style={{ top: pos.top, left: pos.left, width: Math.max(220, pos.width) }}
      // o campo continua focado: não fecha o teclado nem salva no meio da correção
      onMouseDown={(e) => e.preventDefault()}
    >
      <button type="button" className="fix-btn" onClick={() => void run()}>
        ✓ Corrigir português
      </button>
      {panel && (
        <div className="fix-panel" role="status">
          {panel.kind === "loading" && <span className="card-sub">Conferindo o português…</span>}
          {panel.kind === "ok" && <span className="fix-ok">✓ Nenhum erro encontrado.</span>}
          {panel.kind === "error" && <span className="card-sub">{panel.text}</span>}
          {panel.kind === "list" && (
            <>
              <div className="fix-head">
                <b>
                  {visible.length} sugest{visible.length > 1 ? "ões" : "ão"}
                </b>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => {
                    apply(
                      target,
                      visible.map(({ m }) => ({ offset: m.offset, length: m.length, value: m.replacements[0].value })),
                    );
                    setPanel({ kind: "ok" });
                  }}
                >
                  Corrigir tudo
                </button>
              </div>
              {visible.map(({ m, i }) => (
                <div key={i} className="fix-item">
                  <span>
                    <s>{panel.text.substr(m.offset, m.length)}</s> →{" "}
                    {m.replacements.slice(0, 3).map((r, k) => (
                      <button
                        key={k}
                        type="button"
                        className="fix-sug"
                        onClick={() => {
                          apply(target, [{ offset: m.offset, length: m.length, value: r.value }]);
                          void run();
                        }}
                      >
                        {r.value || "(apagar)"}
                      </button>
                    ))}
                  </span>
                  <small className="card-sub">{m.message}</small>
                  <button
                    type="button"
                    className="link fix-ign"
                    onClick={() => {
                      const ignored = [...panel.ignored, i];
                      setPanel(ignored.length >= panel.matches.length ? null : { ...panel, ignored });
                    }}
                  >
                    Ignorar
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
