"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, Copy, LoaderCircle, PackageOpen, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getHousehold, getItems, listCompleted, reuseList } from "@/lib/data";
import type { Household, ShoppingItem, ShoppingList } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

export function HistoryPage() {
  const supabase = createClient();
  const router = useRouter();
  const { toast } = useApp();
  const [household, setHousehold] = useState<Household | null>(null);
  const [userId, setUserId] = useState("");
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [items, setItems] = useState<Record<string, ShoppingItem[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copying, setCopying] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      try {
        const nextHousehold = await getHousehold(supabase, user.id);
        if (!nextHousehold) { setSetupRequired(true); return; }
        setUserId(user.id);
        setHousehold(nextHousehold);
        setLists(await listCompleted(supabase, nextHousehold.id));
      } catch { toast("No se pudo cargar el historial", "error"); } finally { setLoading(false); }
    }
    void load();
  }, [supabase, toast]);

  async function toggleDetails(list: ShoppingList) {
    if (expanded === list.id) { setExpanded(null); return; }
    if (!items[list.id]) {
      const listItems = await getItems(supabase, list.id);
      setItems((current) => ({ ...current, [list.id]: listItems }));
    }
    setExpanded(list.id);
  }

  async function reuse(list: ShoppingList) {
    setCopying(list.id);
    try { await reuseList(supabase, list, userId); toast("Lista reutilizada en tu mandado activo", "success"); router.push("/casa/mandado"); router.refresh(); }
    catch { toast("No se pudo reutilizar la lista", "error"); } finally { setCopying(null); }
  }

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-moss"><LoaderCircle className="animate-spin" /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => window.location.reload()} />;
  return <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Lo que ya pasó</p><h1 className="font-serif text-4xl font-bold tracking-tight text-ink dark:text-white md:text-5xl">Historial</h1><p className="mt-2 text-ink/60 dark:text-white/60">Listas, productos y quién hizo cada cosa.</p><div className="mt-9 space-y-4">{lists.length === 0 ? <div className="rounded-2xl border border-dashed border-leaf/40 bg-white/50 px-6 py-14 text-center dark:bg-slate-800/50"><PackageOpen className="mx-auto mb-3 text-leaf" size={34} strokeWidth={1.5} /><h2 className="font-serif text-2xl font-bold text-ink dark:text-white">Todavía no hay listas cerradas</h2><p className="mt-2 text-sm text-ink/55 dark:text-white/55">Cuando termines tu primer mandado aparecerá aquí.</p></div> : lists.map((list) => <article key={list.id} className="rounded-2xl border border-sand bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-serif text-xl font-bold text-ink dark:text-white">{list.title}</h2><p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ink/50 dark:text-white/50"><CalendarDays size={15} /> {formatDate(list.completed_at)} · <UserRound size={14} /> {list.completed_by_profile?.display_name ?? "Alguien"}</p></div><div className="flex gap-2"><button onClick={() => void toggleDetails(list)} className="flex items-center gap-1 rounded-xl border border-sand px-3 py-2.5 text-sm font-semibold text-ink/65 dark:border-white/10 dark:text-white/65">Detalles <ChevronDown size={16} className={expanded === list.id ? "rotate-180" : ""} /></button><button onClick={() => void reuse(list)} disabled={copying === list.id || !household} className="flex items-center justify-center gap-2 rounded-xl bg-moss px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{copying === list.id ? <LoaderCircle className="animate-spin" size={17} /> : <Copy size={17} />} Reutilizar</button></div></div>{expanded === list.id && <div className="mt-5 border-t border-sand pt-4 dark:border-white/10"><HistoryItems items={items[list.id] ?? []} /></div>}</article>)}</div></div>;
}

function HistoryItems({ items }: { items: ShoppingItem[] }) {
  if (!items.length) return <p className="text-sm text-ink/50 dark:text-white/50">Esta lista no tenía productos.</p>;
  return <div className="space-y-3">{items.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 text-sm"><div><p className="font-semibold text-ink dark:text-white">{item.name} <span className="font-normal text-ink/50 dark:text-white/50">· {item.quantity ? `${item.quantity} ` : ""}{item.unit}</span></p>{item.note && <p className="text-xs text-ink/45 dark:text-white/45">{item.note}</p>}</div><p className="text-right text-xs text-ink/45 dark:text-white/45">{item.is_purchased ? `Compró ${item.purchased_by_profile?.display_name ?? "alguien"}` : `Agregó ${item.added_by_profile?.display_name ?? "alguien"}`}<br />{formatDate(item.is_purchased ? item.purchased_at : item.created_at)}</p></div>)}</div>;
}

function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Sin fecha"; }
