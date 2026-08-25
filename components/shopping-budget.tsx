"use client";

import { BarChart3, ExternalLink, LoaderCircle, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import type { ShoppingEstimate } from "@/lib/types";

type Props = {
  estimate: ShoppingEstimate;
  busy: boolean;
  onRefresh: () => void;
};

const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 });

function formatMoney(value: number | null) {
  return value === null ? "—" : money.format(value);
}

export function ShoppingBudget({ estimate, busy, onRefresh }: Props) {
  return <section className="mb-6 rounded-2xl border border-app-primary/20 bg-app-surface p-4 shadow-sm sm:p-5" aria-label="Presupuesto estimado del mandado">
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-primary/10 text-app-primary"><BarChart3 size={20} /></span><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-app-accent">Presupuesto estimado</p><h2 className="mt-1 font-serif text-3xl font-bold tracking-tight text-app-text">{formatMoney(estimate.estimated_total)}</h2><p className="mt-1 text-xs text-app-text-muted">{estimate.priced_items} de {estimate.total_items} productos con precio · actualizado {new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(estimate.created_at))}</p></div></div>
      <button type="button" onClick={onRefresh} disabled={busy} className="flex min-h-10 items-center gap-1.5 rounded-xl border border-app-border px-3 py-2 text-xs font-bold text-app-primary disabled:opacity-50" aria-label="Actualizar precios">{busy ? <LoaderCircle className="animate-spin" size={15} /> : <RefreshCw size={15} />} Actualizar</button>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3"><div className="rounded-xl bg-app-bg px-3 py-2.5"><span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-app-text-muted"><TrendingDown size={13} /> Mínimo</span><strong className="mt-1 block text-sm text-app-text">{formatMoney(estimate.minimum_total)}</strong></div><div className="rounded-xl bg-app-bg px-3 py-2.5"><span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-app-text-muted"><TrendingUp size={13} /> Máximo</span><strong className="mt-1 block text-sm text-app-text">{formatMoney(estimate.maximum_total)}</strong></div><div className="col-span-2 rounded-xl bg-app-primary/10 px-3 py-2.5 sm:col-span-1"><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-app-primary">Estado</span><strong className="mt-1 block text-sm text-app-primary">{estimate.status === "ready" ? "Lista completa" : estimate.status === "partial" ? "Estimación parcial" : "Sin precios"}</strong></div></div>
    {estimate.scenarios && estimate.scenarios.length > 0 && <div className="mt-4"><h3 className="text-xs font-bold uppercase tracking-[0.14em] text-app-text-muted">Planes comparables</h3><div className="mt-2 grid gap-2 sm:grid-cols-3">{estimate.scenarios.map((scenario) => <article key={scenario.id} className={`rounded-xl border p-3 ${scenario.id === "cheapest_split" ? "border-app-success/40 bg-app-success/10" : "border-app-border bg-app-bg"}`}><div className="flex items-baseline justify-between gap-2"><strong className="text-sm text-app-text">{scenario.label}</strong><span className="text-sm font-bold text-app-primary">{formatMoney(scenario.total)}</span></div><p className="mt-1 text-[11px] leading-4 text-app-text-muted">{scenario.description}</p><p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-app-text-muted">{scenario.priced_items}/{scenario.total_items} productos</p></article>)}</div></div>}
    {estimate.message && <p className="mt-3 rounded-xl bg-app-highlight/15 px-3 py-2 text-xs leading-5 text-app-text">{estimate.message}</p>}
    <div className="mt-4 divide-y divide-app-border border-y border-app-border">{estimate.items.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-app-text">{entry.shopping_item?.name ?? "Producto"}</p>{entry.status === "priced" ? <p className="mt-0.5 truncate text-xs text-app-text-muted">{entry.retailer} · {entry.matched_title}{entry.history_average_30d !== null ? ` · promedio 30 días ${formatMoney(entry.history_average_30d)}` : ""}</p> : <p className="mt-0.5 text-xs text-app-accent">{entry.status === "not_found" ? "No encontré un precio confiable" : "No disponible"}</p>}</div><div className="shrink-0 text-right">{entry.status === "priced" && <><strong className="block text-sm text-app-text">{formatMoney(entry.line_total)}</strong>{entry.source_url && <a href={entry.source_url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-app-primary hover:underline">Ver fuente <ExternalLink size={11} /></a>}</>}</div></div>)}</div>
    <p className="mt-3 text-[11px] leading-5 text-app-text-muted">Los precios son una referencia y pueden cambiar por tienda, ciudad, disponibilidad o promoción. Revisa la fuente antes de comprar.</p>
  </section>;
}
