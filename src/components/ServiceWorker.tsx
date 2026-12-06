"use client";

import { useEffect } from "react";
import { asset } from "@/lib/paths";

/** Registra o service worker (só em produção) e aplica versões novas sozinho. */
export function ServiceWorker() {
  // Pede ao navegador para não apagar os dados do NORTE quando faltar espaço no celular.
  useEffect(() => {
    try {
      void navigator.storage?.persisted?.().then((ok) => (ok ? undefined : navigator.storage.persist?.())).catch(() => {});
    } catch {}
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let reloaded = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    const onChange = () => {
      // Só recarrega quando uma versão nova assume (não na primeira instalação),
      // e nunca com uma janela aberta (ex.: no meio de um lançamento): espera fechar.
      if (reloaded || !hadController) return;
      reloaded = true;
      const tryReload = () => {
        if (document.querySelector(".modal") || document.activeElement?.matches("input, textarea, select")) setTimeout(tryReload, 2000);
        else window.location.reload();
      };
      tryReload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    navigator.serviceWorker
      .register(asset("/sw.js"), { updateViaCache: "none", scope: asset("/") })
      .then((reg) => {
        const check = () => document.visibilityState === "visible" && reg.update().catch(() => {});
        document.addEventListener("visibilitychange", check);
        // Aba que fica sempre aberta (computador): procura versão nova a cada 5 minutos.
        setInterval(() => void reg.update().catch(() => {}), 5 * 60_000);
      })
      .catch(() => {});
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);
  return null;
}
