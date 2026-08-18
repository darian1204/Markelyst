"use client";

import { useEffect } from "react";
import { recordClientError } from "@/lib/error-log";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { recordClientError(error, "next.error-boundary"); }, [error]);
  return <main className="flex min-h-screen items-center justify-center bg-app-bg px-6 text-center text-app-text">
    <div className="max-w-md">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-app-accent">Algo salió mal</p>
      <h1 className="mt-3 font-serif text-3xl font-bold">La lista sigue a salvo</h1>
      <p className="mt-3 text-sm text-app-text-muted">Recarga esta pantalla. Si vuelve a ocurrir, el error queda guardado en el registro local.</p>
      <button type="button" onClick={() => reset()} className="mt-6 min-h-12 rounded-xl bg-app-primary-strong px-5 py-3 font-bold text-app-on-strong">Intentar de nuevo</button>
    </div>
  </main>;
}
