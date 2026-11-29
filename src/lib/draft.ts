"use client";
// Rascunhos automáticos (por aparelho): o que você está escrevendo fica guardado até salvar ou descartar.
import { useEffect, useRef, useState } from "react";

const PREFIX = "norte:draft:";

export interface Draft<T> {
  value: T;
  savedAt: number;
}

export function readDraft<T>(key: string): Draft<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as Draft<T>) : null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {}
}

/**
 * Guarda `value` como rascunho meio segundo depois da última mudança.
 * Só guarda quando difere do `original` (o que já está salvo); se voltar a ficar igual, apaga o rascunho.
 * Devolve o horário do último rascunho guardado (ou null).
 */
export function useAutoDraft<T>(key: string, value: T, original: T): number | null {
  const [savedAt, setSavedAt] = useState<number | null>(() => readDraft<T>(key)?.savedAt ?? null);
  const first = useRef(true);
  const json = JSON.stringify(value);
  const base = JSON.stringify(original);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      try {
        if (json === base) {
          localStorage.removeItem(PREFIX + key);
          setSavedAt(null);
        } else {
          const at = Date.now();
          localStorage.setItem(PREFIX + key, JSON.stringify({ value: JSON.parse(json), savedAt: at }));
          setSavedAt(at);
        }
      } catch {}
    }, 500);
    return () => clearTimeout(t);
  }, [key, json, base]);
  return savedAt;
}

export const draftTime = (at: number) => new Date(at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
