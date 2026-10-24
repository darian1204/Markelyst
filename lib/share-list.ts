import type { ItemCategory, ShoppingItem } from "./types";

export type ShareResult = "shared" | "whatsapp" | "cancelled";

// Arma el mensaje de "Voy al súper" con los pendientes agrupados por categoría, en el orden del recorrido.
export function buildShoppingMessage(title: string, items: ShoppingItem[], categoryOrder: readonly ItemCategory[], categoryLabels: Record<ItemCategory, string>) {
  const lines = [`*Voy al súper* · ${title}`, `${items.length} ${items.length === 1 ? "cosa" : "cosas"} en la lista:`];
  const order = [...categoryOrder, ...Object.keys(categoryLabels).filter((category) => !categoryOrder.includes(category as ItemCategory))] as ItemCategory[];
  for (const category of order) {
    const group = items.filter((item) => item.category === category);
    if (!group.length) continue;
    lines.push("", `*${categoryLabels[category]}*`);
    for (const item of group) {
      const quantity = item.quantity ? `${item.quantity} ${item.unit}` : item.unit;
      lines.push(`- ${item.name} · ${quantity}${item.note ? ` (${item.note})` : ""}`);
    }
  }
  lines.push("", "¿Falta algo? Agrégalo en Markelyst.");
  return lines.join("\n");
}

export function whatsappUrl(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

// Abre el menú de compartir del celular; si no existe, abre WhatsApp con el texto ya escrito.
export async function shareShoppingMessage(text: string): Promise<ShareResult> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  window.open(whatsappUrl(text), "_blank", "noopener");
  return "whatsapp";
}
