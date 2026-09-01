"use client";

import { AlertCircle, Check, X } from "lucide-react";
import { categoryLabels, type AiItem, type ItemCategory } from "@/lib/types";
import { DeleteButton } from "@/components/ui/delete-button";

type Props = {
  items: AiItem[];
  needsReview: boolean;
  usedAi: boolean;
  message?: string;
  busy: boolean;
  onChange: (index: number, changes: Partial<AiItem>) => void;
  onRemove: (index: number) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export function AiItemsPreview({ items, needsReview, usedAi, message, busy, onChange, onRemove, onConfirm, onCancel }: Props) {
  return <section className="mt-4 rounded-2xl border border-app-accent/30 bg-app-accent/5 p-4" aria-label="Productos que necesitan revisión">
    <div className="flex items-start justify-between gap-3">
      <div><p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-app-accent"><AlertCircle size={14} /> Solo falta revisar esto</p><p className="mt-1 text-xs text-app-text-muted">{usedAi ? "Interpreté la frase con IA." : "Interpreté la frase localmente."}{needsReview ? " Hay una parte ambigua." : ""}</p></div>
      <button type="button" onClick={onCancel} aria-label="Cancelar interpretación" className="text-app-text-muted hover:text-app-primary"><X size={18} /></button>
    </div>
    {message && <p className="mt-3 rounded-xl bg-app-accent/10 px-3 py-2 text-xs text-app-accent">{message}</p>}
    <div className="mt-3 space-y-2">
      {items.map((item, index) => {
        const needsEditing = item.needs_review || item.confidence < 0.85;
        return <div key={`${item.name}-${index}`} className={`rounded-xl border bg-app-bg p-3 ${needsEditing ? "border-app-accent/40" : "border-app-border"}`}>
          <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-app-text">{item.name} <span className="font-medium text-app-text-muted">· {item.quantity} {item.unit}</span></p><p className="mt-0.5 text-xs text-app-text-muted">{categoryLabels[item.category]}{item.note ? ` · nota: ${item.note}` : ""}</p></div><DeleteButton onConfirm={() => onRemove(index)} className="shrink-0" aria-label={`Eliminar ${item.name || "producto"} de la revisión`} title={`Eliminar ${item.name || "producto"} de la revisión`} /></div>
          {needsEditing && <div className="mt-3 grid grid-cols-2 gap-2"><label className="text-[10px] font-bold uppercase tracking-[0.1em] text-app-text-muted">Producto<input value={item.name} onChange={(event) => onChange(index, { name: event.target.value })} className="mt-1 w-full rounded-lg border border-app-border bg-app-surface px-2.5 py-2 text-sm font-semibold normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-[10px] font-bold uppercase tracking-[0.1em] text-app-text-muted">Nota<input value={item.note} onChange={(event) => onChange(index, { note: event.target.value })} maxLength={160} className="mt-1 w-full rounded-lg border border-app-border bg-app-surface px-2.5 py-2 text-sm normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-[10px] font-bold uppercase tracking-[0.1em] text-app-text-muted">Cantidad<input value={item.quantity} onChange={(event) => onChange(index, { quantity: event.target.value })} className="mt-1 w-full rounded-lg border border-app-border bg-app-surface px-2.5 py-2 text-sm normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-[10px] font-bold uppercase tracking-[0.1em] text-app-text-muted">Unidad<input value={item.unit} onChange={(event) => onChange(index, { unit: event.target.value })} className="mt-1 w-full rounded-lg border border-app-border bg-app-surface px-2.5 py-2 text-sm normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="col-span-2 text-[10px] font-bold uppercase tracking-[0.1em] text-app-text-muted">Categoría<select value={item.category} onChange={(event) => onChange(index, { category: event.target.value as ItemCategory })} className="mt-1 w-full rounded-lg border border-app-border bg-app-surface px-2.5 py-2 text-sm normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="frutas_y_verduras">{categoryLabels.frutas_y_verduras}</option><option value="lacteos">{categoryLabels.lacteos}</option><option value="carnes">{categoryLabels.carnes}</option><option value="despensa">{categoryLabels.despensa}</option><option value="bebidas">{categoryLabels.bebidas}</option><option value="limpieza">{categoryLabels.limpieza}</option><option value="higiene">{categoryLabels.higiene}</option><option value="otros">{categoryLabels.otros}</option></select></label></div>}
        </div>;
      })}
    </div>
    <div className="mt-4 flex gap-2"><button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-app-border px-3 py-3 text-sm font-bold text-app-text-muted">Cancelar</button><button type="button" onClick={onConfirm} disabled={busy || !items.length} className="flex-1 rounded-xl bg-app-primary-strong px-3 py-3 text-sm font-bold text-app-on-strong disabled:opacity-60">{busy ? "Agregando…" : <><Check size={16} className="mr-1 inline" />Agregar</>}</button></div>
  </section>;
}
