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

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => window.location.reload()} />;
  return <div className="animate-page-enter"><div className="border-b border-app-border pb-7"><p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-app-accent">Lo que ya pasó</p><h1 className="font-serif text-5xl font-bold tracking-[-0.04em] text-app-text md:text-6xl">Historial</h1><p className="mt-3 max-w-md text-sm leading-6 text-app-text-muted">Listas, productos y quién hizo cada cosa.</p></div><div className="mt-10 space-y-0">{lists.length === 0 ? <div className="border-y-2 border-dashed border-app-success/50 bg-app-surface-muted/50 px-6 py-20 text-center"><PackageOpen className="mx-auto mb-3 text-app-success" size={34} strokeWidth={1.5} /><h2 className="font-serif text-2xl font-bold text-app-text ">Todavía no hay listas cerradas</h2><p className="mt-2 text-sm text-app-text-muted ">Cuando termines tu primer mandado aparecerá aquí.</p></div> : lists.map((list) => <article key={list.id} className="border-b border-app-border py-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-serif text-2xl font-bold tracking-tight text-app-text">{list.title}</h2><p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-app-text-muted "><CalendarDays size={15} /> {formatDate(list.completed_at)} · <UserRound size={14} /> {list.completed_by_profile?.display_name ?? "Alguien"}</p></div><div className="flex gap-2"><button onClick={() => void toggleDetails(list)} className="flex items-center gap-2 border-b border-app-border px-1 py-2 text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted transition-transform active:scale-95 hover:border-app-primary hover:text-app-primary">Detalles <ChevronDown size={16} className={expanded === list.id ? "rotate-180" : ""} /></button><button onClick={() => void reuse(list)} disabled={copying === list.id || !household} className="flex items-center justify-center gap-2 rounded-lg bg-app-primary-strong px-4 py-2.5 text-sm font-bold text-app-on-strong transition-transform active:scale-95 disabled:opacity-60">{copying === list.id ? <LoaderCircle className="animate-spin" size={17} /> : <Copy size={17} />} Reutilizar</button></div></div>{expanded === list.id && <div className="mt-5 border-l-2 border-app-success/40 pl-4 pt-4"><HistoryItems items={items[list.id] ?? []} /></div>}</article>)}</div></div>;
}

function HistoryItems({ items }: { items: ShoppingItem[] }) {
  if (!items.length) return <p className="text-sm text-app-text-muted ">Esta lista no tenía productos.</p>;
  return <div className="space-y-3">{items.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 text-sm"><div><p className="font-semibold text-app-text ">{item.name} <span className="font-normal text-app-text-muted ">· {item.quantity ? `${item.quantity} ` : ""}{item.unit}</span></p>{item.note && <p className="text-xs text-app-text-muted ">{item.note}</p>}</div><p className="text-right text-xs text-app-text-muted ">{item.is_purchased ? `Compró ${item.purchased_by_profile?.display_name ?? "alguien"}` : `Agregó ${item.added_by_profile?.display_name ?? "alguien"}`}<br />{formatDate(item.is_purchased ? item.purchased_at : item.created_at)}</p></div>)}</div>;
}

function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Sin fecha"; }
