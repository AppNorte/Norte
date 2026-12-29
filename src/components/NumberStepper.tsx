"use client";
import { useState } from "react";

/**
 * Campo de número com botões − e +. Deixa apagar e digitar livremente;
 * só corrige para o mínimo/máximo quando você sai do campo.
 */
export function NumberStepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const shown = focused ? text : String(value);
  return (
    <div className="field">
      <span>{label}</span>
      <div className="stepper">
        <button type="button" className="step-btn" aria-label={`Diminuir ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(clamp(value - 1))}>
          −
        </button>
        <input
          className="input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={label}
          value={shown}
          onFocus={(e) => {
            setFocused(true);
            setText(String(value));
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, "").slice(0, 3);
            setText(t);
            const n = Number(t);
            if (t && n >= min && n <= max) onChange(n);
          }}
          onBlur={() => {
            setFocused(false);
            const n = Number(text);
            onChange(text ? clamp(n) : value);
          }}
        />
        <button type="button" className="step-btn" aria-label={`Aumentar ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(clamp(value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}
