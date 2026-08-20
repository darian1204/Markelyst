import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

const TRANSCRIPTION_MODEL = process.env.OPENAI_TRANSCRIPTION_MODEL ?? "gpt-realtime-whisper";

export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sesión no disponible." }, { status: 401 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Falta configurar OPENAI_API_KEY en el servidor." }, { status: 503 });

  const response = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      session: {
        type: "transcription",
        audio: {
          input: {
            transcription: { model: TRANSCRIPTION_MODEL, language: "es" },
            turn_detection: null,
          },
        },
      },
    }),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null) as { value?: string; error?: { message?: string } | string } | null;

  if (!response.ok) {
    let message = "OpenAI no pudo crear la sesión de transcripción.";
    if (typeof payload?.error === "string") message = payload.error;
    else if (payload?.error?.message) message = payload.error.message;
    return NextResponse.json({ error: message }, { status: response.status });
  }

  if (!payload?.value) return NextResponse.json({ error: "OpenAI no devolvió un token efímero." }, { status: 502 });
  return NextResponse.json({ clientSecret: payload.value });
}
