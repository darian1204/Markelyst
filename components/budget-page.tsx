"use client";

import Link from "next/link";
import { Calculator, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { HouseholdSetup } from "@/components/household-setup";
import { ShoppingBudget } from "@/components/shopping-budget";
import { estimateShoppingList, getActiveList } from "@/lib/api";
import type { ShoppingEstimate, ShoppingList } from "@/lib/types";

export function BudgetPage() {
  const [list, setList] = useState<ShoppingList | null>(null);
  const [estimate, setEstimate] = useState<ShoppingEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { household, list: activeList } = await getActiveList();
      if (!household) {
        setSetupRequired(true);
        return;
      }
      setList(activeList);
    } catch {
      setError("No pudimos cargar el mandado activo. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function calculateBudget(refresh = false) {
    if (!list || busy) return;
    setBusy(true);
    setError("");
    try {
      setEstimate(await estimateShoppingList(list.id, refresh));
    } catch (value) {
      setError(value instanceof Error ? value.message : "No se pudo calcular el presupuesto.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" size={28} /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => { setSetupRequired(false); void load(); }} />;

  return <div className="animate-page-enter">
    <div className="border-b border-app-border pb-5">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-app-accent">Planea tus compras</p>
      <h1 className="font-serif text-5xl font-bold tracking-[-0.04em] text-app-text md:text-6xl">Presupuesto</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-app-text-muted">Consulta una referencia de cuánto podría costar tu mandado antes de salir a comprar.</p>
    </div>

    {error && <div className="mt-5 rounded-xl bg-app-accent/10 px-4 py-3 text-sm text-app-accent" role="alert">{error}</div>}

    {!list ? <section className="mt-6 rounded-2xl border border-dashed border-app-border bg-app-surface-muted/50 px-5 py-10 text-center">
      <Calculator className="mx-auto mb-3 text-app-success" size={30} strokeWidth={1.5} />
      <h2 className="font-serif text-2xl font-bold text-app-text">No hay un mandado activo</h2>
      <p className="mt-2 text-sm text-app-text-muted">Agrega productos a tu lista para poder calcular el presupuesto.</p>
      <Link href="/casa/mandado" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-app-primary-strong px-4 py-2.5 text-sm font-bold text-app-on-strong">Ir a mi mandado</Link>
    </section> : estimate ? <div className="mt-6"><ShoppingBudget estimate={estimate} busy={busy} onRefresh={() => void calculateBudget(true)} /></div> : <section className="mt-6 rounded-2xl border border-app-primary/20 bg-app-surface p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-app-primary/10 text-app-primary"><Calculator size={20} /></span>
        <div><h2 className="font-serif text-2xl font-bold text-app-text">Calcula tu mandado</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Buscaremos referencias en Walmart y Alsuper para estimar el gasto total de los productos pendientes.</p></div>
      </div>
      <button type="button" onClick={() => void calculateBudget()} disabled={busy} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-app-primary px-4 py-3 text-sm font-bold text-app-primary transition hover:bg-app-primary/10 disabled:opacity-50">{busy ? <LoaderCircle className="animate-spin" size={18} /> : <Calculator size={18} />}{busy ? "Buscando precios…" : "Calcular presupuesto"}</button>
    </section>}
  </div>;
}
