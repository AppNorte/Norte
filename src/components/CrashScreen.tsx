"use client";
import { useEffect } from "react";
import { asset } from "@/lib/paths";
import { reportError } from "@/lib/errorReport";

/** Tela quando algo quebra: os dados continuam salvos; oferece recarregar ou reparar. */
export function CrashScreen({ error, reset }: { error: Error; reset?: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <div style={{ maxWidth: 440, margin: "0 auto", padding: "48px 22px", fontFamily: "system-ui, sans-serif", color: "#132c49" }}>
      <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>O NORTE travou nesta tela</h1>
      <p style={{ margin: "0 0 18px", lineHeight: 1.5 }}>Seus dados continuam salvos neste aparelho e na nuvem. Já registrei o erro para corrigir.</p>
      <button
        type="button"
        onClick={() => (reset ? reset() : location.reload())}
        style={{ width: "100%", padding: 14, borderRadius: 12, border: 0, background: "#0e2a45", color: "#fff", fontSize: 16, marginBottom: 10 }}
      >
        Tentar de novo
      </button>
      <a
        href={asset("/reparar.html")}
        style={{ display: "block", textAlign: "center", padding: 14, borderRadius: 12, border: "1px solid #e5e9ec", color: "#132c49", textDecoration: "none" }}
      >
        Reparar o app
      </a>
      <p style={{ fontSize: 12, opacity: 0.6, marginTop: 18, wordBreak: "break-word" }}>{String(error?.message ?? "")}</p>
    </div>
  );
}
