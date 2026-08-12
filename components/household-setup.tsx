"use client";

import { useState } from "react";
import { Home, KeyRound, LoaderCircle, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createHouseholdForFirstUser, joinHouseholdByAccessCode } from "@/lib/data";
import { useApp } from "@/components/app-providers";

export function HouseholdSetup({ onReady }: { onReady: () => void }) {
  const supabase = createClient();
  const { toast } = useApp();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState("");

  async function createHousehold() {
    setBusy(true);
    try {
      const household = await createHouseholdForFirstUser(supabase);
      toast(`Casa creada. Código: ${household.access_code}`, "success");
      onReady();
    } catch (error) {
      toast(error instanceof Error ? error.message : "No se pudo crear la casa", "error");
    } finally { setBusy(false); }
  }

  async function joinHousehold(event: React.FormEvent) {
    event.preventDefault();
    if (!/^[A-Z0-9]{6,12}$/.test(code.trim().toUpperCase())) {
      setValidation("Escribe un código válido de 6 a 12 caracteres.");
      return;
    }
    setValidation("");
    setBusy(true);
    try { await joinHouseholdByAccessCode(supabase, code); toast("Te uniste a la casa", "success"); onReady(); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo unir a la casa", "error"); }
    finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-lg rounded-3xl border border-sand bg-white p-6 shadow-card dark:border-white/10 dark:bg-slate-800 sm:p-8"><div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-moss/10 text-moss"><Home size={28} /></div><p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Primer paso</p><h1 className="font-serif text-3xl font-bold text-ink dark:text-white">Conecta tu casa</h1><p className="mt-3 text-sm leading-6 text-ink/60 dark:text-white/60">Solo hay una casa principal. Créala si eres la primera persona o únete con el código que te compartió quien la creó.</p><button type="button" onClick={() => void createHousehold()} disabled={busy} className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-moss px-4 py-3.5 font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle className="animate-spin" size={18} /> : <Plus size={18} />} Crear la casa principal</button><div className="my-6 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-ink/35 dark:text-white/35"><span className="h-px flex-1 bg-sand dark:bg-white/10" /> o <span className="h-px flex-1 bg-sand dark:bg-white/10" /></div><form onSubmit={joinHousehold} className="space-y-3"><label className="block text-sm font-bold text-ink dark:text-white">Código de acceso<span className="relative mt-2 block"><KeyRound className="absolute left-3 top-3 text-ink/35" size={18} /><input value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={12} autoComplete="off" placeholder="Ej. A1B2C3D4" className="w-full rounded-xl border border-sand bg-cream py-3 pl-10 pr-4 uppercase tracking-[0.18em] outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-900 dark:text-white" /></span></label>{validation && <p className="text-sm text-terracotta">{validation}</p>}<button disabled={busy || !code} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-moss px-4 py-3 font-bold text-moss disabled:opacity-50">Unirme a una casa</button></form></div>;
}
