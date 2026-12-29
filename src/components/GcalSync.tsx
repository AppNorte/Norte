"use client";
// Envia o NORTE para o Google Agenda sozinho, 4 s depois de cada mudança (e uma vez por dia), quando ligado.
import { useEffect, useRef } from "react";
import { syncGcal } from "@/lib/gcal";
import type { FeedState } from "@/lib/norteEvents";
import { useStore } from "@/store/StoreProvider";

export function GcalSync() {
  const { state: s } = useStore();
  const cfg = s?.calendar?.gcal;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!cfg?.url || !s) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void syncGcal(cfg, s as unknown as FeedState), 4000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [s, cfg]);

  return null;
}
