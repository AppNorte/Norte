"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppState } from "@/lib/types";
import { getSupabase, supabaseConfigured } from "@/lib/supabase";
import { migrate } from "./migrate";
import { threeWayMerge, unionMerge } from "./merge";
import { useStore } from "./StoreProvider";

export const syncConfigured = supabaseConfigured;

type Status = "off" | "idle" | "syncing" | "error";

interface SyncValue {
  user: { id: string; email: string } | null;
  status: Status;
  lastSync: number | null;
  error: string | null;
  /** Resultado da primeira conciliação após o login: "remote" = baixou da nuvem. */
  lastReconcile: "remote" | "local" | "empty" | null;
  syncNow: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Chegou pelo link de "esqueci minha senha": mostrar o campo de nova senha. */
  recovery: boolean;
  endRecovery: () => void;
  /** Aumenta quando chegam alterações de outro aparelho (para avisar na tela). */
  remoteTick: number;
}

const Ctx = createContext<SyncValue>({
  user: null,
  status: "off",
  lastSync: null,
  error: null,
  lastReconcile: null,
  syncNow: async () => {},
  signOut: async () => {},
  recovery: false,
  endRecovery: () => {},
  remoteTick: 0,
});

const MARK = "norte:sync-user"; // usuário já conciliado neste aparelho
const BASE = "norte:sync-base"; // última versão igual à nuvem (para juntar alterações dos dois lados)
const SNAPSHOTS = "norte:snapshots"; // cópias automáticas deste aparelho antes de trocar os dados
/** Versão do formato de sincronização. Aparelho com versão mais velha que a da nuvem não grava: atualiza o app. */
const SYNC_VERSION = 3;
type Versioned = AppState & { syncVersion?: number };

function ls(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface Snapshot {
  at: number;
  reason: string;
  state: AppState;
}

export function readSnapshots(): Snapshot[] {
  try {
    return JSON.parse(ls()?.getItem(SNAPSHOTS) || "[]");
  } catch {
    return [];
  }
}

/** Guarda uma cópia do estado deste aparelho (as 5 mais recentes). */
export function saveSnapshot(state: AppState | null, reason: string) {
  const store = ls();
  if (!store || !state) return;
  let list = [{ at: Date.now(), reason, state }, ...readSnapshots()].slice(0, 5);
  while (list.length) {
    try {
      store.setItem(SNAPSHOTS, JSON.stringify(list));
      return;
    } catch {
      list = list.slice(0, -1); // sem espaço: descarta a mais antiga
    }
  }
}

function readBase(): AppState | null {
  try {
    return JSON.parse(ls()?.getItem(BASE) || "null");
  } catch {
    return null;
  }
}

function writeBase(s: AppState) {
  try {
    ls()?.setItem(BASE, JSON.stringify(s));
  } catch {}
}

const sameData = (a: AppState, b: AppState) => JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

/**
 * Sincroniza o estado (JSONB) com a tabela app_state do Supabase SEM perder dados:
 * - no primeiro login em um aparelho, a nuvem vence (a cópia local é guardada);
 * - depois, antes de enviar, busca a nuvem; se outro aparelho mudou algo desde a última sincronização,
 *   junta as duas versões (adições e exclusões dos dois lados) e envia o resultado;
 * - antes de trocar os dados deste aparelho, guarda uma cópia automática (Recuperar dados).
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { state, hydrated, replace } = useStore();
  const [user, setUser] = useState<SyncValue["user"]>(null);
  const [status, setStatus] = useState<Status>(supabaseConfigured ? "idle" : "off");
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastReconcile, setLastReconcile] = useState<SyncValue["lastReconcile"]>(null);
  const [recovery, setRecovery] = useState(false);
  const [remoteTick, setRemoteTick] = useState(0);
  const outdated = useRef(false);
  const synced = useRef<number | null>(null); // updatedAt da última versão igual à nuvem
  const stateRef = useRef(state);
  const reconciled = useRef<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Sessão
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
    });
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const pull = useCallback(async (uid: string): Promise<AppState | null | undefined> => {
    const sb = getSupabase();
    if (!sb) return undefined;
    const { data, error: e } = await sb.from("app_state").select("data, updated_at").eq("user_id", uid).maybeSingle();
    if (e) {
      setStatus("error");
      setError(e.message);
      return undefined;
    }
    if (data && Number((data.data as Versioned)?.syncVersion ?? 0) > SYNC_VERSION) {
      // A nuvem foi gravada por uma versão mais nova do app: este aparelho não grava e se atualiza.
      if (!outdated.current) {
        outdated.current = true;
        setStatus("error");
        setError("Há uma versão nova do NORTE. Atualizando…");
        setTimeout(() => window.location.reload(), 800);
      }
      return undefined;
    }
    return data ? migrate(data.data) : null;
  }, []);

  /** Adota a versão da nuvem neste aparelho (guardando antes uma cópia do que havia aqui). */
  const adopt = useCallback(
    (remote: AppState, reason: string) => {
      const local = stateRef.current;
      if (local && !sameData(local, remote)) {
        saveSnapshot(local, reason);
        if (reason === "atualizado pela nuvem") setRemoteTick((n) => n + 1);
      }
      synced.current = remote.updatedAt;
      writeBase(remote);
      replace(remote);
      setLastSync(Date.now());
      setError(null);
      setStatus("idle");
    },
    [replace],
  );

  /** Envia o estado local; se a nuvem mudou desde a última sincronização, junta antes. */
  const push = useCallback(
    async (s: AppState, uid: string) => {
      const sb = getSupabase();
      if (!sb || busy.current || outdated.current) return;
      busy.current = true;
      setStatus("syncing");
      try {
        const remote = await pull(uid);
        if (remote === undefined) return;
        const base = readBase();
        let toSave = s;
        if (remote && !sameData(remote, s) && (!base || remote.updatedAt !== base.updatedAt)) {
          // Outro aparelho mudou a nuvem: junta (sem base, por segurança, só soma — nada se perde).
          const merged = (base ? threeWayMerge(base, s, remote) : unionMerge(s, remote)) as AppState;
          merged.updatedAt = Math.max(Date.now(), s.updatedAt + 1, remote.updatedAt + 1);
          saveSnapshot(s, "antes de juntar com outro aparelho");
          synced.current = merged.updatedAt;
          replace(merged);
          toSave = merged;
          setRemoteTick((n) => n + 1);
        }
        const payload: Versioned = { ...toSave, syncVersion: SYNC_VERSION };
        const { error: e } = await sb.from("app_state").upsert({ user_id: uid, data: payload, updated_at: new Date(toSave.updatedAt || Date.now()).toISOString() });
        if (e) {
          setStatus("error");
          setError(e.message);
          return;
        }
        synced.current = toSave.updatedAt;
        writeBase(toSave);
        setLastSync(Date.now());
        setError(null);
        setStatus("idle");
      } finally {
        busy.current = false;
      }
    },
    [pull, replace],
  );

  const reconcile = useCallback(
    async (uid: string) => {
      setStatus("syncing");
      const remote = await pull(uid);
      if (remote === undefined) return;
      const local = stateRef.current;
      const store = ls();
      const firstTimeHere = store?.getItem(MARK) !== uid;
      const base = readBase();
      if (!remote) {
        if (local) await push(local, uid);
        setLastReconcile(local ? "local" : "empty");
      } else if (!local || firstTimeHere) {
        adopt(remote, "primeiro login neste aparelho");
        setLastReconcile("remote");
      } else {
        const localChanged = !base || local.updatedAt !== base.updatedAt;
        const remoteChanged = !base || remote.updatedAt !== base.updatedAt;
        if (sameData(local, remote)) {
          synced.current = local.updatedAt;
          writeBase(local);
          setLastSync(Date.now());
          setStatus("idle");
          setLastReconcile("local");
        } else if (remoteChanged && !localChanged) {
          adopt(remote, "atualizado pela nuvem");
          setLastReconcile("remote");
        } else {
          await push(local, uid); // junta se a nuvem também mudou
          setLastReconcile("local");
        }
      }
      store?.setItem(MARK, uid);
    },
    [pull, push, adopt],
  );

  // Concilia ao entrar
  useEffect(() => {
    if (!hydrated || !user || reconciled.current === user.id) return;
    reconciled.current = user.id;
    void reconcile(user.id);
  }, [hydrated, user, reconcile]);

  // Envia alterações (com espera curta para juntar várias)
  useEffect(() => {
    if (!user || !state || reconciled.current !== user.id) return;
    if (synced.current === state.updatedAt) return;
    const t = setTimeout(() => void push(state, user.id), 1500);
    return () => clearTimeout(t);
  }, [state, user, push]);

  // Ao voltar para o app (ou a cada 2 min com ele aberto), busca novidades de outro aparelho
  useEffect(() => {
    if (!user) return;
    const check = async () => {
      if (document.visibilityState !== "visible" || busy.current || reconciled.current !== user.id) return;
      const local = stateRef.current;
      if (local && synced.current !== local.updatedAt) {
        await push(local, user.id); // há alterações aqui: envia juntando
        return;
      }
      const remote = await pull(user.id);
      const base = readBase();
      if (remote && local && !sameData(remote, local) && (!base || remote.updatedAt !== base.updatedAt)) adopt(remote, "atualizado pela nuvem");
      else if (remote && !local) adopt(remote, "atualizado pela nuvem");
    };
    const onVis = () => void check();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    window.addEventListener("online", onVis);
    const t = setInterval(() => void check(), 30_000);
    // Tempo real: a nuvem avisa na hora quando outro aparelho grava.
    let pending: ReturnType<typeof setTimeout> | null = null;
    const sb = getSupabase();
    const channel = sb
      ?.channel(`app_state:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "app_state", filter: `user_id=eq.${user.id}` }, () => {
        if (pending) clearTimeout(pending);
        pending = setTimeout(() => void check(), 400);
      })
      .subscribe();
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
      window.removeEventListener("online", onVis);
      clearInterval(t);
      if (pending) clearTimeout(pending);
      if (channel) void sb?.removeChannel(channel);
    };
  }, [user, pull, push, adopt]);

  const syncNow = useCallback(async () => {
    if (!user) return;
    const local = stateRef.current;
    if (local && synced.current !== local.updatedAt) await push(local, user.id);
    else await reconcile(user.id);
  }, [user, push, reconcile]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const local = stateRef.current;
    if (user && local && synced.current !== local.updatedAt) await push(local, user.id);
    await sb.auth.signOut();
    ls()?.removeItem(MARK);
    reconciled.current = null;
    synced.current = null;
    setLastReconcile(null);
  }, [user, push]);

  const endRecovery = useCallback(() => setRecovery(false), []);
  const value = useMemo(
    () => ({ user, status, lastSync, error, lastReconcile, syncNow, signOut, recovery, endRecovery, remoteTick }),
    [user, status, lastSync, error, lastReconcile, syncNow, signOut, recovery, endRecovery, remoteTick],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSync() {
  return useContext(Ctx);
}
