"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, CircleOff, CirclePlus, LoaderCircle, Pencil, RotateCcw, Search, Send, ShoppingCart, Trash2, X } from "lucide-react";
import { addItem, completeList, getActiveList, getItems, learnHouseholdProduct, parseAiItems, removeItem, reuseList, searchHouseholdProducts, setItemStatus, updateItem } from "@/lib/api";
import { cleanCapturedProductName, combineProductNotes, extractExplicitProductDetails, extractVariantNote, inferProductDetails, normalizeProductName, parseLocalProducts, splitProductText } from "@/lib/product-utils";
import type { AiItem, HouseholdProduct, HouseholdProductInput, ItemCategory, ItemDraft, PurchaseStatus } from "@/lib/types";
import { buildShoppingMessage, shareShoppingMessage } from "@/lib/share-list";
import { categories, categoryLabels, type Household, type ShoppingItem, type ShoppingList } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { AiItemsPreview } from "@/components/ai-items-preview";
import { HouseholdSetup } from "@/components/household-setup";
import { VoiceRecorderButton } from "@/components/voice-recorder-button";
import { ReplenishmentPlanner } from "@/components/replenishment-planner";
import { DeleteButton } from "@/components/ui/delete-button";

const defaultFrequentProducts = ["Leche", "Tortillas", "Huevo", "Agua", "Papel de baño"];

export function MandadoPage() {
  const { toast, categoryOrder, shoppingMode, setShoppingMode, online } = useApp();
  const [userId, setUserId] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<{ mode: "add" | "edit"; item?: ShoppingItem } | null>(null);
  const [voiceText, setVoiceText] = useState("");
  const [voiceSessionId, setVoiceSessionId] = useState(0);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceStopSignal, setVoiceStopSignal] = useState(0);
  const [detailItem, setDetailItem] = useState<ShoppingItem | null>(null);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [shoppingSessionTotal, setShoppingSessionTotal] = useState(0);
  const [shoppingUndo, setShoppingUndo] = useState<{ itemId: string; previousStatus: PurchaseStatus; label: string } | null>(null);
  const [frequentProducts, setFrequentProducts] = useState<string[]>(defaultFrequentProducts);
  const [setupRequired, setSetupRequired] = useState(false);
  const loadInFlight = useRef(false);
  const queuedLoad = useRef(false);
  const shoppingUndoTimer = useRef<number | null>(null);
  const itemFetchEpoch = useRef(0);
  const itemMutationInFlight = useRef(false);
  const itemPollInFlight = useRef(false);
  const shoppingSessionItemIds = useRef<Set<string>>(new Set());
  const shoppingSessionInitialized = useRef(false);
  const householdId = household?.id;
  const listId = list?.id;

  async function withItemMutation<T>(operation: () => Promise<T>): Promise<T> {
    itemMutationInFlight.current = true;
    itemFetchEpoch.current += 1;
    try { return await operation(); }
    finally { itemMutationInFlight.current = false; }
  }

  function openAddSheet() {
    if (voiceRecording) return;
    setVoiceText("");
    setVoiceSessionId(0);
    setSheet({ mode: "add" });
  }

  function startVoiceInput() {
    setVoiceText("");
    setVoiceSessionId((current) => current + 1);
    setSheet({ mode: "add" });
  }

  function closeInputSheet() {
    setVoiceStopSignal((current) => current + 1);
    setVoiceText("");
    setVoiceSessionId(0);
    setSheet(null);
  }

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
      setError("No pudimos cargar tu lista. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      loadInFlight.current = false;
      setLoading(false);
      if (queuedLoad.current) { queuedLoad.current = false; void load(); }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!householdId) return;
    try {
      const frequentProductsKey = `markelyst-${householdId}-frequent-products`;
      const saved = JSON.parse(window.localStorage.getItem(frequentProductsKey) ?? "[]") as unknown;
      if (Array.isArray(saved)) setFrequentProducts([...new Set([...saved.filter((entry): entry is string => typeof entry === "string"), ...defaultFrequentProducts])].slice(0, 10));
    } catch { /* usa los accesos predeterminados */ }
  }, [householdId]);

  useEffect(() => {
    if (!shoppingMode) return;
    type WakeLockHandle = { release: () => Promise<void> };
    let wakeLock: WakeLockHandle | null = null;
    let informed = false;
    const requestWakeLock = async () => {
      const wakeLockApi = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockHandle> } }).wakeLock;
      if (!wakeLockApi) { if (!informed) { toast("Este navegador no permite mantener la pantalla activa", "info"); informed = true; } return; }
      try { wakeLock = await wakeLockApi.request("screen"); } catch { /* el sistema puede bloquearlo por batería */ }
    };
    const onVisibilityChange = () => { if (document.visibilityState === "visible") void requestWakeLock(); };
    void requestWakeLock();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => { document.removeEventListener("visibilitychange", onVisibilityChange); if (wakeLock) void wakeLock.release(); };
  }, [shoppingMode, toast]);

  useEffect(() => {
    const refreshList = () => void load();
    window.addEventListener("refresh-list", refreshList);
    return () => window.removeEventListener("refresh-list", refreshList);
  }, [load]);

  useEffect(() => {
    if (!listId || !householdId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || itemMutationInFlight.current || itemPollInFlight.current) return;
      itemPollInFlight.current = true;
      const requestEpoch = itemFetchEpoch.current;
      void getItems(listId, true)
        .then((nextItems) => {
          if (requestEpoch === itemFetchEpoch.current && !itemMutationInFlight.current) setItems(nextItems);
        })
        .catch(() => undefined)
        .finally(() => { itemPollInFlight.current = false; });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [householdId, listId]);

  const pending = useMemo(() => items.filter((item) => getStatus(item) === "pending"), [items]);
  const omitted = useMemo(() => items.filter((item) => getStatus(item) === "omitted"), [items]);
  const groupedPending = useMemo(() => categoryOrder.map((category) => ({ category, items: pending.filter((item) => item.category === category) })).filter((group) => group.items.length), [categoryOrder, pending]);

  useEffect(() => {
    if (!shoppingMode) {
      shoppingSessionInitialized.current = false;
      shoppingSessionItemIds.current.clear();
      setShoppingSessionTotal(0);
      setShoppingUndo(null);
      return;
    }
    if (loading) return;
    if (!shoppingSessionInitialized.current) {
      shoppingSessionItemIds.current = new Set(pending.map((item) => item.id));
      shoppingSessionInitialized.current = true;
      setShoppingSessionTotal(shoppingSessionItemIds.current.size);
    }
  }, [loading, shoppingMode, pending]);

  const shoppingSessionCompleted = useMemo(() => {
    if (!shoppingMode) return 0;
    const purchasedIds = new Set(items.filter((item) => getStatus(item) === "purchased").map((item) => item.id));
    return [...shoppingSessionItemIds.current].filter((itemId) => purchasedIds.has(itemId)).length;
  }, [items, shoppingMode]);

  useEffect(() => () => {
    if (shoppingUndoTimer.current) window.clearTimeout(shoppingUndoTimer.current);
  }, []);

  function rememberProduct(name: string) {
    const next = [name, ...frequentProducts.filter((entry) => normalizeProductName(entry) !== normalizeProductName(name))].slice(0, 10);
    setFrequentProducts(next);
    if (householdId) window.localStorage.setItem(`markelyst-${householdId}-frequent-products`, JSON.stringify(next));
  }

  async function quickAdd(name: string) {
    if (!list || busy) return;
    if (items.some((item) => getStatus(item) !== "purchased" && normalizeProductName(item.name) === normalizeProductName(name))) {
      toast("Ese producto ya está en la lista", "info");
      return;
    }
    setBusy(true);
    try {
      const item = await withItemMutation(() => addItem(list.id, { name, ...inferProductDetails(name) }));
      void learnHouseholdProduct({ alias: name, canonical_name: name, quantity: item.quantity ?? "1", unit: item.unit, category: item.category, note: item.note ?? "" }).catch(() => undefined);
      setItems(await getItems(list.id, true));
      rememberProduct(name);
      toast(`${name} agregado`, "success", { label: "Deshacer", onClick: () => void undoAddedItems([item.id]) });
    }
    catch { toast("No se pudo agregar el producto", "error"); }
    finally { setBusy(false); }
  }

  async function saveItems(drafts: ItemDraft[], learned: HouseholdProductInput[] = []) {
    if (!userId || !list) return;
    setBusy(true);
    try {
      if (sheet?.mode === "edit" && sheet.item) {
        const duplicate = items.some((entry) => entry.id !== sheet.item?.id && getStatus(entry) !== "purchased" && normalizeProductName(entry.name) === normalizeProductName(drafts[0].name));
        if (duplicate) { toast("Ese producto ya está en la lista", "error"); return; }
        await withItemMutation(() => updateItem(sheet.item!.id, drafts[0]));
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
        const insertedItems = await withItemMutation(() => Promise.all(uniqueDrafts.map((draft) => addItem(list.id, draft))));
        await Promise.all(insertedItems.map((item) => {
          const learnedEntry = learned.find((entry) => normalizeProductName(entry.canonical_name) === normalizeProductName(item.name));
          return learnHouseholdProduct(learnedEntry ?? { alias: item.name, canonical_name: item.name, quantity: item.quantity ?? "1", unit: item.unit, category: item.category, note: item.note ?? "" }).catch(() => undefined);
        }));
        uniqueDrafts.forEach((draft) => rememberProduct(draft.name));
        if (uniqueDrafts.length !== drafts.length) toast("Omití productos repetidos", "success");
        else toast(uniqueDrafts.length === 1 ? "Producto agregado" : `${uniqueDrafts.length} productos agregados`, "success", { label: "Deshacer", onClick: () => void undoAddedItems(insertedItems.map((item) => item.id)) });
      }
      setItems(await getItems(list.id, true));
      closeInputSheet();
    } catch { toast("No se pudo guardar el producto", "error"); } finally { setBusy(false); }
  }

  async function undoAddedItems(itemIds: string[]) {
    try {
      await withItemMutation(() => Promise.all(itemIds.map((itemId) => removeItem(itemId))));
      if (list) setItems(await getItems(list.id, true));
      toast("Productos quitados", "info");
    } catch { toast("No se pudieron deshacer los productos", "error"); }
  }

  async function changeStatus(item: ShoppingItem, status: PurchaseStatus) {
    if (!online) {
      toast("Sin conexión. Vuelve a conectarte para actualizar la lista.", "error");
      return;
    }
    if (status === "purchased" && purchasingId) return;
    const previousStatus = getStatus(item);
    const nextPending = shoppingMode && status === "purchased" ? pending.find((entry) => entry.id !== item.id) : undefined;
    try {
      const updated = await withItemMutation(() => setItemStatus(item.id, status));
      if (status !== previousStatus) navigator.vibrate?.(12);
      if (status === "purchased") {
        setPurchasingId(item.id);
        await new Promise((resolve) => window.setTimeout(resolve, 360));
      }
      setItems((current) => current.map((entry) => entry.id === item.id ? updated : entry));
      const message = status === "omitted" ? "Producto omitido por ahora" : status === "purchased" ? "Producto enviado al historial" : "Producto devuelto a pendientes";
      if (shoppingMode) {
        if (shoppingUndoTimer.current) window.clearTimeout(shoppingUndoTimer.current);
        setShoppingUndo({ itemId: updated.id, previousStatus, label: item.name });
        shoppingUndoTimer.current = window.setTimeout(() => setShoppingUndo(null), 5000);
        toast(message, "success");
        if (nextPending) {
          window.setTimeout(() => {
            const nextButton = document.getElementById(`shopping-action-${nextPending.id}`) as HTMLButtonElement | null;
            nextButton?.scrollIntoView({ behavior: "smooth", block: "center" });
            nextButton?.focus({ preventScroll: true });
          }, 420);
        }
      } else {
        toast(message, "success", { label: "Deshacer", onClick: () => void undoStatus(updated.id, previousStatus) });
      }
    } catch { toast("No se pudo actualizar el producto", "error"); }
    finally { if (status === "purchased") setPurchasingId(null); }
  }

  async function undoStatus(itemId: string, status: PurchaseStatus) {
    if (!online) {
      toast("Sin conexión. Vuelve a conectarte para deshacer.", "error");
      return;
    }
    setShoppingUndo(null);
    try { const restored = await withItemMutation(() => setItemStatus(itemId, status)); setItems((current) => current.map((entry) => entry.id === itemId ? restored : entry)); toast("Acción deshecha", "info"); }
    catch { toast("No se pudo deshacer la acción", "error"); }
  }

  async function undoShoppingChange() {
    const action = shoppingUndo;
    if (!action) return;
    if (shoppingUndoTimer.current) window.clearTimeout(shoppingUndoTimer.current);
    await undoStatus(action.itemId, action.previousStatus);
  }

  async function deleteItem(item: ShoppingItem, confirmed = false) {
    if (!confirmed && !window.confirm(`¿Eliminar "${item.name}" de la lista?`)) return;
    try {
      await withItemMutation(() => removeItem(item.id));
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      toast("Producto eliminado", "success", { label: "Deshacer", onClick: () => void undoDelete(item) });
    }
    catch { toast("No se pudo eliminar el producto", "error"); }
  }

  async function undoDelete(item: ShoppingItem) {
    if (!list) return;
    try { const restored = await withItemMutation(() => addItem(list.id, { name: item.name, quantity: item.quantity, unit: item.unit, category: item.category, note: item.note ?? "" })); setItems((current) => [...current, restored]); toast("Producto restaurado", "success"); }
    catch { toast("No se pudo restaurar el producto", "error"); }
  }

  async function finish() {
    if (!list || !pending.length) return;
    if (!window.confirm("¿Cerrar esta lista? Podrás restaurarla como un nuevo mandado desde Deshacer durante unos segundos.")) return;
    const sourceListId = list.id;
    setBusy(true);
    try { await withItemMutation(() => completeList(sourceListId)); await load(); toast("Lista completada", "success", { label: "Deshacer", onClick: () => void undoFinish(sourceListId) }); }
    catch { toast("No se pudo cerrar la lista", "error"); } finally { setBusy(false); }
  }

  async function undoFinish(sourceListId: string) {
    setBusy(true);
    try { await withItemMutation(() => reuseList(sourceListId)); await load(); toast("Lista restaurada como mandado activo", "success"); }
    catch { toast("No se pudo restaurar la lista", "error"); }
    finally { setBusy(false); }
  }

  if (loading) return <Loading />;
  if (setupRequired) return <HouseholdSetup onReady={() => { setSetupRequired(false); void load(); }} />;
  async function goToStore() {
    if (!pending.length) return;
    const result = await shareShoppingMessage(buildShoppingMessage(list?.title ?? "El mandado", pending, categoryOrder, categoryLabels));
    if (result === "whatsapp") toast("Abriendo WhatsApp con la lista", "info");
  }

  return <div className={`animate-page-enter ${shoppingMode ? "shopping-mode" : ""}`}>
    <div className="mb-3 flex flex-col justify-between gap-2 pb-2 sm:mb-6 sm:gap-4 sm:border-b sm:border-app-border sm:pb-4 sm:flex-row sm:items-end">
      <div className="flex min-w-0 items-start justify-between gap-3"><div><p className="mb-1 text-[11px] font-bold uppercase tracking-[0.22em] text-app-accent sm:mb-2 sm:text-xs">Semana en curso</p><h1 className="font-serif text-4xl font-bold tracking-[-0.04em] text-app-text sm:text-5xl md:text-6xl">El mandado</h1><p className="mt-1 max-w-md text-sm leading-6 text-app-text-muted sm:mt-2">{pending.length ? `${pending.length} ${pending.length === 1 ? "pendiente" : "pendientes"}` : "Todo al día"} · {list?.title}</p></div><button type="button" onClick={() => setShoppingMode(!shoppingMode)} aria-pressed={shoppingMode} aria-label={shoppingMode ? "Desactivar modo compra" : "Activar modo compra"} title={shoppingMode ? "Desactivar modo compra" : "Activar modo compra"} className={`mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-95 ${shoppingMode ? "border-app-primary-strong bg-app-primary-strong text-app-on-strong shadow-md" : "border-app-border bg-app-surface text-app-text-muted hover:border-app-primary hover:text-app-primary"}`}><ShoppingCart size={21} /></button></div>
    </div>
    {error && <div className="mb-5 flex items-center justify-between rounded-xl bg-app-accent/10 px-4 py-3 text-sm text-app-accent"><span>{error}</span><button onClick={() => setError("")} aria-label="Cerrar aviso">×</button></div>}
    {shoppingMode && <div className="sticky top-0 z-20 mb-3 flex items-center gap-2 rounded-2xl border border-app-primary/20 bg-app-primary/10 px-3 py-2.5 shadow-sm backdrop-blur"><ShoppingCart size={16} className="shrink-0 text-app-primary" /><p className="min-w-0 text-xs font-bold text-app-primary"><span className="block">Modo compra</span><span className="block truncate text-[11px] font-medium text-app-text-muted">Toca Listo a la derecha · el siguiente se enfoca solo</span></p></div>}
    <div className="mb-4 sm:mb-6"><div className="group -mx-2 flex min-h-14 items-center gap-1 rounded-2xl border-2 border-app-border bg-app-surface px-3 py-2 shadow-sm transition hover:border-app-primary hover:shadow-md focus-within:border-app-primary sm:mx-0 sm:w-full sm:px-4"><button type="button" onClick={openAddSheet} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-2 text-left active:scale-[0.99]"><Search size={20} className="shrink-0 text-app-primary" /><span className="min-w-0 flex-1 truncate text-sm font-semibold text-app-text-muted">¿Qué falta en casa?</span></button><VoiceRecorderButton stopSignal={voiceStopSignal} onStart={startVoiceInput} onTranscriptChange={setVoiceText} onRecordingChange={setVoiceRecording} onError={(message) => toast(message, "error")} onLimitReached={() => toast("Llegaste al máximo de 1 minuto", "info")} /><button type="button" onClick={openAddSheet} aria-label="Agregar producto" title="Agregar producto" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-app-primary transition active:scale-95"><CirclePlus size={21} className="transition-transform group-hover:rotate-90" /></button></div><details className="group mt-1"><summary className="flex min-h-8 cursor-pointer list-none items-center justify-between rounded-xl px-1 text-xs font-semibold text-app-text-muted hover:text-app-primary"><span>Agregar rápido</span><ChevronDown size={16} className="transition-transform group-open:rotate-180" /></summary><div className="mt-1 flex gap-2 overflow-x-auto pb-1"><span className="sr-only">Productos frecuentes</span>{frequentProducts.map((product) => <button type="button" key={product} disabled={busy} onClick={() => void quickAdd(product)} className="min-h-10 shrink-0 rounded-full border border-app-border bg-app-surface px-3 py-2 text-xs font-semibold text-app-text transition hover:border-app-primary hover:text-app-primary disabled:opacity-50">{product}</button>)}</div></details>{list?.note && <p className="mt-1 text-xs text-app-text-muted">{list.note}</p>}</div>
    {list && <ReplenishmentPlanner listId={list.id} onItemsAdded={async () => setItems(await getItems(list.id, true))} />}
    <section aria-live="polite">{pending.length === 0 && omitted.length === 0 ? <Empty /> : <><div className="mb-1 flex items-center justify-between border-b border-app-border pb-1 sm:mb-2 sm:pb-2"><h2 className="font-serif text-xl font-bold tracking-tight text-app-text sm:text-2xl">Pendientes</h2><div className="flex items-center gap-2">{pending.length > 0 && !shoppingMode && <button type="button" onClick={() => void goToStore()} title="Mandar la lista por WhatsApp" className="flex min-h-9 items-center gap-1.5 rounded-full bg-app-primary-strong px-3 text-xs font-bold text-app-on-strong shadow-sm transition active:scale-95"><Send size={14} /> Voy al súper</button>}<span className="rounded-full bg-app-surface-strong px-3 py-1 text-sm font-bold text-app-primary">{pending.length}</span></div></div><div className="space-y-1 pr-1">{groupedPending.map(({ category, items: categoryItems }) => <div key={category}><h3 className="sticky top-[5.5rem] z-10 border-b border-app-border bg-app-bg/95 px-1 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-app-accent backdrop-blur">{categoryLabels[category]}</h3>{categoryItems.map((item) => <ItemRow key={item.id} item={item} shoppingMode={shoppingMode} online={online} isPurchasing={purchasingId === item.id} onInfo={setDetailItem} onStatus={(status) => void changeStatus(item, status)} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div>)}{omitted.length > 0 && <div className="mt-2"><h3 className="sticky top-[5.5rem] z-10 border-b border-app-border bg-app-bg/95 px-1 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-app-text-muted backdrop-blur">Omitidos por ahora</h3>{omitted.map((item) => <ItemRow key={item.id} item={item} shoppingMode={shoppingMode} online={online} isPurchasing={purchasingId === item.id} onInfo={setDetailItem} onStatus={(status) => void changeStatus(item, status)} onDelete={deleteItem} onEdit={(entry) => setSheet({ mode: "edit", item: entry })} />)}</div>}</div></>}</section>
    {pending.length > 0 && <button onClick={() => void finish()} disabled={busy} className={`mt-5 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-app-primary px-4 py-3 text-sm font-bold uppercase tracking-[0.12em] text-app-primary hover:bg-app-primary-strong hover:text-app-on-strong disabled:opacity-50 ${shoppingMode ? "mb-32" : ""}`}><Check size={18} /> Terminé el mandado</button>}
    {shoppingMode && <div aria-hidden="true" className="h-28" />}
    {shoppingMode && <ShoppingModeFooter completed={shoppingSessionCompleted} total={shoppingSessionTotal} undo={shoppingUndo} online={online} onUndo={() => void undoShoppingChange()} onExit={() => setShoppingMode(false)} />}
    {sheet && <ItemSheet mode={sheet.mode} item={sheet.item} existingItems={items.map(({ name, status }) => ({ name, status }))} busy={busy} voiceText={voiceText} voiceSessionId={voiceSessionId} voiceRecording={voiceRecording} onClose={closeInputSheet} onSave={saveItems} />}
    {detailItem && <ItemDetails item={detailItem} onClose={() => setDetailItem(null)} onEdit={() => { setDetailItem(null); setSheet({ mode: "edit", item: detailItem }); }} onStatus={(status) => { void changeStatus(detailItem, status); setDetailItem(null); }} />}
  </div>;
}

function ShoppingModeFooter({ completed, total, undo, online, onUndo, onExit }: { completed: number; total: number; undo: { label: string } | null; online: boolean; onUndo: () => void; onExit: () => void }) {
  const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return <div className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-lg"><div className="pointer-events-auto rounded-2xl border border-app-border bg-app-bg/95 p-3 shadow-xl backdrop-blur"><div className="flex items-center gap-3"><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2 text-xs font-bold text-app-text"><span>{total > 0 && completed >= total ? "Mandado completo" : `${completed} de ${total} listos`}</span><span className="text-app-primary">{percent}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-app-surface-muted" role="progressbar" aria-label="Progreso del mandado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span className="block h-full rounded-full bg-app-success transition-[width] duration-300" style={{ width: `${percent}%` }} /></div></div><button type="button" onClick={onExit} className="min-h-11 shrink-0 rounded-xl border border-app-primary/30 bg-app-surface px-3 text-xs font-bold text-app-primary active:scale-95">Salir</button></div>{!online && <p className="mt-2 text-xs font-semibold text-app-accent">Sin conexión · no se pueden marcar productos</p>}{undo && <div className="mt-2 flex items-center justify-between gap-2 border-t border-app-border pt-2"><span className="min-w-0 truncate text-xs text-app-text-muted">{undo.label} actualizado</span><button type="button" onClick={onUndo} className="min-h-10 shrink-0 rounded-xl bg-app-primary-strong px-3 text-xs font-bold text-app-on-strong active:scale-95">Deshacer</button></div>}</div></div>;
}

function ItemRow({ item, shoppingMode = false, online = true, isPurchasing = false, onInfo, onStatus, onDelete, onEdit }: { item: ShoppingItem; shoppingMode?: boolean; online?: boolean; isPurchasing?: boolean; onInfo: (item: ShoppingItem) => void; onStatus: (status: PurchaseStatus) => void; onDelete: (item: ShoppingItem, confirmed?: boolean) => void; onEdit: (item: ShoppingItem) => void }) {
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
  const quantityLabel = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  const addedBy = item.added_by_profile?.display_name ?? "Alguien";
  const nextStatus = purchased || omitted ? "pending" : "purchased";
  const nextLabel = purchased || omitted ? "Volver" : "Listo";
  const statusButton = <button id={shoppingMode ? `shopping-action-${item.id}` : undefined} type="button" disabled={isPurchasing || !online} onClick={() => onStatus(nextStatus)} aria-label={`Marcar ${item.name} como ${purchased || omitted ? "pendiente" : "comprado"}`} title={!online ? "Conéctate para actualizar" : undefined} className={shoppingMode ? "flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl bg-app-success text-app-on-strong shadow-sm transition-transform active:scale-95 disabled:pointer-events-none disabled:opacity-50" : "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-app-primary transition-transform hover:bg-app-surface-muted active:scale-90 disabled:pointer-events-none disabled:opacity-50"}>{isPurchasing ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-app-success text-app-on-strong animate-purchase-check"><Check size={13} /></span> : purchased ? <span className="flex h-5 w-5 items-center justify-center rounded-full bg-app-success text-app-on-strong"><Check size={13} /></span> : omitted ? <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-app-text-muted"><CircleOff size={12} /></span> : <span className={shoppingMode ? "flex h-7 w-7 items-center justify-center rounded-full border-2 border-app-on-strong" : "h-5 w-5 rounded-full border-2 border-app-primary"}>{shoppingMode && <Check size={16} />}</span>}{shoppingMode && <span className="text-[10px] font-extrabold uppercase tracking-wide">{nextLabel}</span>}</button>;
  return <div className="relative overflow-hidden border-b border-app-border">{!shoppingMode && <div className="absolute inset-y-0 right-0 flex w-28 items-stretch"><button type="button" onClick={() => runAction(() => onStatus(nextStatus))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-success text-app-on-strong disabled:opacity-70" disabled={isPurchasing || !online} aria-label={purchased ? `Marcar ${item.name} como pendiente` : omitted ? `Devolver ${item.name} a pendientes` : "Marcar como comprado"}>{purchased || omitted ? <RotateCcw size={15} /> : <Check size={15} />}<span className="text-[9px] font-bold uppercase">{nextLabel}</span></button><button type="button" onClick={() => runAction(() => onEdit(item))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-primary text-app-on-strong" aria-label={`Editar ${item.name}`}><Pencil size={15} /><span className="text-[9px] font-bold uppercase">Editar</span></button><button type="button" onClick={() => runAction(() => onDelete(item))} className="flex flex-1 flex-col items-center justify-center gap-1 bg-app-accent text-app-on-strong" aria-label={`Eliminar ${item.name}`}><Trash2 size={15} /><span className="text-[9px] font-bold uppercase">Borrar</span></button></div>}<article aria-busy={isPurchasing} onTouchStart={shoppingMode ? undefined : onTouchStart} onTouchMove={shoppingMode ? undefined : onTouchMove} onTouchEnd={shoppingMode ? undefined : onTouchEnd} className={`relative bg-app-bg ${shoppingMode ? "px-2 py-2.5" : "px-1 py-2"} transition-transform duration-200 ${isPurchasing ? "pointer-events-none animate-purchase-out" : swiped ? "-translate-x-28" : "translate-x-0"}`}><div className={`flex items-center ${shoppingMode ? "min-h-[4.5rem] gap-3" : "min-h-9 gap-2"}`}>{!shoppingMode && statusButton}<button type="button" onClick={() => { if (moved.current) { moved.current = false; return; } onInfo(item); }} className={`flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold ${purchased || omitted ? "text-app-text-muted" : "text-app-text"}`} aria-label={`Ver información de ${item.name}${item.note ? `, nota: ${item.note}` : ""}`}><span className="flex min-w-0 flex-1 items-baseline gap-1.5"><span className={`min-w-0 shrink truncate ${purchased ? "line-through" : ""}`}>{item.name}</span>{item.note && <span className={`min-w-[2.5rem] max-w-[60%] shrink-[2] truncate text-xs font-medium ${purchased || omitted ? "text-app-text-muted" : "text-app-accent"}`} title={item.note}>{item.note}</span>}</span><span className="shrink-0 rounded-full bg-app-primary/10 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-app-primary" aria-label={quantityLabel}>{quantityLabel}</span></button>{!shoppingMode && <span className="max-w-[34%] shrink-0 truncate text-right text-[10px] font-medium leading-4 text-app-text-muted sm:max-w-none sm:text-xs" aria-label={`Agregado por ${addedBy}`} title={addedBy}>· {addedBy}</span>}{!shoppingMode && <><button type="button" onClick={() => onEdit(item)} className="hidden rounded-lg p-1.5 text-app-text-muted transition-transform active:scale-90 hover:bg-app-surface-muted hover:text-app-primary sm:inline-flex" aria-label={`Editar ${item.name}`}><Pencil size={15} /></button><DeleteButton onConfirm={() => onDelete(item, true)} className="hidden shrink-0 sm:block" aria-label={`Eliminar ${item.name}`} title={`Eliminar ${item.name}`} /></>}{shoppingMode && statusButton}</div></article></div>;
}

function ItemDetails({ item, onClose, onEdit, onStatus }: { item: ShoppingItem; onClose: () => void; onEdit: () => void; onStatus: (status: PurchaseStatus) => void }) {
  const quantity = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  const status = getStatus(item);
  const addedBy = item.added_by_profile?.display_name ?? "Alguien";
  const purchasedBy = item.purchased_by_profile?.display_name ?? "Alguien";
  const statusLabel = status === "purchased" ? "Comprado" : status === "omitted" ? "Omitido" : "Pendiente";
  return typeof document === "undefined" ? null : createPortal(<div className="fixed inset-0 z-[60] flex items-center justify-center bg-app-text/35 p-4 backdrop-blur-xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="product-details-title"><div className="animate-modal-in max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-app-bg p-6 shadow-2xl ring-4 ring-app-primary/10 sm:p-7"><div className="mb-6 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-app-accent">Información del producto</p><h2 id="product-details-title" className="mt-1 font-serif text-3xl font-bold tracking-tight text-app-text">{item.name}</h2></div><button type="button" onClick={onClose} aria-label="Cerrar" className="transition-transform active:scale-90"><X /></button></div><dl className="divide-y divide-app-border rounded-2xl border border-app-border bg-app-surface"><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Estado</dt><dd className="text-right text-sm font-semibold text-app-text">{statusLabel}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Categoría</dt><dd className="text-right text-sm font-semibold text-app-text">{categoryLabels[item.category]}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Cantidad</dt><dd className="text-right text-sm font-semibold text-app-text">{quantity}</dd></div><div className="flex items-start justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Nota</dt><dd className="max-w-[65%] text-right text-sm font-semibold text-app-text">{item.note || "Sin notas"}</dd></div><div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Agregado por</dt><dd className="text-right text-sm font-semibold text-app-text">{addedBy}<span className="block text-xs font-normal text-app-text-muted">{formatDate(item.created_at)}</span></dd></div>{status === "purchased" && <div className="flex items-center justify-between gap-4 px-4 py-3"><dt className="text-sm text-app-text-muted">Comprado por</dt><dd className="text-right text-sm font-semibold text-app-text">{purchasedBy}<span className="block text-xs font-normal text-app-text-muted">{formatDate(item.purchased_at)}</span></dd></div>}</dl><div className="mt-6 flex flex-col gap-2 sm:flex-row"><button type="button" onClick={onEdit} className="flex-1 rounded-xl border-2 border-app-primary px-4 py-3 text-sm font-bold text-app-primary transition hover:bg-app-primary hover:text-app-on-strong">Editar producto</button>{status === "pending" && <><button type="button" onClick={() => onStatus("omitted")} className="flex-1 rounded-xl border-2 border-app-border px-4 py-3 text-sm font-bold text-app-text-muted transition hover:border-app-accent hover:text-app-accent">Omitir</button><button type="button" onClick={() => onStatus("purchased")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong transition hover:brightness-95">Marcar como listo</button></>}{status === "omitted" && <button type="button" onClick={() => onStatus("pending")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong">Volver a pendientes</button>}{status === "purchased" && <button type="button" onClick={() => onStatus("pending")} className="flex-1 rounded-xl bg-app-primary-strong px-4 py-3 text-sm font-bold text-app-on-strong">Volver a pendientes</button>}</div></div></div>, document.body);
}

function ItemSheet({ mode, item, existingItems, busy, voiceText, voiceSessionId, voiceRecording, onClose, onSave }: { mode: "add" | "edit"; item?: ShoppingItem; existingItems: Array<Pick<ShoppingItem, "name" | "status">>; busy: boolean; voiceText: string; voiceSessionId: number; voiceRecording: boolean; onClose: () => void; onSave: (drafts: ItemDraft[], learned?: HouseholdProductInput[]) => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? "");
  const [quantity, setQuantity] = useState(item?.quantity ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "pieza");
  const [category, setCategory] = useState<ItemCategory | "">(item?.category ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const [validation, setValidation] = useState("");
  const [interpreting, setInterpreting] = useState(false);
  const [suggestions, setSuggestions] = useState<HouseholdProduct[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<HouseholdProduct | null>(null);
  const [selectedAlias, setSelectedAlias] = useState("");
  const [preview, setPreview] = useState<{ items: AiItem[]; needsReview: boolean; usedAi: boolean; message?: string } | null>(null);
  const inputAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

  useEffect(() => {
    if (mode !== "add" || !voiceSessionId) return;
    setName(voiceText.slice(0, 500));
    setSelectedProduct(null);
    setSelectedAlias("");
    setPreview(null);
    setValidation("");
  }, [mode, voiceSessionId, voiceText]);

  useEffect(() => {
    if (mode !== "add") return;
    const query = cleanCapturedProductName(name).trim();
    if (query.length < 2) { setSuggestions([]); setActiveSuggestion(0); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchHouseholdProducts(query, controller.signal).then((products) => {
        if (!controller.signal.aborted) { setSuggestions(products); setActiveSuggestion(0); }
      }).catch(() => undefined);
    }, 250);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [mode, name]);

  useEffect(() => {
    const closeSuggestions = (event: MouseEvent) => {
      if (inputAreaRef.current && !inputAreaRef.current.contains(event.target as Node)) setSuggestions([]);
    };
    document.addEventListener("mousedown", closeSuggestions);
    return () => document.removeEventListener("mousedown", closeSuggestions);
  }, []);

  function catalogDraft(rawText: string, product: HouseholdProduct): ItemDraft {
    const explicit = extractExplicitProductDetails(rawText);
    const variant = extractVariantNote(rawText, product.canonical_name, product.matched_alias);
    return {
      name: product.canonical_name,
      quantity: explicit?.quantity ?? product.default_quantity,
      unit: explicit?.unit ?? product.default_unit,
      category: product.default_category,
      note: combineProductNotes(product.default_note, variant),
    };
  }

  function learnedFor(items: AiItem[], sourceText: string): HouseholdProductInput[] {
    const entries = splitProductText(sourceText);
    return items.map((entry, index) => ({
      alias: entry.matched_alias || cleanCapturedProductName(entries[index] ?? entry.name) || entry.name,
      canonical_name: entry.name,
      quantity: entry.quantity || "1",
      unit: entry.unit || "pieza",
      category: entry.category,
      note: entry.note || "",
    }));
  }

  function selectSuggestion(product: HouseholdProduct) {
    const raw = name.trim();
    const captured = cleanCapturedProductName(raw);
    const alias = product.matched_alias || product.canonical_name;
    setSelectedProduct(product);
    setSelectedAlias(captured || alias);
    setSuggestions([]);
    setActiveSuggestion(0);
    const hasExplicitDetails = Boolean(extractExplicitProductDetails(raw));
    const variant = extractVariantNote(raw, product.canonical_name, product.matched_alias);
    if (!hasExplicitDetails && !variant && (normalizeProductName(captured) === normalizeProductName(alias) || normalizeProductName(captured) === normalizeProductName(product.canonical_name))) setName(product.canonical_name);
    inputRef.current?.focus();
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) {
    if (!suggestions.length) {
      if (event.key === "Escape") setSuggestions([]);
      return;
    }
    if (event.key === "ArrowDown") { event.preventDefault(); setActiveSuggestion((current) => (current + 1) % suggestions.length); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActiveSuggestion((current) => (current - 1 + suggestions.length) % suggestions.length); }
    if (event.key === "Enter") { event.preventDefault(); selectSuggestion(suggestions[activeSuggestion] ?? suggestions[0]); }
    if (event.key === "Escape") { event.preventDefault(); setSuggestions([]); }
  }

  async function interpret() {
    const text = name.trim();
    if (!text) { setValidation("Escribe al menos un producto."); return; }
    if (text.length > 500) { setValidation("La frase puede tener hasta 500 caracteres."); return; }
    setValidation("");
    setInterpreting(true);
    try {
      if (selectedProduct && splitProductText(text).length === 1) {
        await onSave([catalogDraft(text, selectedProduct)], [{ alias: selectedAlias || cleanCapturedProductName(text), canonical_name: selectedProduct.canonical_name, quantity: catalogDraft(text, selectedProduct).quantity ?? "1", unit: catalogDraft(text, selectedProduct).unit, category: selectedProduct.default_category, note: catalogDraft(text, selectedProduct).note }]);
        return;
      }
      const result = await parseAiItems(text, existingItems);
      const clear = result.items.length > 0 && !result.needs_review && result.items.every((entry) => entry.confidence >= 0.85);
      if (clear) {
        await onSave(result.items.map(({ name: itemName, quantity: itemQuantity, unit: itemUnit, category: itemCategory, note: itemNote }) => ({ name: itemName, quantity: itemQuantity || "1", unit: itemUnit, category: itemCategory, note: itemNote })), learnedFor(result.items, text));
        return;
      }
      setPreview({ items: result.items, needsReview: result.needs_review, usedAi: result.used_ai, message: result.message });
    } catch {
      const fallback = parseLocalProducts(text).map((entry) => ({ ...entry, quantity: entry.quantity ?? "1", confidence: entry.category === "otros" ? 0.6 : 0.88 }));
      const clear = fallback.length > 0 && fallback.every((entry) => entry.confidence >= 0.85);
      if (clear) await onSave(fallback, learnedFor(fallback, text));
      else setPreview({ items: fallback, needsReview: true, usedAi: false, message: "No pude interpretar todo automáticamente. Puedes agregarlo manualmente." });
    } finally { setInterpreting(false); }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const names = mode === "add" ? splitProductText(name) : [name.trim()];
    if (!names.length || !names[0]) { setValidation("Escribe al menos un producto."); return; }
    if (name.length > 500) { setValidation("La frase puede tener hasta 500 caracteres."); return; }
    if (names.some((entry) => entry.length > 120)) { setValidation("Cada producto puede tener hasta 120 caracteres."); return; }
    setValidation("");
    if (mode === "add") return void interpret();
    void onSave([{ name: names[0], quantity: quantity.trim() || null, unit, category: category || inferProductDetails(names[0]).category, note: note.trim() }]);
  }

  return typeof document === "undefined" ? null : createPortal(<div className="fixed inset-0 z-[60] flex items-center justify-center bg-app-text/15 p-4 backdrop-blur-[2px] animate-modal-overlay-in sm:p-5" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><form onSubmit={submit} className="animate-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2rem] bg-app-bg p-6 shadow-2xl ring-4 ring-app-primary/10"><div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-app-accent">{mode === "edit" ? "Editar" : "Nuevo producto"}</p><h2 id="sheet-title" className="mt-1 font-serif text-2xl font-bold text-app-text">{mode === "edit" ? "Ajusta el producto" : "¿Qué falta en casa?"}</h2></div><button type="button" onClick={onClose} aria-label="Cerrar" className="transition-transform active:scale-90"><X /></button></div><div ref={inputAreaRef} className="relative"><label className="block text-sm font-bold text-app-text"><span className="sr-only">Producto</span><span className="flex items-start gap-3 rounded-2xl border-2 border-app-border bg-app-surface px-4 py-4 shadow-sm transition focus-within:border-app-primary focus-within:shadow-md"><Search size={22} className="mt-0.5 shrink-0 text-app-primary" />{mode === "add" ? <textarea ref={inputRef as React.RefObject<HTMLTextAreaElement>} autoFocus rows={3} maxLength={500} value={name} onKeyDown={handleInputKeyDown} onChange={(event) => { setName(event.target.value); setSelectedProduct(null); setSelectedAlias(""); setValidation(""); setPreview(null); }} role="combobox" aria-expanded={suggestions.length > 0} aria-controls="household-product-suggestions" aria-activedescendant={suggestions[activeSuggestion] ? `household-product-${suggestions[activeSuggestion].id}` : undefined} className="min-h-24 min-w-0 flex-1 resize-none bg-transparent text-base font-normal leading-7 text-app-text outline-none placeholder:text-app-text-muted" placeholder="" /> : <input ref={inputRef as React.RefObject<HTMLInputElement>} autoFocus maxLength={120} value={name} onKeyDown={handleInputKeyDown} onChange={(event) => { setName(event.target.value); setValidation(""); }} className="min-w-0 flex-1 bg-transparent text-base font-normal text-app-text outline-none placeholder:text-app-text-muted" placeholder="Escribe algo para la lista…" />}</span></label>{mode === "add" && suggestions.length > 0 && <div id="household-product-suggestions" role="listbox" aria-label="Productos conocidos de tu casa" className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-app-border bg-app-surface p-1 shadow-xl">{suggestions.map((product, index) => <button type="button" role="option" aria-selected={index === activeSuggestion} id={`household-product-${product.id}`} key={product.id} onMouseDown={(event) => event.preventDefault()} onClick={() => selectSuggestion(product)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left ${index === activeSuggestion ? "bg-app-primary/10" : "hover:bg-app-surface-muted"}`}><span className="min-w-0"><strong className="block truncate text-sm text-app-text">{product.canonical_name}</strong><span className="block truncate text-[11px] text-app-text-muted">{categoryLabels[product.default_category]} · {product.default_unit}{product.usage_count ? ` · usado ${product.usage_count} veces` : ""}</span></span><span className="shrink-0 text-app-primary">›</span></button>)}</div>}{selectedProduct && <p className="mt-2 text-xs font-semibold text-app-primary">Usaré <strong>{selectedProduct.canonical_name}</strong> · {selectedProduct.default_unit}</p>}</div>{voiceRecording && mode === "add" && <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-app-accent"><span className="h-2 w-2 animate-pulse rounded-full bg-app-accent" />Transcribiendo en vivo · detén la grabación para agregar</p>}{mode === "add" && <button type="button" onClick={() => void interpret()} disabled={interpreting || voiceRecording || !name.trim()} className="mt-2 flex items-center gap-1.5 text-xs font-bold text-app-primary hover:underline disabled:opacity-60">{interpreting ? <LoaderCircle size={14} className="animate-spin" /> : "✦"} Agregar entendiendo la frase</button>}{preview && mode === "add" && <AiItemsPreview items={preview.items} needsReview={preview.needsReview} usedAi={preview.usedAi} message={preview.message} busy={busy} onChange={(index, changes) => setPreview((current) => current ? { ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...changes } : entry) } : current)} onRemove={(index) => setPreview((current) => current ? { ...current, items: current.items.filter((_, entryIndex) => entryIndex !== index) } : current)} onConfirm={() => void onSave(preview.items.map((entry) => ({ name: entry.name, quantity: entry.quantity || "1", unit: entry.unit, category: entry.category, note: entry.note })), learnedFor(preview.items, name))} onCancel={() => setPreview(null)} />}{mode === "edit" && <><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Cantidad<input value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Ej. 2" className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label><label className="text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Unidad<select value={unit} onChange={(event) => setUnit(event.target.value)} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="pieza">Pieza</option><option value="paquete">Paquete</option><option value="kg">Kg</option><option value="litro">Litro</option><option value="botella">Botella</option><option value="caja">Caja</option><option value="bolsa">Bolsa</option></select></label></div><label className="mt-3 block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Categoría<select value={category} onChange={(event) => setCategory(event.target.value as ItemCategory | "")} className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary"><option value="">Automática</option>{categories.map((entry) => <option key={entry} value={entry}>{categoryLabels[entry]}</option>)}</select></label><label className="mt-3 block text-xs font-bold uppercase tracking-[0.12em] text-app-text-muted">Nota rápida<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={160} placeholder="Marca, tamaño o presentación" className="mt-1 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-app-text outline-none focus:border-app-primary" /></label></>}{validation && <p className="mt-3 text-sm text-app-accent">{validation}</p>}{(!preview || mode === "edit") && <button type="submit" disabled={busy || interpreting || voiceRecording || !name.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong px-4 py-3.5 font-bold text-app-on-strong transition-transform active:scale-[0.98] disabled:opacity-60">{busy || interpreting ? "Agregando…" : voiceRecording ? "Detén la grabación…" : mode === "edit" ? "Guardar" : "Agregar a la lista"}</button>}</form></div>, document.body);
}

function getStatus(item: ShoppingItem): PurchaseStatus { return item.status; }
function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)) : ""; }
function Loading() { return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" size={28} /></div>; }
function Empty() { return <div className="bg-app-surface-muted/50 px-5 py-8 text-center sm:border-y-2 sm:border-dashed sm:border-app-success/50 sm:px-6 sm:py-20"><ShoppingCart className="mx-auto mb-2 text-app-success sm:mb-3" size={30} strokeWidth={1.5} /><h2 className="font-serif text-xl font-bold text-app-text sm:text-2xl">La lista está tranquila</h2><p className="mt-1 text-sm text-app-text-muted sm:mt-2">Agrega eso que ya se está acabando en casa.</p></div>; }
