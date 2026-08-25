import { NextResponse } from "next/server";
import { getHousehold, listPurchaseHistory } from "@/lib/data";
import { buildLocalHistoryCleanup } from "@/lib/server/ai-schemas";
import { getSessionUser } from "@/lib/server/auth";
import { isAiEnabled, reviewHistoryWithAi } from "@/lib/server/openai";
import type { HistoryCleanupResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });

  try {
    const purchases = await listPurchaseHistory(household.id);
    if (!purchases.length) return NextResponse.json({ suggestions: [], analyzed_items: 0, used_ai: false, generated_at: new Date().toISOString(), message: "Todavía no hay compras para revisar." } satisfies HistoryCleanupResponse);
    let suggestions = buildLocalHistoryCleanup(purchases);
    let usedAi = false;
    let message: string | undefined;
    if (isAiEnabled()) {
      try {
        const aiSuggestions = await reviewHistoryWithAi(purchases);
        if (aiSuggestions) {
          suggestions = aiSuggestions;
          usedAi = true;
        }
      } catch (error) {
        console.warn("ai.history-cleanup fallback", error instanceof Error ? error.name : "unknown");
        const timedOut = error instanceof Error && (error.name.includes("Timeout") || /timed? out|tiempo de espera/i.test(error.message));
        message = timedOut
          ? "La revisión con IA tardó demasiado; mostré correcciones locales seguras."
          : "La revisión con IA no pudo completarse; mostré correcciones locales seguras.";
      }
    } else {
      message = "La IA no está configurada; mostré correcciones locales seguras.";
    }
    return NextResponse.json({ suggestions, analyzed_items: purchases.length, used_ai: usedAi, generated_at: new Date().toISOString(), message } satisfies HistoryCleanupResponse);
  } catch (error) {
    console.warn("history-cleanup.request failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "No pude revisar el historial. No se modificó ningún dato." }, { status: 500 });
  }
}
