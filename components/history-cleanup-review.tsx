"use client";

import { useState } from "react";
import { Check, LoaderCircle, ScanSearch, Sparkles, X } from "lucide-react";
import { getHistoryCleanupSuggestions, updateItem } from "@/lib/api";
import { categories, categoryLabels, type HistoryCleanupResponse, type HistoryCleanupSuggestion, type ShoppingItem } from "@/lib/types";
import { useApp } from "@/components/app-providers";

export function HistoryCleanupReview({ onApplied }: { onApplied: (items: ShoppingItem[]) => void }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<HistoryCleanupResponse | null>(null);
  const [suggestions, setSuggestions] = useState<HistoryCleanupSuggestion[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  async function review() {
    setOpen(true);
    setLoading(true);
    try {
      const response = await getHistoryCleanupSuggestions();
      setResult(response);
      setSuggestions(response.suggestions);
      setSelected(new Set(response.suggestions.map((entry) => entry.item_id)));
    } catch (error) { toast(error instanceof Error ? error.message : "No se pudo revisar el historial", "error"); }
    finally { setLoading(false); }
  }

  function updateSuggestion(itemId: string, changes: Partial<HistoryCleanupSuggestion["proposed"]>) {
    setSuggestions((current) => current.map((entry) => entry.item_id === itemId ? { ...entry, proposed: { ...entry.proposed, ...changes } } : entry));
  }

  async function apply() {
    const chosen = suggestions.filter((entry) => selected.has(entry.item_id));
    if (!chosen.length || saving) return;
    setSaving(true);
    try {
      const outcomes = await Promise.allSettled(chosen.map((entry) => updateItem(entry.item_id, entry.proposed)));
      const updated = outcomes.flatMap((outcome) => outcome.status === "fulfilled" ? [outcome.value] : []);
      onApplied(updated);
      const updatedIds = new Set(updated.map((item) => item.id));
      setSuggestions((current) => current.filter((entry) => !updatedIds.has(entry.item_id)));
      setSelected((current) => new Set([...current].filter((id) => !updatedIds.has(id))));
      if (updated.length) toast(updated.length === 1 ? "Corrección aplicada" : `${updated.length} correcciones aplicadas`, "success");
      if (outcomes.some((outcome) => outcome.status === "rejected")) toast("Algunas correcciones no se aplicaron; siguen seleccionadas para reintentar.", "error");
    } catch { toast("No pude aplicar todas las correcciones. El historial conserva los cambios ya confirmados.", "error"); }
    finally { setSaving(false); }
  }

  return <section className="mt-4 rounded-2xl border border-app-border bg-app-surface p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-app-success/10 text-app-success"><ScanSearch size={18} /></span><div><h2 className="text-sm font-bold text-app-text">Calidad de tus datos</h2><p className="mt-1 text-xs leading-5 text-app-text-muted">Detecta nombres, unidades o categorías dudosas. Tú revisas y confirmas cada cambio.</p></div></div><button type="button" onClick={() => result ? setOpen((value) => !value) : void review()} disabled={loading} className="min-h-10 shrink-0 rounded-xl border border-app-border px-3 py-2 text-xs font-bold text-app-primary disabled:opacity-60">{loading ? <LoaderCircle className="animate-spin" size={16} /> : result ? open ? "Cerrar" : "Ver" : "Revisar"}</button></div>
    {open && <div className="mt-4 border-t border-app-border pt-4">{loading ? <p className="py-4 text-center text-sm text-app-text-muted">Revisando sin modificar nada…</p> : !suggestions.length ? <div className="rounded-xl bg-app-bg px-3 py-4 text-sm text-app-text"><p className="font-semibold">No encontré correcciones de alta confianza.</p><p className="mt-1 text-xs text-app-text-muted">{result?.message ?? "Tus datos actuales se ven consistentes."}</p></div> : <>{result?.message && <p className="mb-3 rounded-xl bg-app-warning/10 px-3 py-2 text-xs leading-5 text-app-text">{result.message}</p>}<div className="space-y-3">{suggestions.map((entry) => {
      const checked = selected.has(entry.item_id);
      return <article key={entry.item_id} className="rounded-xl border border-app-border bg-app-bg p-3"><div className="flex items-start gap-3"><button type="button" onClick={() => setSelected((current) => { const next = new Set(current); if (checked) next.delete(entry.item_id); else next.add(entry.item_id); return next; })} className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${checked ? "border-app-primary bg-app-primary text-app-on-strong" : "border-app-border"}`} aria-label={checked ? "Omitir corrección" : "Elegir corrección"}>{checked && <Check size={14} />}</button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-xs"><span className="line-through text-app-text-muted">{entry.current.name}</span><span aria-hidden>→</span><input value={entry.proposed.name} onChange={(event) => updateSuggestion(entry.item_id, { name: event.target.value })} className="min-w-0 flex-1 rounded-lg border border-app-border bg-app-surface px-2 py-1 font-bold text-app-text outline-none focus:border-app-primary" aria-label="Nombre corregido" /></div><p className="mt-2 text-[11px] leading-5 text-app-text-muted">{entry.reason} · {Math.round(entry.confidence * 100)}% de confianza</p><div className="mt-2 grid grid-cols-3 gap-2"><input value={entry.proposed.quantity ?? ""} onChange={(event) => updateSuggestion(entry.item_id, { quantity: event.target.value || null })} className="min-w-0 rounded-lg border border-app-border bg-app-surface px-2 py-1 text-xs text-app-text" aria-label="Cantidad corregida" /><input value={entry.proposed.unit} onChange={(event) => updateSuggestion(entry.item_id, { unit: event.target.value })} className="min-w-0 rounded-lg border border-app-border bg-app-surface px-2 py-1 text-xs text-app-text" aria-label="Unidad corregida" /><select value={entry.proposed.category} onChange={(event) => updateSuggestion(entry.item_id, { category: event.target.value as HistoryCleanupSuggestion["proposed"]["category"] })} className="min-w-0 rounded-lg border border-app-border bg-app-surface px-2 py-1 text-xs text-app-text" aria-label="Categoría corregida">{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></div></div><button type="button" onClick={() => { setSuggestions((current) => current.filter((item) => item.item_id !== entry.item_id)); setSelected((current) => { const next = new Set(current); next.delete(entry.item_id); return next; }); }} className="text-app-text-muted" aria-label="Descartar sugerencia"><X size={16} /></button></div></article>;
    })}</div><button type="button" onClick={() => void apply()} disabled={!selected.size || saving} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong px-4 py-2 text-sm font-bold text-app-on-strong disabled:opacity-50">{saving ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />} Aplicar {selected.size} {selected.size === 1 ? "corrección" : "correcciones"}</button></>}{result && <p className="mt-3 text-[10px] text-app-text-muted">{result.used_ai ? "Revisión con IA" : "Revisión local segura"} · {result.analyzed_items} compras analizadas · nada se cambia sin confirmar.</p>}</div>}
  </section>;
}
