"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CirclePlus, LoaderCircle, Pencil, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addItem, completeList, getHousehold, getItems, getOrCreateActiveList, removeItem, setItemPurchased, updateItem, type ItemDraft } from "@/lib/data";
import { categoryLabels, type Household, type ShoppingItem, type ShoppingList } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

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
    const refreshList = () => void load();
    window.addEventListener("refresh-list", refreshList);
    return () => window.removeEventListener("refresh-list", refreshList);
  }, [load]);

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

  async function saveItems(drafts: ItemDraft[]) {
    if (!userId || !list) return;
    setBusy(true);
    try {
      if (sheet?.mode === "edit" && sheet.item) {
        await updateItem(supabase, sheet.item.id, drafts[0]);
        toast("Producto actualizado", "success");
      } else {
        await Promise.all(drafts.map((draft) => addItem(supabase, list.id, userId, draft)));
        toast(drafts.length === 1 ? "Producto agregado" : `${drafts.length} productos agregados`, "success");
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
  return <div className="animate-page-enter h-full overflow-hidden">
    <div className="mb-5 flex flex-col justify-between gap-3 pb-4 sm:mb-10 sm:gap-5 sm:border-b sm:border-app-border sm:pb-7 sm:flex-row sm:items-end">
      <div><p className="mb-2 text-[11px] font-bold uppercase tracking-[0.22em] text-app-accent sm:mb-3 sm:text-xs">Semana en curso</p><h1 className="font-serif text-4xl font-bold tracking-[-0.04em] text-app-text sm:text-5xl md:text-6xl">El mandado</h1><p className="mt-2 max-w-md text-sm leading-6 text-app-text-muted sm:mt-3">{pending.length ? `${pending.length} ${pending.length === 1 ? "pendiente" : "pendientes"}` : "Todo al día"} · {list?.title}</p></div>
    </div>
    {error && <div className="mb-5 flex items-center justify-between rounded-xl bg-app-accent/10 px-4 py-3 text-sm text-app-accent"><span>{error}</span><button onClick={() => setError("")} aria-label="Cerrar aviso">×</button></div>}
    <div className="mb-5 sm:mb-8"><button type="button" onClick={() => setSheet({ mode: "add" })} className="group -mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl border-2 border-app-border bg-app-surface px-5 py-5 text-left shadow-sm transition hover:border-app-primary hover:shadow-md active:scale-[0.99] sm:mx-0 sm:w-full sm:px-4 sm:py-5"><Search size={20} className="shrink-0 text-app-primary" /><span className="flex-1 text-sm font-semibold text-app-text-muted">¿Qué falta en casa?</span><span className="hidden rounded-md border border-app-border bg-app-surface-muted px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-app-text-muted sm:inline">Agregar</span><CirclePlus size={21} className="text-app-primary transition-transform group-hover:rotate-90" /></button>{list?.note && <p className="mt-2 text-xs text-app-text-muted">{list.note}</p>}</div>
    <section className="divide-y divide-app-border" aria-live="polite">{pending.length === 0 && purchased.length === 0 ? <Empty /> : <>{pending.length > 0 && <div className="mb-1 flex items-center justify-between border-b border-app-border pb-2 sm:mb-2 sm:pb-3"><h2 className="font-serif text-xl font-bold tracking-tight text-app-text sm:text-2xl">Pendientes</h2><span className="rounded-full bg-app-surface-strong px-3 py-1 text-sm font-bold text-app-primary">{pending.length}</span></div>}{pending.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</>}</section>
    {purchased.length > 0 && <section className="mt-10 border-t border-app-border pt-7"><h2 className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-app-text-muted">En el carrito · {purchased.length}</h2><div className="divide-y divide-app-border">{purchased.map((item) => <ItemRow key={item.id} item={item} onToggle={toggle} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div></section>}
    {items.length > 0 && <button onClick={() => void finish()} disabled={busy} className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-app-primary px-4 py-3 text-sm font-bold uppercase tracking-[0.12em] text-app-primary hover:bg-app-primary-strong hover:text-app-on-strong disabled:opacity-50"><Check size={18} /> Terminé el mandado</button>}
    {sheet && <ItemSheet mode={sheet.mode} item={sheet.item} busy={busy} onClose={() => setSheet(null)} onSave={saveItems} />}
  </div>;
}

function ItemRow({ item, onToggle, onDelete, onEdit }: { item: ShoppingItem; onToggle: (item: ShoppingItem) => void; onDelete: (item: ShoppingItem) => void; onEdit: (item: ShoppingItem) => void }) {
  const addedName = item.added_by_profile?.display_name ?? "Alguien";
  const purchasedName = item.purchased_by_profile?.display_name ?? "Alguien";
  const quantityLabel = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  return <article className={`group animate-page-enter border-b border-app-border px-0 py-4 transition hover:bg-app-surface-muted/50 ${item.is_purchased ? "opacity-55" : ""}`}><div className="flex items-center gap-3">{item.is_purchased ? <button onClick={() => onToggle(item)} aria-label={`Marcar ${item.name} como pendiente`} className="shrink-0 text-app-success transition-transform active:scale-90"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-app-success text-app-on-strong"><Check size={15} /></span></button> : <button onClick={() => onToggle(item)} aria-label={`Marcar ${item.name} como comprado`} className="shrink-0 rounded-full px-1.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-app-primary transition-transform active:scale-95">Listo</button>}<div className="min-w-0 flex-1"><p className={`font-semibold  ${item.is_purchased ? "text-app-text-muted line-through" : "text-app-text"}`}>{item.name}</p><p className="text-xs text-app-text-muted ">{quantityLabel} · {categoryLabels[item.category]}{item.note ? ` · ${item.note}` : ""}</p></div><button onClick={() => onEdit(item)} className="rounded-lg p-2 text-app-text-muted transition-transform active:scale-90 hover:bg-app-surface-muted hover:text-app-primary sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Editar ${item.name}`}><Pencil size={16} /></button><button onClick={() => onDelete(item)} className="rounded-lg p-2 text-app-text-muted transition-transform active:scale-90 hover:bg-app-accent/10 hover:text-app-accent sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Eliminar ${item.name}`}><Trash2 size={17} /></button></div><div className="mt-2 pl-9 text-[11px] uppercase tracking-[0.03em] text-app-text-muted"><span>Agregó {addedName} · {formatDate(item.created_at)}</span>{item.is_purchased && <span> · Compró {purchasedName} · {formatDate(item.purchased_at)}</span>}</div></article>;
}

function ItemSheet({ mode, item, busy, onClose, onSave }: { mode: "add" | "edit"; item?: ShoppingItem; busy: boolean; onClose: () => void; onSave: (drafts: ItemDraft[]) => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? "");
  const [validation, setValidation] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const names = mode === "add" ? name.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean) : [name.trim()];
    if (!names.length) return setValidation("Escribe al menos un producto.");
    if (names.some((entry) => entry.length > 120)) return setValidation("Cada producto puede tener hasta 120 caracteres.");
    setValidation("");
    void onSave(names.map((entry) => ({ name: entry, quantity: null, unit: "pieza", category: "otros", note: "" })));
  }

  return typeof document === "undefined" ? null : createPortal(<div className="fixed inset-0 z-[60] flex items-center justify-center bg-app-text/35 p-4 backdrop-blur-xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><form onSubmit={submit} className="animate-modal-in max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-app-bg p-6 shadow-2xl ring-4 ring-app-primary/10 sm:p-7"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-app-accent">{mode === "edit" ? "Editar" : "Nueva nota"}</p><h2 id="sheet-title" className="mt-1 font-serif text-2xl font-bold text-app-text">{mode === "edit" ? "Ajusta el producto" : "¿Qué falta en casa?"}</h2></div><button type="button" onClick={onClose} aria-label="Cerrar" className="transition-transform active:scale-90"><X /></button></div><label className="block text-sm font-bold text-app-text"><span className="sr-only">Producto o nota</span><span className="flex items-start gap-3 rounded-2xl border-2 border-app-border bg-app-surface px-4 py-4 shadow-sm transition focus-within:border-app-primary focus-within:shadow-md"><Search size={22} className="mt-0.5 shrink-0 text-app-primary" />{mode === "add" ? <textarea ref={inputRef as React.RefObject<HTMLTextAreaElement>} autoFocus rows={4} maxLength={800} value={name} onChange={(event) => { setName(event.target.value); setValidation(""); }} className="min-h-32 min-w-0 flex-1 resize-none bg-transparent text-base font-normal leading-7 text-app-text outline-none placeholder:text-app-text-muted" placeholder="Escribe un producto por línea…" /> : <input ref={inputRef as React.RefObject<HTMLInputElement>} autoFocus maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setValidation(""); }} className="min-w-0 flex-1 bg-transparent text-base font-normal text-app-text outline-none placeholder:text-app-text-muted" placeholder="Escribe algo para la lista…" />}</span></label>{mode === "add" && <p className="mt-2 text-xs text-app-text-muted">Puedes anotar varios: un producto por línea.</p>}{validation && <p className="mt-3 text-sm text-app-accent">{validation}</p>}<button type="submit" disabled={busy || !name.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong px-4 py-3.5 font-bold text-app-on-strong transition-transform active:scale-[0.98] disabled:opacity-60">{busy && <LoaderCircle className="animate-spin" size={18} />} {mode === "edit" ? "Guardar" : "Agregar a la lista"}</button></form></div>, document.body);
}

function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : ""; }
function Loading() { return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" size={28} /></div>; }
function Empty() { return <div className="bg-app-surface-muted/50 px-5 py-8 text-center sm:border-y-2 sm:border-dashed sm:border-app-success/50 sm:px-6 sm:py-20"><ShoppingCart className="mx-auto mb-2 text-app-success sm:mb-3" size={30} strokeWidth={1.5} /><h2 className="font-serif text-xl font-bold text-app-text sm:text-2xl">La lista está tranquila</h2><p className="mt-1 text-sm text-app-text-muted sm:mt-2">Agrega eso que ya se está acabando en casa.</p></div>; }
