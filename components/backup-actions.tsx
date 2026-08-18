"use client";

import { useState } from "react";
import { Clipboard, Download, FileDown, LoaderCircle, ShieldCheck } from "lucide-react";
import { getActiveList, getHistory, getItems } from "@/lib/api";
import { copyText, downloadText, historyToCsv, itemsToCsv, listToText, type BackupSnapshot } from "@/lib/export-utils";
import type { ShoppingItem, ShoppingList } from "@/lib/types";
import { useApp } from "@/components/app-providers";

export function BackupActions({ list, items, compact = false }: { list?: ShoppingList | null; items?: ShoppingItem[]; compact?: boolean }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);

  async function currentData() {
    if (list && items) return { list, items };
    const active = await getActiveList();
    return { list: active.list, items: active.list ? await getItems(active.list.id, true) : [] };
  }

  async function run(action: string, callback: () => Promise<void>) {
    setBusy(action);
    try { await callback(); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo preparar el respaldo", "error"); }
    finally { setBusy(null); }
  }

  const buttonClass = compact
    ? "min-h-11 rounded-xl border border-app-border bg-app-surface px-3 py-2 text-xs font-bold text-app-text transition hover:border-app-primary hover:text-app-primary disabled:opacity-50"
    : "flex min-h-12 items-center justify-center gap-2 rounded-xl border border-app-border bg-app-surface px-4 py-3 text-sm font-bold text-app-text transition hover:border-app-primary hover:text-app-primary disabled:opacity-50";

  return <div className={compact ? "flex flex-wrap gap-2" : "grid gap-3 sm:grid-cols-2"}>
    <button type="button" disabled={Boolean(busy)} className={buttonClass} onClick={() => void run("text", async () => { const data = await currentData(); downloadText("lista-de-mandado.txt", listToText(data.list, data.items)); toast("Lista descargada en texto", "success"); })}><FileDown size={16} /> Texto</button>
    <button type="button" disabled={Boolean(busy)} className={buttonClass} onClick={() => void run("csv", async () => { const data = await currentData(); downloadText("lista-de-mandado.csv", itemsToCsv(data.items), "text/csv;charset=utf-8"); toast("Lista descargada en CSV", "success"); })}><Download size={16} /> CSV</button>
    <button type="button" disabled={Boolean(busy)} className={buttonClass} onClick={() => void run("copy", async () => { const data = await currentData(); await copyText(listToText(data.list, data.items)); toast("Lista copiada al portapapeles", "success"); })}><Clipboard size={16} /> Copiar</button>
    {!compact && <button type="button" disabled={Boolean(busy)} className={buttonClass} onClick={() => void run("history", async () => { const history = await getHistory(); downloadText("historial-de-compras.csv", historyToCsv(history.purchases), "text/csv;charset=utf-8"); toast("Historial descargado", "success"); })}><Download size={16} /> Descargar historial</button>}
    {!compact && <button type="button" disabled={Boolean(busy)} className={`${buttonClass} sm:col-span-2 border-app-success/60 bg-app-success/10 text-app-primary`} onClick={() => void run("backup", async () => {
      const active = await getActiveList();
      const history = await getHistory();
      const snapshot: BackupSnapshot = { exported_at: new Date().toISOString(), app: "ListaMercado", active_list: active.list, active_items: active.list ? await getItems(active.list.id, true) : [], completed_lists: history.lists, purchase_history: history.purchases };
      downloadText("respaldo-lista-mercado.json", JSON.stringify(snapshot, null, 2), "application/json;charset=utf-8");
      toast("Respaldo completo descargado", "success");
    })}><ShieldCheck size={17} /> {busy === "backup" ? <LoaderCircle className="animate-spin" size={17} /> : "Respaldo manual completo"}</button>}
  </div>;
}
