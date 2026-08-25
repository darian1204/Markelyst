"use client";

import { useState } from "react";
import { BrainCircuit, Check, ChevronDown, LoaderCircle, Plus, SlidersHorizontal, X } from "lucide-react";
import { addItem, getReplenishmentSuggestions, updateReplenishmentPreference } from "@/lib/api";
import type { ReplenishmentResponse, ReplenishmentSuggestion } from "@/lib/types";
import { useApp } from "@/components/app-providers";

type Props = {
  listId: string;
  onItemsAdded: () => Promise<void>;
};

export function ReplenishmentPlanner({ listId, onItemsAdded }: Props) {
  const { toast } = useApp();
  const [result, setResult] = useState<ReplenishmentResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, ReplenishmentSuggestion>>({});
  const [editingFrequency, setEditingFrequency] = useState<string | null>(null);

  async function prepare() {
    setOpen(true);
    setLoading(true);
    try {
      const response = await getReplenishmentSuggestions(listId);
      setResult(response);
      setDrafts(Object.fromEntries(response.suggestions.map((suggestion) => [suggestion.normalized_name, suggestion])));
      setSelected(new Set(response.suggestions.map((suggestion) => suggestion.normalized_name)));
    } catch (error) {
      toast(error instanceof Error ? error.message : "No pude preparar el mandado", "error");
    } finally {
      setLoading(false);
    }
  }

  function removeSuggestion(normalizedName: string) {
    setResult((current) => current ? { ...current, suggestions: current.suggestions.filter((entry) => entry.normalized_name !== normalizedName) } : current);
    setSelected((current) => { const next = new Set(current); next.delete(normalizedName); return next; });
  }

  async function preference(action: "disable" | "snooze", suggestion: ReplenishmentSuggestion) {
    try {
      await updateReplenishmentPreference(action, suggestion.name);
      removeSuggestion(suggestion.normalized_name);
      toast(action === "disable" ? `Ya no sugeriré ${suggestion.name}` : `${suggestion.name} se pospuso una semana`, "success");
    } catch { toast("No se pudo guardar esa preferencia", "error"); }
  }

  async function saveFrequency(suggestion: ReplenishmentSuggestion, value: string) {
    const days = Number(value);
    if (!Number.isInteger(days) || days < 2 || days > 365) { toast("Usa una frecuencia entre 2 y 365 días", "error"); return; }
    try {
      await updateReplenishmentPreference("interval", suggestion.name, days);
      setDrafts((current) => ({ ...current, [suggestion.normalized_name]: { ...(current[suggestion.normalized_name] ?? suggestion), typical_interval_days: days, reason: `Frecuencia ajustada por tu casa: cada ${days} días.` } }));
      setEditingFrequency(null);
      toast("Frecuencia actualizada", "success");
    } catch { toast("No se pudo guardar la frecuencia", "error"); }
  }

  async function addSelected() {
    const chosen = [...selected].flatMap((key) => drafts[key] ? [drafts[key] as ReplenishmentSuggestion] : []);
    if (!chosen.length || saving) return;
    setSaving(true);
    try {
      const outcomes = await Promise.allSettled(chosen.map(({ name, quantity, unit, category, note }) => addItem(listId, { name, quantity, unit, category, note })));
      await onItemsAdded();
      const addedKeys = new Set(chosen.flatMap((entry, index) => outcomes[index]?.status === "fulfilled" ? [entry.normalized_name] : []));
      setResult((current) => current ? { ...current, suggestions: current.suggestions.filter((entry) => !addedKeys.has(entry.normalized_name)) } : current);
      setSelected((current) => new Set([...current].filter((key) => !addedKeys.has(key))));
      if (addedKeys.size) toast(addedKeys.size === 1 ? "Sugerencia agregada al mandado" : `${addedKeys.size} sugerencias agregadas al mandado`, "success");
      if (outcomes.some((outcome) => outcome.status === "rejected")) toast("Algunas sugerencias no se agregaron; siguen seleccionadas para reintentar.", "error");
    } catch { toast("No pude agregar todas las sugerencias. Revisa tu lista antes de reintentar.", "error"); }
    finally { setSaving(false); }
  }

  return <section className="mb-5 overflow-hidden rounded-2xl border border-app-primary/25 bg-app-primary/5 shadow-sm" aria-label="Reposición inteligente">
    <button type="button" onClick={() => result ? setOpen((value) => !value) : void prepare()} className="flex w-full items-center justify-between gap-3 p-4 text-left sm:p-5" aria-expanded={open}>
      <span className="flex min-w-0 items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-primary-strong text-app-on-strong"><BrainCircuit size={20} /></span><span><strong className="block font-serif text-xl text-app-text">Preparar mi mandado</strong><span className="mt-0.5 block text-xs leading-5 text-app-text-muted">Recuerda lo que suele faltar y te explica por qué. Nada se agrega sin tu aprobación.</span></span></span>
      {loading ? <LoaderCircle className="shrink-0 animate-spin text-app-primary" size={20} /> : result ? <ChevronDown className={`shrink-0 text-app-primary transition-transform ${open ? "rotate-180" : ""}`} size={20} /> : <Plus className="shrink-0 text-app-primary" size={20} />}
    </button>

    {open && <div className="border-t border-app-primary/15 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
      {loading ? <p className="py-5 text-center text-sm text-app-text-muted">Revisando patrones reales de tu casa…</p> : !result?.suggestions.length ? <div className="py-3"><p className="text-sm font-semibold text-app-text">{result?.message ?? "Todavía no hay sugerencias con suficiente evidencia."}</p><p className="mt-1 text-xs leading-5 text-app-text-muted">Markelyst necesita al menos dos compras del mismo producto en fechas distintas. Prefiere no adivinar.</p></div> : <>
        <div className="space-y-3">{result.suggestions.map((suggestion) => {
          const draft = drafts[suggestion.normalized_name] ?? suggestion;
          const checked = selected.has(suggestion.normalized_name);
          return <article key={suggestion.normalized_name} className={`rounded-xl border p-3 transition ${checked ? "border-app-primary/35 bg-app-surface" : "border-app-border bg-app-bg opacity-70"}`}>
            <div className="flex items-start gap-3"><button type="button" onClick={() => setSelected((current) => { const next = new Set(current); if (checked) next.delete(suggestion.normalized_name); else next.add(suggestion.normalized_name); return next; })} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${checked ? "border-app-primary bg-app-primary text-app-on-strong" : "border-app-border"}`} aria-label={checked ? `Quitar ${suggestion.name}` : `Elegir ${suggestion.name}`}>{checked && <Check size={14} />}</button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-app-text">{suggestion.name}</h3><span className="rounded-full bg-app-primary/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-app-primary">Confianza {suggestion.confidence === "high" ? "alta" : "media"}</span></div><p className="mt-1 text-xs leading-5 text-app-text-muted">{draft.reason}</p><div className="mt-2 flex flex-wrap items-center gap-2"><label className="text-[11px] font-semibold text-app-text-muted">Cantidad <input value={draft.quantity ?? ""} onChange={(event) => setDrafts((current) => ({ ...current, [suggestion.normalized_name]: { ...draft, quantity: event.target.value } }))} className="ml-1 w-14 rounded-lg border border-app-border bg-app-bg px-2 py-1 text-app-text outline-none focus:border-app-primary" /></label><label className="text-[11px] font-semibold text-app-text-muted">Unidad <input value={draft.unit} onChange={(event) => setDrafts((current) => ({ ...current, [suggestion.normalized_name]: { ...draft, unit: event.target.value } }))} className="ml-1 w-20 rounded-lg border border-app-border bg-app-bg px-2 py-1 text-app-text outline-none focus:border-app-primary" /></label></div></div></div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-t border-app-border pt-2 text-[11px] font-bold"><button type="button" onClick={() => void preference("snooze", suggestion)} className="text-app-text-muted hover:text-app-primary">Ahora no</button><button type="button" onClick={() => void preference("disable", suggestion)} className="text-app-accent hover:underline">No sugerir</button><button type="button" onClick={() => setEditingFrequency(editingFrequency === suggestion.normalized_name ? null : suggestion.normalized_name)} className="inline-flex items-center gap-1 text-app-primary"><SlidersHorizontal size={12} /> Frecuencia</button>{editingFrequency === suggestion.normalized_name && <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void saveFrequency(suggestion, String(data.get("days") ?? "")); }} className="flex items-center gap-1"><input name="days" defaultValue={draft.typical_interval_days} inputMode="numeric" className="w-14 rounded border border-app-border bg-app-bg px-2 py-1 text-app-text" aria-label={`Frecuencia en días para ${suggestion.name}`} /><span className="text-app-text-muted">días</span><button className="text-app-primary" aria-label="Guardar frecuencia"><Check size={13} /></button><button type="button" onClick={() => setEditingFrequency(null)} className="text-app-text-muted" aria-label="Cancelar"><X size={13} /></button></form>}</div>
          </article>;
        })}</div>
        <button type="button" onClick={() => void addSelected()} disabled={!selected.size || saving} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong disabled:opacity-50">{saving ? <LoaderCircle className="animate-spin" size={18} /> : <Plus size={18} />} Agregar {selected.size || ""} al mandado</button>
      </>}
      {result && <p className="mt-3 text-[10px] leading-4 text-app-text-muted">Analicé {result.analyzed_purchases} compras. Puedes corregir cantidad, posponer o desactivar cada sugerencia.</p>}
    </div>}
  </section>;
}
