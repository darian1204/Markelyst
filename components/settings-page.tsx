"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle, Nfc, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getHousehold, getMembers, updateHouseholdName } from "@/lib/data";
import type { Household, HouseholdMember } from "@/lib/types";
import { useApp } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

export function SettingsPage() {
  const supabase = createClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [userId, setUserId] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const { toast } = useApp();
  useEffect(() => { let cancelled = false; void (async () => { try { const { data: { user } } = await supabase.auth.getUser(); if (!user) return; setUserId(user.id); setEmail(user.email ?? ""); const nextHousehold = await getHousehold(supabase, user.id); if (!nextHousehold) { setSetupRequired(true); return; } if (!cancelled) { setHousehold(nextHousehold); setName(nextHousehold.name); setMembers(await getMembers(supabase, nextHousehold.id)); } } catch { toast("No se pudo cargar la configuración", "error"); } finally { if (!cancelled) setLoading(false); } })(); return () => { cancelled = true; }; }, [supabase, toast]);
  async function save(event: React.FormEvent) { event.preventDefault(); if (!household || !name.trim()) return; setSaving(true); try { const updated = await updateHouseholdName(supabase, household.id, name.trim()); setHousehold(updated); setSaved(true); toast("Nombre guardado", "success"); setTimeout(() => setSaved(false), 2500); } catch { toast("No se pudo guardar", "error"); } finally { setSaving(false); } }
  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-moss"><LoaderCircle className="animate-spin" /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => window.location.reload()} />;
  return <div className="max-w-2xl"><p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Tu espacio</p><h1 className="font-serif text-4xl font-bold tracking-tight text-ink dark:text-white md:text-5xl">Configuración</h1><p className="mt-2 text-ink/60 dark:text-white/60">Una casa compartida, con todo claro.</p><form onSubmit={save} className="mt-9 rounded-2xl border border-sand bg-white p-5 shadow-card dark:border-white/10 dark:bg-slate-800 sm:p-7"><label className="block text-sm font-bold text-ink dark:text-white">Nombre de la casa<input value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-sand bg-cream px-4 py-3 font-normal outline-none focus:border-leaf dark:border-white/10 dark:bg-slate-900 dark:text-white" maxLength={60} /></label><label className="mt-5 block text-sm font-bold text-ink dark:text-white">Correo de la cuenta<input value={email} readOnly className="mt-2 w-full rounded-xl border border-sand bg-sand/30 px-4 py-3 font-normal text-ink/50 outline-none dark:border-white/10 dark:bg-slate-900 dark:text-white/50" /></label><button disabled={saving || household?.owner_id !== userId || name.trim().length === 0 || name.trim().length > 60} className="mt-7 flex items-center gap-2 rounded-xl bg-terracotta px-5 py-3 font-bold text-white disabled:opacity-60">{saving ? <LoaderCircle className="animate-spin" size={18} /> : saved ? <Check size={18} /> : <Save size={18} />} {household?.owner_id !== userId ? "Solo el propietario puede editar" : saved ? "Guardado" : "Guardar cambios"}</button></form><section className="mt-6 rounded-2xl border border-sand bg-white p-5 dark:border-white/10 dark:bg-slate-800"><h2 className="font-bold text-ink dark:text-white">Casa compartida</h2><p className="mt-2 text-sm text-ink/60 dark:text-white/60">Código de acceso: <strong className="text-moss dark:text-honey">{household?.access_code}</strong></p><div className="mt-4 space-y-2">{members.map((member) => <p key={member.id} className="text-sm text-ink/70 dark:text-white/70">{member.display_name ?? "Sin nombre"} · {member.role === "owner" ? "propietario" : "miembro"}</p>)}</div></section><section className="mt-6 rounded-2xl border border-leaf/25 bg-leaf/10 p-5 dark:bg-leaf/10"><div className="flex gap-3"><Nfc className="mt-0.5 shrink-0 text-moss" /><div><h2 className="font-bold text-ink dark:text-white">Atajo NFC</h2><p className="mt-1 text-sm leading-6 text-ink/65 dark:text-white/65">Programa una etiqueta con <code className="rounded bg-white/70 px-1.5 py-0.5 text-xs">/casa/mandado</code>. El README explica el uso y limitaciones.</p></div></div></section></div>;
}
