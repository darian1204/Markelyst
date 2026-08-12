"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Circle, CirclePlus, LoaderCircle, Pencil, RefreshCw, ShoppingCart, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addItem, completeList, getHousehold, getItems, getOrCreateActiveList, removeItem, setItemPurchased, updateItem, type ItemDraft } from "@/lib/data";
import { categories, categoryLabels, type Household, type ItemCategory, type ShoppingItem, type ShoppingList } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

const suggestions = ["Leche", "Huevos", "Tortillas", "Plátano", "Jitomate", "Café"];

export function MandadoPage() {
  const supabase = createClient();
  const { toast } = useApp();
  const [userId, setUserId] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<{ mode: "add" | "edit"; item?: ShoppingItem } | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const loadInFlight = useRef(false);
  const queuedLoad = useRef(false);
  const itemReloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const householdId = household?.id;
  const listId = list?.id;

  const load = useCallback(async () => {
    if (loadInFlight.current) { queuedLoad.current = true; return; }
    loadInFlight.current = true;
    setLoading(true);
    setError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sesión no disponible");
      const nextHousehold = await getHousehold(supabase, user.id);
      if (!nextHousehold) {
        setSetupRequired(true);
        setLoading(false);
        return;
      }
      const nextList = await getOrCreateActiveList(supabase, nextHousehold.id);
      setUserId(user.id);
      setHousehold(nextHousehold);
      setList(nextList);
      setItems(await getItems(supabase, nextList.id));
    } catch {
      setError("No pudimos cargar tu lista. Revisa la configuración de Supabase e inténtalo de nuevo.");
    } finally {
      loadInFlight.current = false;
      setLoading(false);
      if (queuedLoad.current) { queuedLoad.current = false; void load(); }
    }
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!listId || !householdId) return;
    const scheduleItemsReload = () => {
      if (itemReloadTimer.current) clearTimeout(itemReloadTimer.current);
      itemReloadTimer.current = setTimeout(() => { void getItems(supabase, listId).then(setItems).catch(() => toast("No se pudo actualizar la lista", "error")); }, 150);
    };
    const channel = supabase.channel(`household-${householdId}-list-${listId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_items", filter: `shopping_list_id=eq.${listId}` }, scheduleItemsReload)
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_lists", filter: `household_id=eq.${householdId}` }, () => { void load(); })
      .subscribe();
    return () => { if (itemReloadTimer.current) clearTimeout(itemReloadTimer.current); void supabase.removeChannel(channel); };
  }, [householdId, listId, load, supabase, toast]);

  const pending = useMemo(() => items.filter((item) => !item.is_purchased), [items]);
  const purchased = useMemo(() => items.filter((item) => item.is_purchased), [items]);

  async function saveItem(draft: ItemDraft) {
    if (!userId || !list) return;
    setBusy(true);
    try {
      if (sheet?.mode === "edit" && sheet.item) {
        await updateItem(supabase, sheet.item.id, draft);
        toast("Producto actualizado", "success");
      } else {
        await addItem(supabase, list.id, userId, draft);
        toast("Producto agregado", "success");
      }
      setItems(await getItems(supabase, list.id));
      setSheet(null);
    } catch { toast("No se pudo guardar el producto", "error"); } finally { setBusy(false); }
  }

  async function toggle(item: ShoppingItem) {
    try {
      await setItemPurchased(supabase, item, userId);
      setItems(await getItems(supabase, item.shopping_list_id));
      toast(item.is_purchased ? "Producto devuelto a pendientes" : "Marcado como comprado", "success");
    } catch { toast("No se pudo actualizar el producto", "error"); }
  }

  async function deleteItem(item: ShoppingItem) {
    try { await removeItem(supabase, item.id); setItems((current) => current.filter((entry) => entry.id !== item.id)); toast("Producto eliminado", "success"); }
    catch { toast("No se pudo eliminar el producto", "error"); }
  }

  async function finish() {
    if (!list || !items.length) return;
    setBusy(true);
    try { await completeList(supabase, list.id, userId); toast("Lista completada", "success"); await load(); }
    catch { toast("No se pudo cerrar la lista", "error"); } finally { setBusy(false); }
  }

  if (loading) return <Loading />;
  if (setupRequired) return <HouseholdSetup onReady={() => { setSetupRequired(false); void load(); }} />;
  return <div>
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Semana en curso</p><h1 className="font-serif text-4xl font-bold tracking-tight text-ink dark:text-white md:text-5xl">El mandado</h1><p className="mt-2 text-ink/60 dark:text-white/60">{pending.length ? `${pending.length} ${pending.length === 1 ? "pendiente" : "pendientes"}` : "Todo al día"} · {list?.title}</p></div>
      <button onClick={() => void load()} className="flex w-fit items-center gap-2 rounded-xl border border-sand bg-white px-4 py-2.5 text-sm font-semibold text-ink/70 hover:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white/70"><RefreshCw size={16} /> Actualizar</button>
    </div>
    {error && <div className="mb-5 flex items-center justify-between rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta"><span>{error}</span><button onClick={() => setError("")} aria-label="Cerrar aviso">×</button></div>}
    <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sand bg-white px-4 py-3 dark:border-white/10 dark:bg-slate-800"><p className="text-sm text-ink/60 dark:text-white/60">{list?.note ?? "Agrega productos y marquen juntos cuando estén en el súper."}</p><button onClick={() => setSheet({ mode: "add" })} className="flex items-center gap-2 rounded-xl bg-moss px-4 py-2.5 text-sm font-bold text-white"><CirclePlus size={18} /> Agregar</button></div>
    <section className="space-y-3" aria-live="polite">{pending.length === 0 && purchased.length === 0 ? <Empty onAdd={() => setSheet({ mode: "add" })} /> : pending.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</section>
    {purchased.length > 0 && <section className="mt-9"><h2 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-ink/40 dark:text-white/40">En el carrito · {purchased.length}</h2><div className="space-y-3">{purchased.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div></section>}
    {items.length > 0 && <button onClick={() => void finish()} disabled={busy} className="mt-9 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-moss px-4 py-3 font-bold text-moss hover:bg-moss hover:text-white disabled:opacity-50"><Check size={18} /> Terminé el mandado</button>}
    {sheet && <ItemSheet mode={sheet.mode} item={sheet.item} busy={busy} onClose={() => setSheet(null)} onSave={saveItem} />}
  </div>;
}

function ItemRow({ item, onToggle, onDelete, onEdit }: { item: ShoppingItem; onToggle: (item: ShoppingItem) => void; onDelete: (item: ShoppingItem) => void; onEdit: (item: ShoppingItem) => void }) {
  const addedName = item.added_by_profile?.display_name ?? "Alguien";
  const purchasedName = item.purchased_by_profile?.display_name ?? "Alguien";
  const quantityLabel = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  return <article className={`group rounded-2xl border bg-white px-4 py-3 shadow-sm transition dark:bg-slate-800 ${item.is_purchased ? "border-transparent opacity-60" : "border-sand dark:border-white/10"}`}><div className="flex items-center gap-3"><button onClick={() => onToggle(item)} aria-label={item.is_purchased ? `Marcar ${item.name} como pendiente` : `Marcar ${item.name} como comprado`} className="shrink-0 text-leaf">{item.is_purchased ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-leaf text-white"><Check size={15} /></span> : <Circle size={25} strokeWidth={1.5} />}</button><div className="min-w-0 flex-1"><p className={`font-semibold dark:text-white ${item.is_purchased ? "text-ink/50 line-through" : "text-ink"}`}>{item.name}</p><p className="text-xs text-ink/45 dark:text-white/45">{quantityLabel} · {categoryLabels[item.category]}{item.note ? ` · ${item.note}` : ""}</p></div><button onClick={() => onEdit(item)} className="rounded-lg p-2 text-ink/25 hover:bg-sand hover:text-moss sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Editar ${item.name}`}><Pencil size={16} /></button><button onClick={() => onDelete(item)} className="rounded-lg p-2 text-ink/25 hover:bg-terracotta/10 hover:text-terracotta sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Eliminar ${item.name}`}><Trash2 size={17} /></button></div><div className="mt-2 pl-9 text-[11px] text-ink/45 dark:text-white/40"><span>Agregó {addedName} · {formatDate(item.created_at)}</span>{item.is_purchased && <span> · Compró {purchasedName} · {formatDate(item.purchased_at)}</span>}</div></article>;
}

function ItemSheet({ mode, item, busy, onClose, onSave }: { mode: "add" | "edit"; item?: ShoppingItem; busy: boolean; onClose: () => void; onSave: (draft: ItemDraft) => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pieza");
  const [category, setCategory] = useState<ItemCategory>(item?.category ?? "otros");
  const [note, setNote] = useState(item?.note ?? "");
  const [validation, setValidation] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedQuantity = quantity.trim();
    if (!trimmedName) return setValidation("Escribe un producto.");
    if (trimmedName.length > 120) return setValidation("El producto puede tener hasta 120 caracteres.");
    if (trimmedQuantity.length > 40) return setValidation("La cantidad puede tener hasta 40 caracteres.");
    if (note.trim().length > 240) return setValidation("La nota puede tener hasta 240 caracteres.");
    setValidation("");
    void onSave({ name: trimmedName, quantity: trimmedQuantity || null, unit, category, note: note.trim() });
  }

  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><form onSubmit={submit} className="w-full max-w-lg rounded-t-[2rem] bg-cream p-6 shadow-2xl dark:bg-slate-900 sm:rounded-[2rem]"><div className="mb-5 flex items-center justify-between"><h2 id="sheet-title" className="font-serif text-2xl font-bold text-ink dark:text-white">{mode === "edit" ? "Editar producto" : "Agregar producto"}</h2><button type="button" onClick={onClose} aria-label="Cerrar"><X /></button></div><label className="block text-sm font-bold text-ink dark:text-white">Producto<input autoFocus maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-sand bg-white px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white" placeholder="Ej. arroz" /></label>{mode === "add" && <div className="mt-3 flex flex-wrap gap-2">{suggestions.map((suggestion) => <button type="button" key={suggestion} onClick={() => setName(suggestion)} className="rounded-lg bg-sand/70 px-2.5 py-1.5 text-xs font-semibold text-ink/60 dark:bg-slate-800 dark:text-white/60">+ {suggestion}</button>)}</div>}<div className="mt-4 grid grid-cols-2 gap-3"><label className="text-sm font-bold text-ink dark:text-white">Cantidad<span className="mt-2 block"><input type="text" maxLength={40} value={quantity} onChange={(event) => setQuantity(event.target.value)} className="w-full rounded-xl border border-sand bg-white px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white" placeholder="Opcional, ej. 2 kg" /></span></label><label className="text-sm font-bold text-ink dark:text-white">Unidad<span className="mt-2 block"><input value={unit} onChange={(event) => setUnit(event.target.value)} maxLength={20} className="w-full rounded-xl border border-sand bg-white px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white" placeholder="pieza" /></span></label></div><label className="mt-4 block text-sm font-bold text-ink dark:text-white">Categoría<select value={category} onChange={(event) => setCategory(event.target.value as ItemCategory)} className="mt-2 w-full rounded-xl border border-sand bg-white px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white">{categories.map((entry) => <option key={entry} value={entry}>{categoryLabels[entry]}</option>)}</select></label><label className="mt-4 block text-sm font-bold text-ink dark:text-white">Nota<span className="mt-2 block"><textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={240} rows={2} className="w-full resize-none rounded-xl border border-sand bg-white px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-800 dark:text-white" placeholder="Opcional" /></span></label>{validation && <p className="mt-3 text-sm text-terracotta">{validation}</p>}<button type="submit" disabled={busy} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-moss px-4 py-3 font-bold text-white disabled:opacity-60">{busy && <LoaderCircle className="animate-spin" size={18} />} {mode === "edit" ? "Guardar cambios" : "Agregar producto"}</button></form></div>;
}

function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : ""; }
function Loading() { return <div className="flex min-h-[50vh] items-center justify-center text-moss"><LoaderCircle className="animate-spin" size={28} /></div>; }
function Empty({ onAdd }: { onAdd: () => void }) { return <div className="rounded-2xl border border-dashed border-leaf/40 bg-white/50 px-6 py-14 text-center dark:bg-slate-800/50"><ShoppingCart className="mx-auto mb-3 text-leaf" size={34} strokeWidth={1.5} /><h2 className="font-serif text-2xl font-bold text-ink dark:text-white">La lista está tranquila</h2><p className="mt-2 text-sm text-ink/55 dark:text-white/55">Agrega eso que ya se está acabando en casa.</p><button onClick={onAdd} className="mt-5 rounded-xl bg-moss px-4 py-2.5 text-sm font-bold text-white">Agregar primer producto</button></div>; }
