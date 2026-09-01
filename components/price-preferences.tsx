"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle, Plus } from "lucide-react";
import { deletePricePreference, getPricePreferences, savePricePreference } from "@/lib/api";
import type { HouseholdProductPreference, PriceRetailer } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { DeleteButton } from "@/components/ui/delete-button";

export function PricePreferences() {
  const { toast } = useApp();
  const [preferences, setPreferences] = useState<HouseholdProductPreference[]>([]);
  const [product, setProduct] = useState("");
  const [brand, setBrand] = useState("");
  const [retailer, setRetailer] = useState<PriceRetailer | "">("");
  const [packageQuantity, setPackageQuantity] = useState("");
  const [packageUnit, setPackageUnit] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getPricePreferences().then(setPreferences).catch(() => toast("No se pudieron cargar las preferencias", "error")).finally(() => setLoading(false));
  }, [toast]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!product.trim() || saving) return;
    setSaving(true);
    try {
      const preference = await savePricePreference({ canonical_name: product.trim(), preferred_brand: brand.trim(), preferred_retailer: retailer, preferred_package_quantity: packageQuantity ? Number(packageQuantity) : null, preferred_package_unit: packageUnit.trim(), excluded_brands: [] });
      setPreferences((current) => [...current.filter((entry) => entry.id !== preference.id && entry.normalized_name !== preference.normalized_name), preference].sort((a, b) => a.canonical_name.localeCompare(b.canonical_name, "es")));
      setProduct(""); setBrand(""); setRetailer(""); setPackageQuantity(""); setPackageUnit("");
      toast("Preferencia guardada", "success");
    } catch (error) { toast(error instanceof Error ? error.message : "No se pudo guardar la preferencia", "error"); }
    finally { setSaving(false); }
  }

  async function remove(id: string) {
    try { await deletePricePreference(id); setPreferences((current) => current.filter((entry) => entry.id !== id)); toast("Preferencia eliminada", "success"); }
    catch { toast("No se pudo eliminar la preferencia", "error"); }
  }

  return <section className="mt-8 border-y border-app-border py-7">
    <div className="flex items-start gap-3"><Plus className="mt-0.5 shrink-0 text-app-primary" /><div><h2 className="font-bold text-app-text">Preferencias de precios</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Indica qué marca, presentación o tienda debe priorizar la casa al buscar precios. No cambia tus productos automáticamente.</p></div></div>
    <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold uppercase tracking-[0.1em] text-app-text-muted sm:col-span-2">Producto<input value={product} onChange={(event) => setProduct(event.target.value)} maxLength={120} placeholder="Ej. Leche deslactosada" className="mt-1 w-full rounded-xl border border-app-border bg-app-bg px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-xs font-bold uppercase tracking-[0.1em] text-app-text-muted">Marca preferida<input value={brand} onChange={(event) => setBrand(event.target.value)} maxLength={80} placeholder="Ej. Lala" className="mt-1 w-full rounded-xl border border-app-border bg-app-bg px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-xs font-bold uppercase tracking-[0.1em] text-app-text-muted">Tienda preferida<select value={retailer} onChange={(event) => setRetailer(event.target.value as PriceRetailer | "")} className="mt-1 w-full rounded-xl border border-app-border bg-app-bg px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="">Cualquiera</option><option value="walmart">Walmart</option><option value="alsuper">Alsuper</option></select></label><label className="text-xs font-bold uppercase tracking-[0.1em] text-app-text-muted">Presentación<input value={packageQuantity} onChange={(event) => setPackageQuantity(event.target.value)} inputMode="decimal" placeholder="Ej. 1" className="mt-1 w-full rounded-xl border border-app-border bg-app-bg px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-xs font-bold uppercase tracking-[0.1em] text-app-text-muted">Unidad<input value={packageUnit} onChange={(event) => setPackageUnit(event.target.value)} maxLength={30} placeholder="Ej. litro, kg, pieza" className="mt-1 w-full rounded-xl border border-app-border bg-app-bg px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><button disabled={saving || !product.trim()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-app-accent px-4 py-2.5 text-sm font-bold text-app-on-strong disabled:opacity-50 sm:col-span-2">{saving ? <LoaderCircle className="animate-spin" size={17} /> : <Check size={17} />} Guardar preferencia</button></form>
    {loading ? <LoaderCircle className="mt-5 animate-spin text-app-primary" size={18} /> : preferences.length > 0 && <div className="mt-5 space-y-2">{preferences.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-app-border bg-app-surface px-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-app-text">{entry.canonical_name}</p><p className="truncate text-xs text-app-text-muted">{[entry.preferred_brand, entry.preferred_package_quantity && `${entry.preferred_package_quantity} ${entry.preferred_package_unit ?? ""}`, entry.preferred_retailer].filter(Boolean).join(" · ") || "Sin preferencia específica"}</p></div><DeleteButton onConfirm={() => void remove(entry.id)} className="shrink-0" aria-label={`Eliminar preferencia de ${entry.canonical_name}`} title={`Eliminar preferencia de ${entry.canonical_name}`} /></div>)}</div>}
  </section>;
}
