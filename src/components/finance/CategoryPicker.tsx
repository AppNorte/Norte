"use client";
// Escolha de categoria no lançamento, com criar, editar (nome, ícone, cor) e excluir ali mesmo.
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Field, useToast } from "@/components/ui";
import { CATEGORY_ICONS, CatDot, FinIcon } from "./FinIcon";
import { uid } from "@/lib/id";
import type { AppState, CategoryKind, FinCategory } from "@/lib/types";
import { useAppState } from "@/store/StoreProvider";

export const CATEGORY_COLORS = ["#2e6b57", "#173a5b", "#c8901c", "#8a5a9e", "#c14c4c", "#2f7f8f", "#e07a2f", "#5b8c3a", "#d0568a", "#6a7a8c"];

/** Quantos lançamentos e fixas usam a categoria. */
export function categoryUse(s: AppState, id: string) {
  const f = s.finance;
  return f.transactions.filter((t) => t.categoryId === id || t.splits?.some((x) => x.categoryId === id)).length + f.recurring.filter((r) => r.categoryId === id).length;
}

/** Exclui a categoria; o que a usava fica "Sem categoria" (ou vai para outra, se escolhida). */
export function deleteCategory(d: AppState, id: string, moveTo: string | null = null) {
  const f = d.finance;
  f.categories = f.categories.filter((c) => c.id !== id);
  for (const t of f.transactions) {
    if (t.categoryId === id) t.categoryId = moveTo;
    for (const x of t.splits ?? []) if (x.categoryId === id) x.categoryId = moveTo;
  }
  for (const r of f.recurring) if (r.categoryId === id) r.categoryId = moveTo;
}

type Edit = { id: string | null; name: string; icon: string; color: string };

export function CategoryPicker({ kind, value, onChange }: { kind: CategoryKind; value: string | null; onChange: (id: string | null) => void }) {
  const { s, mutate } = useAppState();
  const toast = useToast();
  const cats = s.finance.categories.filter((c) => c.kind === kind);
  const [editMode, setEditMode] = useState(false);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ cat: FinCategory; moveTo: string } | null>(null);

  const open = (c: FinCategory | null) => {
    setConfirmDel(null);
    setEdit(c ? { id: c.id, name: c.name, icon: c.icon, color: c.color } : { id: null, name: "", icon: "other", color: CATEGORY_COLORS[cats.length % CATEGORY_COLORS.length] });
  };

  function save() {
    if (!edit) return;
    const name = edit.name.trim();
    if (!name) return toast("Dê um nome para a categoria.");
    if (cats.some((c) => c.id !== edit.id && c.name.toLowerCase() === name.toLowerCase())) return toast("Já existe uma categoria com esse nome.");
    if (edit.id) {
      mutate((d) => void Object.assign(d.finance.categories.find((c) => c.id === edit.id)!, { name, icon: edit.icon, color: edit.color }));
      toast("Categoria atualizada.");
    } else {
      const id = uid();
      mutate((d) => void d.finance.categories.push({ id, name, kind, icon: edit.icon, color: edit.color, budget: null }));
      onChange(id);
      toast("Categoria criada.");
    }
    setEdit(null);
  }

  return (
    <Field label="Categoria" group>
      <div className="cat-grid">
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`cat-chip${editMode ? " editing" : ""}`}
            aria-pressed={!editMode && value === c.id}
            aria-label={editMode ? `Editar categoria ${c.name}` : undefined}
            onClick={() => (editMode ? open(c) : onChange(c.id))}
          >
            <CatDot icon={c.icon} color={c.color} size={30} />
            {editMode && <Pencil size={13} className="cat-edit-ico" aria-hidden="true" />}
            <span>{c.name}</span>
          </button>
        ))}
        <button type="button" className="cat-chip cat-new" onClick={() => open(null)}>
          <span className="cat-new-ico">
            <Plus size={18} />
          </span>
          <span>Nova</span>
        </button>
      </div>
      <button
        type="button"
        className="link"
        style={{ marginTop: 6 }}
        onClick={() => {
          setEditMode((v) => !v);
          setEdit(null);
          setConfirmDel(null);
        }}
      >
        {editMode ? "Pronto" : "Editar categorias"}
      </button>
      {editMode && !edit && <p className="card-sub">Toque numa categoria para mudar nome, ícone e cor, ou para excluir.</p>}

      {edit && (
        <div className="cat-editor">
          <b>{edit.id ? "Editar categoria" : kind === "income" ? "Nova categoria de receita" : "Nova categoria de despesa"}</b>
          <label className="field">
            <span>Nome</span>
            <input
              className="input"
              value={edit.name}
              autoFocus
              maxLength={40}
              placeholder="Ex.: Pet, Igreja, Academia"
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  save();
                }
              }}
            />
          </label>
          <div className="chips" role="group" aria-label="Ícone">
            {CATEGORY_ICONS.map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={edit.icon === k} aria-label={`Ícone ${k}`} onClick={() => setEdit({ ...edit, icon: k })}>
                <FinIcon name={k} size={18} />
              </button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Cor">
            {CATEGORY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className="color-dot"
                style={{ background: c }}
                aria-pressed={edit.color === c}
                aria-label={`Cor ${c}`}
                onClick={() => setEdit({ ...edit, color: c })}
              />
            ))}
          </div>
          <div className="btn-row">
            <button type="button" className="btn sm primary" onClick={save}>
              {edit.id ? "Salvar" : "Criar categoria"}
            </button>
            <button type="button" className="btn sm" onClick={() => setEdit(null)}>
              Cancelar
            </button>
            {edit.id && (
              <button
                type="button"
                className="btn sm danger"
                onClick={() => {
                  const cat = cats.find((c) => c.id === edit.id);
                  if (cat) setConfirmDel({ cat, moveTo: "" });
                }}
              >
                <Trash2 size={15} /> Excluir
              </button>
            )}
          </div>
          {confirmDel && (
            <div className="note" role="alert">
              <p style={{ margin: "0 0 8px" }}>
                Excluir <b>{confirmDel.cat.name}</b>?{" "}
                {(() => {
                  const n = categoryUse(s, confirmDel.cat.id);
                  return n ? `${n} lançamento${n > 1 ? "s usam" : " usa"} essa categoria.` : "Nenhum lançamento usa essa categoria.";
                })()}
              </p>
              {categoryUse(s, confirmDel.cat.id) > 0 && (
                <label className="field">
                  <span>Mover esses lançamentos para</span>
                  <select className="input" value={confirmDel.moveTo} onChange={(e) => setConfirmDel({ ...confirmDel, moveTo: e.target.value })}>
                    <option value="">Sem categoria</option>
                    {cats
                      .filter((c) => c.id !== confirmDel.cat.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="btn-row">
                <button
                  type="button"
                  className="btn sm danger"
                  onClick={() => {
                    const { cat, moveTo } = confirmDel;
                    mutate((d) => deleteCategory(d, cat.id, moveTo || null));
                    if (value === cat.id) onChange(moveTo || null);
                    setConfirmDel(null);
                    setEdit(null);
                    toast(`Categoria “${cat.name}” excluída.`);
                  }}
                >
                  Sim, excluir
                </button>
                <button type="button" className="btn sm" onClick={() => setConfirmDel(null)}>
                  Não
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
