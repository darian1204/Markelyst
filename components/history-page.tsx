"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, Copy, Filter, LoaderCircle, PackageOpen, RefreshCw, Sparkles, UserRound } from "lucide-react";
import { getHistory, getHistorySummary, getItems, reuseList } from "@/lib/api";
import { categories, categoryLabels, type HistorySummaryResponse, type Household, type PurchaseHistoryItem, type ShoppingItem, type ShoppingList } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";
import { HistoryCleanupReview } from "@/components/history-cleanup-review";

export function HistoryPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [household, setHousehold] = useState<Household | null>(null);
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [purchases, setPurchases] = useState<PurchaseHistoryItem[]>([]);
  const [items, setItems] = useState<Record<string, ShoppingItem[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copying, setCopying] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [personFilter, setPersonFilter] = useState("all");
  const [summary, setSummary] = useState<HistorySummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const { household: nextHousehold, lists: nextLists, purchases: nextPurchases } = await getHistory();
        if (!nextHousehold) { setSetupRequired(true); return; }
        setHousehold(nextHousehold);
        setLists(nextLists);
        setPurchases(nextPurchases);
      } catch { toast("No se pudo cargar el historial", "error"); } finally { setLoading(false); }
    }
    void load();
  }, [toast]);

  async function toggleDetails(list: ShoppingList) {
    if (expanded === list.id) { setExpanded(null); return; }
    if (!items[list.id]) {
      const listItems = await getItems(list.id, true);
      setItems((current) => ({ ...current, [list.id]: listItems }));
    }
    setExpanded(list.id);
  }

  async function reuse(list: ShoppingList) {
    setCopying(list.id);
    try { await reuseList(list.id); toast("Lista reutilizada en tu mandado activo", "success"); router.push("/casa/mandado"); router.refresh(); }
    catch { toast("No se pudo reutilizar la lista", "error"); } finally { setCopying(null); }
  }

  async function refreshSummary() {
    setSummaryLoading(true);
    try { setSummary(await getHistorySummary(true)); }
    catch { toast("No se pudo actualizar el resumen", "error"); }
    finally { setSummaryLoading(false); }
  }

  const people = useMemo(() => [...new Map(purchases.map((item) => [item.purchased_by ?? "unknown", item.purchased_by_profile?.display_name ?? "Alguien"])).entries()], [purchases]);
  const filteredPurchases = useMemo(() => purchases.filter((item) => {
    const matchesDate = !dateFilter || localDateKey(item.purchased_at) === dateFilter;
    const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    const matchesPerson = personFilter === "all" || (item.purchased_by ?? "unknown") === personFilter;
    return matchesDate && matchesCategory && matchesPerson;
  }), [categoryFilter, dateFilter, personFilter, purchases]);
  const purchaseGroups = groupPurchases(filteredPurchases);
  const hasFilters = Boolean(dateFilter || categoryFilter !== "all" || personFilter !== "all");

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => window.location.reload()} />;
  return <div className="animate-page-enter"><div className="relative border-b border-app-border pb-5"><div className="flex items-start justify-between gap-4"><div><p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-app-accent">Lo que ya pasó</p><h1 className="font-serif text-5xl font-bold tracking-[-0.04em] text-app-text md:text-6xl">Historial</h1></div><button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} aria-label="Abrir filtros del historial" title="Filtros" className="relative mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-app-border bg-app-surface text-app-primary shadow-sm transition hover:border-app-primary hover:bg-app-surface-muted active:scale-95"><Filter size={18} />{hasFilters && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-app-accent ring-2 ring-app-bg" />}</button></div><p className="mt-3 max-w-md text-sm leading-6 text-app-text-muted">Productos comprados por fecha y listas cerradas.</p><section className="mt-4 rounded-2xl border border-app-primary/20 bg-app-primary/5 p-4"><div className="flex items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 text-sm font-bold text-app-text"><Sparkles size={16} className="text-app-primary" /> Tendencias del hogar</h2><p className="mt-1 text-xs text-app-text-muted">Resume compras reales solo cuando tú lo pides.</p></div><button type="button" onClick={() => void refreshSummary()} disabled={summaryLoading} className="flex min-h-10 items-center gap-2 rounded-xl bg-app-primary-strong px-3 py-2 text-xs font-bold text-app-on-strong disabled:opacity-60">{summaryLoading ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />} Analizar</button></div>{summary && <div className="mt-3 border-t border-app-primary/15 pt-3 text-sm text-app-text"><p>{summary.summary}</p>{summary.frequentProducts.length > 0 && <p className="mt-2 text-xs text-app-text-muted">Frecuentes: {summary.frequentProducts.slice(0, 4).map((product) => `${product.name} (${product.count})`).join(" · ")}</p>}</div>}</section><HistoryCleanupReview onApplied={(updated) => setPurchases((current) => current.map((purchase) => { const match = updated.find((item) => item.id === purchase.id); return match ? { ...purchase, ...match } : purchase; }))} /><HistoryFilters open={filtersOpen} dateFilter={dateFilter} categoryFilter={categoryFilter} personFilter={personFilter} people={people} hasFilters={hasFilters} onDateChange={setDateFilter} onCategoryChange={setCategoryFilter} onPersonChange={setPersonFilter} onClear={() => { setDateFilter(""); setCategoryFilter("all"); setPersonFilter("all"); }} /></div><div className="mt-5 space-y-7">{purchases.length > 0 && <section><div className="mb-2 flex items-center justify-between gap-3"><h2 className="font-serif text-2xl font-bold text-app-text">Compras recientes</h2><span className="text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">{filteredPurchases.length} de {purchases.length}</span></div>{filteredPurchases.length === 0 ? <p className="rounded-xl bg-app-surface-muted px-4 py-5 text-sm text-app-text-muted">No hay compras con esos filtros.</p> : <div className="space-y-4">{purchaseGroups.map(([date, entries]) => <div key={date}><p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-app-accent">{date}</p><div className="divide-y divide-app-border">{entries.map((item) => <PurchaseRow key={item.id} item={item} />)}</div></div>)}</div>}</section>}{lists.length === 0 && purchases.length === 0 ? <div className="border-y-2 border-dashed border-app-success/50 bg-app-surface-muted/50 px-6 py-20 text-center"><PackageOpen className="mx-auto mb-3 text-app-success" size={34} strokeWidth={1.5} /><h2 className="font-serif text-2xl font-bold text-app-text">Todavía no hay compras ni listas cerradas</h2><p className="mt-2 text-sm text-app-text-muted">Cuando marques un producto como listo aparecerá aquí.</p></div> : lists.length > 0 && <section><h2 className="mb-4 font-serif text-2xl font-bold text-app-text">Listas cerradas</h2><div className="space-y-0">{lists.map((list) => <article key={list.id} className="border-b border-app-border py-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-serif text-2xl font-bold tracking-tight text-app-text">{list.title}</h2><p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-app-text-muted"><CalendarDays size={15} /> {formatDate(list.completed_at)} · <UserRound size={14} /> {list.completed_by_profile?.display_name ?? "Alguien"}</p></div><div className="flex gap-2"><button onClick={() => void toggleDetails(list)} className="flex min-h-11 items-center gap-2 border-b border-app-border px-1 py-2 text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted transition-transform active:scale-95 hover:border-app-primary hover:text-app-primary">Detalles <ChevronDown size={16} className={expanded === list.id ? "rotate-180" : ""} /></button><button onClick={() => void reuse(list)} disabled={copying === list.id || !household} className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-app-primary-strong px-4 py-2.5 text-sm font-bold text-app-on-strong transition-transform active:scale-95 disabled:opacity-60">{copying === list.id ? <LoaderCircle className="animate-spin" size={17} /> : <Copy size={17} />} Reutilizar</button></div></div>{expanded === list.id && <div className="mt-5 border-l-2 border-app-success/40 pl-4 pt-4"><HistoryItems items={items[list.id] ?? []} /></div>}</article>)}</div></section>}</div></div>;
}

function HistoryFilters({ open, dateFilter, categoryFilter, personFilter, people, hasFilters, onDateChange, onCategoryChange, onPersonChange, onClear }: { open: boolean; dateFilter: string; categoryFilter: string; personFilter: string; people: [string, string][]; hasFilters: boolean; onDateChange: (value: string) => void; onCategoryChange: (value: string) => void; onPersonChange: (value: string) => void; onClear: () => void }) {
  return <div className={`${open ? "block" : "hidden"} absolute right-0 top-14 z-30 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-app-border bg-app-bg p-4 shadow-xl ring-4 ring-app-primary/5`}><div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.14em] text-app-text-muted">Filtrar historial</p>{hasFilters && <button type="button" onClick={onClear} className="text-xs font-bold text-app-primary hover:underline">Limpiar</button>}</div><div className="space-y-3"><label className="block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Fecha<input type="date" value={dateFilter} onChange={(event) => onDateChange(event.target.value)} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Categoría<select value={categoryFilter} onChange={(event) => onCategoryChange(event.target.value)} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="all">Todas</option>{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label className="block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Persona<select value={personFilter} onChange={(event) => onPersonChange(event.target.value)} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="all">Todas</option>{people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label></div></div>;
}

function PurchaseRow({ item }: { item: PurchaseHistoryItem }) {
  return <article className="flex items-start justify-between gap-3 border-b border-app-border py-3"><div><p className="text-base font-bold leading-5 text-app-text">{item.name} <span className="font-normal text-app-text-muted">· {item.quantity ? `${item.quantity} ` : ""}{item.unit}</span></p><div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-app-text-muted"><span className="rounded-full bg-app-surface-muted px-2.5 py-1 text-[11px] font-semibold text-app-primary">{categoryLabels[item.category]}</span><span>{item.list_title} · Compró {item.purchased_by_profile?.display_name ?? "alguien"}</span></div></div><p className="text-right text-xs text-app-text-muted">{formatTime(item.purchased_at)}</p></article>;
}

function HistoryItems({ items }: { items: ShoppingItem[] }) {
  if (!items.length) return <p className="text-sm text-app-text-muted">Esta lista no tenía productos.</p>;
  return <div className="space-y-3">{items.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 text-sm"><div><p className="font-semibold text-app-text">{item.name} <span className="font-normal text-app-text-muted">· {item.quantity ? `${item.quantity} ` : ""}{item.unit}</span></p><div className="mt-1 flex flex-wrap items-center gap-2">{item.note && <p className="text-xs text-app-text-muted">{item.note}</p>}<span className="rounded-full bg-app-surface-muted px-2 py-0.5 text-[10px] font-semibold text-app-primary">{categoryLabels[item.category]}</span></div></div><p className="text-right text-xs text-app-text-muted">{item.status === "purchased" || item.is_purchased ? `Compró ${item.purchased_by_profile?.display_name ?? "alguien"}` : `Agregó ${item.added_by_profile?.display_name ?? "alguien"}`}<br />{formatDate(item.status === "purchased" || item.is_purchased ? item.purchased_at : item.created_at)}</p></div>)}</div>;
}

function localDateKey(value: string | null) { if (!value) return ""; const date = new Date(value); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Sin fecha"; }
function formatTime(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { timeStyle: "short" }).format(new Date(value)) : "Sin hora"; }
function groupPurchases(items: PurchaseHistoryItem[]) {
  const groups = new Map<string, PurchaseHistoryItem[]>();
  for (const item of items) {
    const date = item.purchased_at ? new Intl.DateTimeFormat("es-MX", { dateStyle: "full" }).format(new Date(item.purchased_at)) : "Sin fecha";
    groups.set(date, [...(groups.get(date) ?? []), item]);
  }
  return [...groups.entries()];
}
