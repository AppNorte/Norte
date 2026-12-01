// Junta versões do estado sem perder dados.
// - threeWayMerge(base, local, remote): o que cada aparelho mudou desde a última sincronização (base)
//   é aplicado; itens de listas são casados pelo "id" (ou "date"/"month"), então adições e exclusões
//   dos dois lados sobrevivem. Se os dois mudaram o mesmo campo, vale o deste aparelho.
// - unionMerge(current, extra): recuperação — traz de "extra" o que falta em "current", sem apagar nada.

type Json = unknown;

const isObj = (v: Json): v is Record<string, Json> => typeof v === "object" && v !== null && !Array.isArray(v);
const same = (a: Json, b: Json) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Chave de identidade de um item de lista (ou null se a lista não tiver chaves únicas). */
function keyOf(item: Json): string | null {
  if (!isObj(item)) return null;
  for (const k of ["id", "date", "month", "key", "endpoint"]) if (typeof item[k] === "string" || typeof item[k] === "number") return `${k}:${item[k]}`;
  return null;
}

function keyedList(list: Json[]): Map<string, Json> | null {
  const m = new Map<string, Json>();
  for (const it of list) {
    const k = keyOf(it);
    if (!k || m.has(k)) return null;
    m.set(k, it);
  }
  return m;
}

export function threeWayMerge(base: Json, local: Json, remote: Json): Json {
  if (same(local, remote)) return local;
  if (base !== undefined && same(local, base)) return remote;
  if (base !== undefined && same(remote, base)) return local;

  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out: Record<string, Json> = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const inL = k in local;
      const inR = k in remote;
      if (inL && inR) out[k] = threeWayMerge(b[k], local[k], remote[k]);
      else if (inL) {
        // só aqui: novo deste lado, ou apagado do outro (respeita se não foi mexido aqui)
        if (!(k in b) || !same(b[k], local[k])) out[k] = local[k];
      } else if (!(k in b) || !same(b[k], remote[k])) out[k] = remote[k];
    }
    return out;
  }

  if (Array.isArray(local) && Array.isArray(remote)) {
    const lm = keyedList(local);
    const rm = keyedList(remote);
    const bm = Array.isArray(base) ? keyedList(base) : new Map<string, Json>();
    if (lm && rm && bm) {
      const out: Json[] = [];
      const seen = new Set<string>();
      const take = (k: string) => {
        if (seen.has(k)) return;
        seen.add(k);
        const l = lm.get(k);
        const r = rm.get(k);
        const b = bm.get(k);
        if (l !== undefined && r !== undefined) out.push(threeWayMerge(b, l, r));
        else if (l !== undefined) {
          if (b === undefined || !same(b, l)) out.push(l); // novo aqui, ou mexido aqui depois de apagado lá
        } else if (r !== undefined) {
          if (b === undefined || !same(b, r)) out.push(r);
        }
      };
      for (const k of lm.keys()) take(k);
      for (const k of rm.keys()) take(k);
      return out;
    }
    return local; // listas sem chave (ex.: textos): vale a deste aparelho
  }
  return local;
}

/** Recuperação: tudo que está em "current" fica; o que só existe em "extra" volta. */
export function unionMerge(current: Json, extra: Json): Json {
  if (extra === undefined) return current;
  if (current === undefined) return extra;
  if (isObj(current) && isObj(extra)) {
    const out: Record<string, Json> = { ...current };
    for (const k of Object.keys(extra)) out[k] = k in current ? unionMerge(current[k], extra[k]) : extra[k];
    return out;
  }
  if (Array.isArray(current) && Array.isArray(extra)) {
    const cm = keyedList(current);
    const em = keyedList(extra);
    if (cm && em) {
      const out = current.map((it) => {
        const k = keyOf(it)!;
        return em.has(k) ? unionMerge(it, em.get(k)) : it;
      });
      for (const [k, it] of em) if (!cm.has(k)) out.push(it);
      return out;
    }
    return current;
  }
  return current;
}

/** Quantidades para mostrar numa cópia (sem abrir o conteúdo). */
export function stateCounts(s: Json) {
  const g = (path: string[]) => {
    let v: Json = s;
    for (const p of path) v = isObj(v) ? v[p] : undefined;
    return Array.isArray(v) ? v.length : 0;
  };
  return {
    lancamentos: g(["finance", "transactions"]),
    contas: g(["finance", "accounts"]),
    cartoes: g(["finance", "cards"]),
    cultos: g(["life", "services"]),
    leituras: g(["life", "bibleLogs"]),
    exercicios: g(["life", "exercises"]),
    familia: g(["life", "familyTime"]),
  };
}
