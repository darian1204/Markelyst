import { NextResponse, type NextRequest } from "next/server";
import { getHistorySummaryData, getHousehold } from "@/lib/data";
import { getSessionUser } from "@/lib/server/auth";
import { buildLocalHistorySummary } from "@/lib/server/ai-schemas";
import { isAiEnabled, summarizeHistoryWithAi } from "@/lib/server/openai";
import type { HistorySummaryResponse, ItemCategory } from "@/lib/types";

export const runtime = "nodejs";

const aiSummaryCache = new Map<string, { expiresAt: number; summary: string; used_ai: boolean }>();
const CACHE_MS = 24 * 60 * 60 * 1000;

function topCategory(byCategory: Partial<Record<ItemCategory, number>>) {
  return (Object.entries(byCategory).sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))[0]?.[0] as ItemCategory | undefined) ?? null;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });
  const household = await getHousehold(user.id);
  if (!household) return NextResponse.json({ error: "Primero configura tu casa." }, { status: 400 });
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const data = await getHistorySummaryData(household.id, refresh);
  const generatedAt = new Date().toISOString();
  if (data.totalPurchases < 3) return NextResponse.json({ ...data, summary: "Todavía no hay suficientes datos para generar un resumen.", topCategory: topCategory(data.byCategory), generatedAt, used_ai: false } satisfies HistorySummaryResponse);

  const cached = aiSummaryCache.get(household.id);
  if (!refresh && cached && cached.expiresAt > Date.now()) return NextResponse.json({ ...data, summary: cached.summary, topCategory: topCategory(data.byCategory), generatedAt, used_ai: cached.used_ai } satisfies HistorySummaryResponse);

  let summary = buildLocalHistorySummary(data);
  let usedAi = false;
  if (isAiEnabled()) {
    try {
      const generated = await summarizeHistoryWithAi(data);
      if (generated) { summary = generated; usedAi = true; }
    } catch (error) {
      console.warn("ai.history-summary fallback", error instanceof Error ? error.name : "unknown");
    }
  }
  aiSummaryCache.set(household.id, { expiresAt: Date.now() + CACHE_MS, summary, used_ai: usedAi });
  return NextResponse.json({ ...data, summary, topCategory: topCategory(data.byCategory), generatedAt, used_ai: usedAi } satisfies HistorySummaryResponse);
}
