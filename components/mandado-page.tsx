"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CircleOff, CirclePlus, LoaderCircle, Pencil, RotateCcw, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { addItem, completeList, getActiveList, getItems, removeItem, setItemStatus, updateItem } from "@/lib/api";
import { inferProductDetails, normalizeProductName, supermarketCategoryOrder } from "@/lib/product-utils";
import type { ItemCategory, ItemDraft, PurchaseStatus } from "@/lib/types";
import { categories, categoryLabels, type Household, type ShoppingItem, type ShoppingList } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

export function MandadoPage() {
  const { toast } = useApp();
  const [userId, setUserId] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<{ mode: "add" | "edit"; item?: ShoppingItem } | null>(null);
  const [detailItem, setDetailItem] = useState<ShoppingItem | null>(null);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const loadInFlight = useRef(false);
  const queuedLoad = useRef(false);
  const householdId = household?.id;
  const listId = list?.id;

  const load = useCallback(async () => {
    if (loadInFlight.current) { queuedLoad.current = true; return; }
    loadInFlight.current = true;
    setLoading(true);
    setError("");
    try {
      const { user, household: nextHousehold, list: nextList } = await getActiveList();
      if (!nextHousehold) {
        setSetupRequired(true);
        setLoading(false);
        return;
      }
      if (!nextList) throw new Error("Lista activa no disponible");
      const nextItems = await getItems(nextList.id, true);
      setUserId(user.id);
      setHousehold(nextHousehold);
      setList(nextList);
      setItems(nextItems);
    } catch {
      setError("No pudimos cargar tu lista. Revisa que el servidor local siga activo e inténtalo de nuevo.");
    } finally {
      loadInFlight.current = false;
      setLoading(false);
      if (queuedLoad.current) { queuedLoad.current = false; void load(); }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const refreshList = () => void load();
    window.addEventListener("refresh-list", refreshList);
    return () => window.removeEventListener("refresh-list", refreshList);
  }, [load]);

  useEffect(() => {
    if (!listId || !householdId) return;
    const timer = window.setInterval(() => { void getItems(listId, true).then(setItems).catch(() => undefined); }, 5000);
    return () => window.clearInterval(timer);
  }, [householdId, listId]);

  const pending = useMemo(() => items.filter((item) => getStatus(item) === "pending"), [items]);
  const omitted = useMemo(() => items.filter((item) => getStatus(item) === "omitted"), [items]);
  const groupedPending = useMemo(() => supermarketCategoryOrder.map((category) => ({ category, items: pending.filter((item) => item.category === category) })).filter((group) => group.items.length), [pending]);

  async function saveItems(drafts: ItemDraft[]) {
    if (!userId || !list) return;
    setBusy(true);
    try {
      if (sheet?.mode === "edit" && sheet.item) {
        const duplicate = items.some((entry) => entry.id !== sheet.item?.id && getStatus(entry) !== "purchased" && normalizeProductName(entry.name) === normalizeProductName(drafts[0].name));
        if (duplicate) { toast("Ese producto ya está en la lista", "error"); return; }
        await updateItem(sheet.item.id, drafts[0]);
        toast("Producto actualizado", "success");
      } else {
        const existingNames = new Set(items.filter((item) => getStatus(item) !== "purchased").map((item) => normalizeProductName(item.name)));
        const uniqueDrafts = drafts.filter((draft) => {
          const key = normalizeProductName(draft.name);
          if (existingNames.has(key)) return false;
          existingNames.add(key);
          return true;
        });
        if (!uniqueDrafts.length) { toast("Esos productos ya están en la lista", "error"); return; }
        await Promise.all(uniqueDrafts.map((draft) => addItem(list.id, draft)));
        if (uniqueDrafts.length !== drafts.length) toast("Omití productos repetidos", "success");
        else toast(uniqueDrafts.length === 1 ? "Producto agregado" : `${uniqueDrafts.length} productos agregados`, "success");
      }
      setItems(await getItems(list.id, true));
      setSheet(null);
    } catch { toast("No se pudo guardar el producto", "error"); } finally { setBusy(false); }
  }

  async function changeStatus(item: ShoppingItem, status: PurchaseStatus) {
    if (status === "purchased" && purchasingId) return;
    try {
      const updated = await setItemStatus(item.id, status);
      if (status === "purchased") {
        setPurchasingId(item.id);
        toast("Producto enviado al historial", "success");
        await new Promise((resolve) => window.setTimeout(resolve, 360));
      }
      setItems((current) => current.map((entry) => entry.id === item.id ? updated : entry));
      if (status === "omitted") toast("Producto omitido por ahora", "success");
      if (status === "pending") toast("Producto devuelto a pendientes", "success");
    } catch { toast("No se pudo actualizar el producto", "error"); }
    finally { if (status === "purchased") setPurchasingId(null); }
  }

  async function deleteItem(item: ShoppingItem) {
    try { await removeItem(item.id); setItems((current) => current.filter((entry) => entry.id !== item.id)); toast("Producto eliminado", "success"); }
    catch { toast("No se pudo eliminar el producto", "error"); }
  }

  async function finish() {
    if (!list || !pending.length) return;
    setBusy(true);
    try { await completeList(list.id); toast("Lista completada", "success"); await load(); }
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
    <section aria-live="polite">{pending.length === 0 && omitted.length === 0 ? <Empty /> : <><div className="mb-1 flex items-center justify-between border-b border-app-border pb-2 sm:mb-2 sm:pb-3"><h2 className="font-serif text-xl font-bold tracking-tight text-app-text sm:text-2xl">Pendientes</h2><span className="rounded-full bg-app-surface-strong px-3 py-1 text-sm font-bold text-app-primary">{pending.length}</span></div><div className="max-h-[52dvh] overflow-y-auto overscroll-contain pr-1 [-webkit-overflow-scrolling:touch] md:max-h-[28rem]">{groupedPending.map(({ category, items: categoryItems }) => <div key={category}><h3 className="sticky top-0 z-10 border-b border-app-border bg-app-bg/95 px-1 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-app-accent backdrop-blur">{categoryLabels[category]}</h3>{categoryItems.map((item) => <ItemRow key={item.id} item={item} isPurchasing={purchasingId === item.id} onInfo={setDetailItem} onStatus={(status) => void changeStatus(item, status)} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div>)}{omitted.length > 0 && <div className="mt-3"><h3 className="sticky top-0 z-10 border-b border-app-border bg-app-bg/95 px-1 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-app-text-muted backdrop-blur">Omitidos por ahora</h3>{omitted.map((item) => <ItemRow key={item.id} item={item} isPurchasing={purchasingId === item.id} onInfo={setDetailItem} onStatus={(status) => void changeStatus(item, status)} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div>}</div></>}</section>
    {pending.length > 0 && <button onClick={() => void finish()} disabled={busy} className="mt-8 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-app-primary px-4 py-3 text-sm font-bold uppercase tracking-[0.12em] text-app-primary hover:bg-app-primary-strong hover:text-app-on-strong disabled:opacity-50"><Check size={18} /> Terminé el mandado</button>}
    {sheet && <ItemSheet mode={sheet.mode} item={sheet.item} busy={busy} onClose={() => setSheet(null)} onSave={saveItems} />}
    {detailItem && <ItemDetails item={detailItem} onClose={() => setDetailItem(null)} onEdit={() => { setDetailItem(null); setSheet({ mode: "edit", item: detailItem }); }} onStatus={(status) => { void changeStatus(detailItem, status); setDetailItem(null); }} />}
  </div>;
}

function ItemRow({ item, isPurchasing = false, onInfo, onStatus, onDelete, onEdit }: { item: ShoppingItem; isPurchasing?: boolean; onInfo: (item: ShoppingItem) => void; onStatus: (status: PurchaseStatus) => void; onDelete: (item: ShoppingItem) => void; onEdit: (item: ShoppingItem) => void }) {
  const [swiped, setSwiped] = useState(false);
  const startX = useRef<number | null>(null);
  const moved = useRef(false);
  const status = getStatus(item);
  const purchased = status === "purchased";
  const omitted = status === "omitted";
  function onTouchStart(event: React.TouchEvent) { startX.current = event.touches[0].clientX; moved.current = false; }
  function onTouchMove(event: React.TouchEvent) { if (startX.current !== null && Math.abs(event.touches[0].clientX - startX.current) > 10) moved.current = true; }
  function onTouchEnd(event: React.TouchEvent) { if (startX.current !== null) { const delta = event.changedTouches[0].clientX - startX.current; if (delta < -45) setSwiped(true); if (delta > 45) setSwiped(false); } startX.current = null; }
  const runAction = (action: () => void) => { setSwiped(false); action(); };
  return <div className="relative overflow-hidden border-b border-app-border"><div className="absolute inset-y-0 right-0 flex w-28 items-stretch"><button type="button" onClick={() => runAction(() => onStatus(purchased ? "pending" : omitted ? "pending" : "purchased"))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-success text-app-on-strong disabled:opacity-70" disabled={isPurchasing} aria-label={purchased ? `Marcar ${item.name} como pendiente` : omitted ? `Devolver ${item.name} a pendientes` : "Marcar como comprado"}>{purchased || omitted ? <RotateCcw size={15} /> : <Check size={15} />}<span className="text-[9px] font-bold uppercase">{purchased || omitted ? "Volver" : "Listo"}</span></button><button type="button" onClick={() => runAction(() => onEdit(item))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-primary text-app-on-strong" aria-label={`Editar ${item.name}`}><Pencil size={15} /><span className="text-[9px] font-bold uppercase">Editar</span></button><button type="button" onClick={() => runAction(() => onDelete(item))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-accent text-app-on-strong" aria-label={`Eliminar ${item.name}`}><Trash2 size={15} /><span className="text-[9px] font-bold uppercase">Borrar</span></button></div><article aria-busy={isPurchasing} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} className={`relative bg-app-bg px-1 py-2 transition-transform duration-200 ${isPurchasing ? "pointer-events-none animate-purchase-out" : swiped ? "-translate-x-28" : "translate-x-0"}`}><div className="flex min-h-9 items-center gap-2"><button type="button" disabled={isPurchasing} onClick={() => onStatus(omitted ? "pending" : purchased ? "pending" : "purchased")} aria-label={`Marcar ${item.name} como ${purchased ? "pendiente" : omitted ? "pendiente" : "comprado"}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-app-primary transition-transform hover:bg-app-surface-muted active:scale-90 disabled:pointer-events-none">{isPurchasing ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-app-success text-app-on-strong animate-purchase-check"><Check size={13} /></span> : purchased ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-app-success text-app-on-strong"><Check size={13} /></span> : omitted ? <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-app-text-muted"><CircleOff size={12} /></span> : <span className="h-5 w-5 rounded-full border-2 border-app-primary" />}</button><button type="button" onClick={() => { if (moved.current) { moved.current = false; return; } onInfo(item); }} className={`min-w-0 flex-1 truncate text-left text-sm font-semibold ${purchased || omitted ? "text-app-text-muted" : "text-app-text"} ${purchased ? "line-through" : ""}`} aria-label={`Ver información de ${item.name}`}>{item.name}</button><button type="button" onClick={() => onEdit(item)} className="hidden rounded-lg p-1.5 text-app-text-muted transition-transform active:scale-90 hover:bg-app-surface-muted hover:text-app-primary sm:inline-flex" aria-label={`Editar ${item.name}`}><Pencil size={15} /></button><button type="button" onClick={() => onDelete(item)} className="hidden rounded-lg p-1.5 text-app-text-muted transition-transform active:scale-90 hover:bg-app-accent/10 hover:text-app-accent sm:inline-flex" aria-label={`Eliminar ${item.name}`}><Trash2 size={16} /></button></div></article></div>;
}

function ItemDetails({ item, onClose, onEdit, onStatus }: { item: ShoppingItem; onClose: () => void; onEdit: () => void; onStatus: (status: PurchaseStatus) => void }) {
  const quantity = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  const status = getStatus(item);
  const addedBy = item.added_by_profile?.display_name ?? "Alguien";
  const purchasedBy = item.purchased_by_profile?.display_name ?? "Alguien";
  const statusLabel = status === "purchased" ? "Comprado" : status === "omitted" ? "Omitido" : "Pendiente";
  return typeof document === "undefined" ? null : createPortal(<div className="fixed inset-0 z-[60] flex items-center justify-center bg-app-text/35 p-4 backdrop-blur-xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="product-details-title"><div className="animate-modal-in max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-app-bg p-6 shadow-2xl ring-4 ring-app-primary/10 sm:p-7"><div className="mb-6 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-app-accent">Información del producto</p><h2 id="product-details-title" className="mt-1 font-serif text-3xl font-bold tracking-tight text-app-text">{item.name}</h2></div><button type="button" onClick={onClose} aria-label="Cerrar" className="transition-transform active:scale-90"><X /></button></div><dl className="divide-y divide-app-border rounded-2xl border border-app-border bg-app-surface"><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Estado</dt><dd className="text-right text-sm font-semibold text-app-text">{statusLabel}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Categoría</dt><dd className="text-right text-sm font-semibold text-app-text">{categoryLabels[item.category]}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Cantidad</dt><dd className="text-right text-sm font-semibold text-app-text">{quantity}</dd></div><div className="flex items-start justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Nota</dt><dd className="max-w-[65%] text-right text-sm font-semibold text-app-text">{item.note || "Sin notas"}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Agregado por</dt><dd className="text-right text-sm font-semibold text-app-text">{addedBy}<span className="block text-xs font-normal text-app-text-muted">{formatDate(item.created_at)}</span></dd></div>{status === "purchased" && <div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Comprado por</dt><dd className="text-right text-sm font-semibold text-app-text">{purchasedBy}<span className="block text-xs font-normal text-app-text-muted">{formatDate(item.purchased_at)}</span></dd></div>}</dl><div className="mt-6 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={onEdit} className="flex-1 rounded-xl border-2 border-app-primary px-4 py-3 text-sm font-bold text-app-primary transition hover:bg-app-primary hover:text-app-on-strong">Editar producto</button>{status === "pending" && <><button type="button" onClick={() => onStatus("omitted")} className="flex-1 rounded-xl border-2 border-app-border px-4 py-3 text-sm font-bold text-app-text-muted transition hover:border-app-accent hover:text-app-accent">Omitir</button><button type="button" onClick={() => onStatus("purchased")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong transition hover:brightness-95">Marcar como listo</button></>}{status === "omitted" && <button type="button" onClick={() => onStatus("pending")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong">Volver a pendientes</button>}{status === "purchased" && <button type="button" onClick={() => onStatus("pending")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong">Volver a pendientes</button>}</div></div></div>, document.body);
}

function ItemSheet({ mode, item, busy, onClose, onSave }: { mode: "add" | "edit"; item?: ShoppingItem; busy: boolean; onClose: () => void; onSave: (drafts: ItemDraft[]) => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pieza");
  const [category, setCategory] = useState<ItemCategory | "">(item?.category ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [validation, setValidation] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const names = mode === "add" ? name.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean) : [name.trim()];
    if (!names.length) return setValidation("Escribe al menos un producto.");
    if (names.some((entry) => entry.length > 120)) return setValidation("Cada producto puede tener hasta 120 caracteres.");
    setValidation("");
    void onSave(names.map((entry) => mode === "add" ? { name: entry, ...inferProductDetails(entry) } : { name: entry, quantity: quantity.trim() || null, unit, category: category || inferProductDetails(entry).category, note: note.trim() }));
  }

  return typeof document === "undefined" ? null : createPortal(<div className="fixed inset-0 z-[60] flex items-center justify-center bg-app-text/15 p-4 backdrop-blur-[2px] animate-modal-overlay-in sm:p-5" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><form onSubmit={submit} className="animate-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-app-bg p-6 shadow-2xl ring-4 ring-app-primary/10"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-app-accent">{mode === "edit" ? "Editar" : "Nuevo producto"}</p><h2 id="sheet-title" className="mt-1 font-serif text-2xl font-bold text-app-text">{mode === "edit" ? "Ajusta el producto" : "¿Qué falta en casa?"}</h2></div><button type="button" onClick={onClose} aria-label="Cerrar" className="transition-transform active:scale-90"><X /></button></div><label className="block text-sm font-bold text-app-text"><span className="sr-only">Producto</span><span className="flex items-start gap-3 rounded-2xl border-2 border-app-border bg-app-surface px-4 py-4 shadow-sm transition focus-within:border-app-primary focus-within:shadow-md"><Search size={22} className="mt-0.5 shrink-0 text-app-primary" />{mode === "add" ? <textarea autoFocus rows={3} maxLength={800} value={name} onChange={(event) => { setName(event.target.value); setValidation(""); }} className="min-h-24 min-w-0 flex-1 resize-none bg-transparent text-base font-normal leading-7 text-app-text outline-none placeholder:text-app-text-muted" placeholder="Escribe un producto por línea…" /> : <input autoFocus maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setValidation(""); }} className="min-w-0 flex-1 bg-transparent text-base font-normal text-app-text outline-none placeholder:text-app-text-muted" placeholder="Escribe algo para la lista…" />}</span></label>{mode === "edit" && <><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Cantidad<input value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Ej. 2" className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Unidad<select value={unit} onChange={(event) => setUnit(event.target.value)} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="pieza">Pieza</option><option value="paquete">Paquete</option><option value="kg">Kg</option><option value="litro">Litro</option><option value="botella">Botella</option><option value="caja">Caja</option><option value="bolsa">Bolsa</option></select></label></div><label className="mt-3 block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Categoría<select value={category} onChange={(event) => setCategory(event.target.value as ItemCategory | "")} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="">Automática</option>{categories.map((entry) => <option key={entry} value={entry}>{categoryLabels[entry]}</option>)}</select></label><label className="mt-3 block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Nota rápida<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={160} placeholder="Marca, tamaño o presentación" className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label></>}{validation && <p className="mt-3 text-sm text-app-accent">{validation}</p>}<button type="submit" disabled={busy || !name.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong px-4 py-3.5 font-bold text-app-on-strong transition-transform active:scale-[0.98] disabled:opacity-60">{busy && <LoaderCircle className="animate-spin" size={18} />} {mode === "edit" ? "Guardar" : "Agregar a la lista"}</button></form></div>, document.body);
}

function getStatus(item: ShoppingItem): PurchaseStatus { return item.status ?? (item.is_purchased ? "purchased" : "pending"); }
function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : ""; }
function Loading() { return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" size={28} /></div>; }
function Empty() { return <div className="bg-app-surface-muted/50 px-5 py-8 text-center sm:border-y-2 sm:border-dashed sm:border-app-success/50 sm:px-6 sm:py-20"><ShoppingCart className="mx-auto mb-2 text-app-success sm:mb-3" size={30} strokeWidth={1.5} /><h2 className="font-serif text-xl font-bold text-app-text sm:text-2xl">La lista está tranquila</h2><p className="mt-1 text-sm text-app-text-muted sm:mt-2">Agrega eso que ya se está acabando en casa.</p></div>; }
