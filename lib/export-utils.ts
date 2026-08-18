import type { PurchaseHistoryItem, ShoppingItem, ShoppingList } from "./types";

export type BackupSnapshot = {
  exported_at: string;
  app: "ListaMercado";
  active_list: ShoppingList | null;
  active_items: ShoppingItem[];
  completed_lists: ShoppingList[];
  purchase_history: PurchaseHistoryItem[];
};

function itemLine(item: ShoppingItem) {
  const quantity = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
  return `${item.name} · ${quantity}`;
}

export function listToText(list: ShoppingList | null, items: ShoppingItem[]) {
  const title = list?.title ?? "Lista de mandado";
  const pending = items.filter((item) => item.status === "pending");
  const omitted = items.filter((item) => item.status === "omitted");
  const lines = [title, "", "Pendientes", ...(pending.length ? pending.map(itemLine) : ["(ninguno)"])];
  if (omitted.length) lines.push("", "Omitidos por ahora", ...omitted.map(itemLine));
  return lines.join("\n");
}

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function itemsToCsv(items: ShoppingItem[]) {
  const headers = ["producto", "cantidad", "unidad", "categoría", "estado", "nota", "creado"];
  const rows = items.map((item) => [item.name, item.quantity ?? "", item.unit, item.category, item.status, item.note ?? "", item.created_at]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function historyToCsv(items: PurchaseHistoryItem[]) {
  const headers = ["producto", "cantidad", "unidad", "categoría", "lista", "comprado_por", "comprado_en"];
  const rows = items.map((item) => [item.name, item.quantity ?? "", item.unit, item.category, item.list_title, item.purchased_by_profile?.display_name ?? "", item.purchased_at ?? ""]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function downloadText(filename: string, content: string, type = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(content: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = content;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("El navegador no permitió copiar.");
}
