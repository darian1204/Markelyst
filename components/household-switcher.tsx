"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Copy, KeyRound, LoaderCircle, Plus, RefreshCw, Users, X } from "lucide-react";
import { createHousehold, getHousehold, joinHousehold, regenerateHouseholdToken, switchHousehold } from "@/lib/api";
import type { Household } from "@/lib/types";
import { useApp } from "@/components/app-providers";

export function HouseholdSwitcher({ currentName }: { currentName: string }) {
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const [houses, setHouses] = useState<Household[]>([]);
  const [current, setCurrent] = useState<Household | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"list" | "create" | "join">("list");
  const [newName, setNewName] = useState("Mi casa");
  const [token, setToken] = useState("");

  useEffect(() => {
    if (!open || houses.length) return;
    setLoading(true);
    void getHousehold().then((result) => {
      setHouses(result.households);
      setCurrent(result.household);
    }).catch(() => toast("No se pudieron cargar tus casas", "error")).finally(() => setLoading(false));
  }, [houses.length, open, toast]);

  async function selectHouse(householdId: string) {
    if (current?.id === householdId) { setOpen(false); return; }
    setBusy(true);
    try { await switchHousehold(householdId); window.location.reload(); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo cambiar de casa", "error"); setBusy(false); }
  }

  async function create() {
    if (!newName.trim()) return;
    setBusy(true);
    try { await createHousehold(newName.trim()); toast("Casa creada. El token privado está disponible en el selector.", "success"); window.location.reload(); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo crear la casa", "error"); setBusy(false); }
  }

  async function join() {
    if (!token.trim()) return;
    setBusy(true);
    try { await joinHousehold(token); toast("Te uniste a la casa", "success"); window.location.reload(); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo unir a la casa", "error"); setBusy(false); }
  }

  async function regenerate() {
    if (!window.confirm("El token anterior dejará de funcionar. ¿Regenerar token?")) return;
    setBusy(true);
    try { const next = await regenerateHouseholdToken(); setCurrent(next); setHouses((items) => items.map((item) => item.id === next.id ? next : item)); toast("Token regenerado. El anterior ya no funciona.", "success"); }
    catch (error) { toast(error instanceof Error ? error.message : "No se pudo regenerar el token", "error"); }
    finally { setBusy(false); }
  }

  async function copyToken() {
    if (!current?.access_code) return;
    try { await navigator.clipboard.writeText(current.access_code); toast("Token copiado", "success"); }
    catch { toast("No se pudo copiar el token", "error"); }
  }

  return <div className="relative mt-0.5"><button type="button" onClick={() => { setOpen((value) => !value); setView("list"); }} aria-expanded={open} aria-haspopup="menu" className="flex max-w-[15rem] items-center gap-1 text-left text-[11px] font-bold uppercase tracking-[0.16em] text-app-success hover:text-app-primary"><span className="truncate">Casa · {currentName}</span><ChevronDown size={14} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} /></button>{open && <div className="absolute left-0 top-full z-50 mt-3 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-app-border bg-app-bg p-3 text-left shadow-2xl" role="menu"><div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-[0.16em] text-app-text-muted">Tus casas</p><button type="button" onClick={() => setOpen(false)} className="min-h-9 min-w-9 rounded-lg text-app-text-muted" aria-label="Cerrar selector"><X size={16} className="mx-auto" /></button></div>{loading ? <div className="flex items-center justify-center py-6 text-app-primary"><LoaderCircle size={20} className="animate-spin" /></div> : view === "list" ? <><div className="space-y-1">{houses.map((house) => <button key={house.id} type="button" role="menuitem" disabled={busy} onClick={() => void selectHouse(house.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${current?.id === house.id ? "bg-app-primary/10 text-app-primary" : "text-app-text hover:bg-app-surface"}`}><Users size={17} /><span className="min-w-0 flex-1 truncate text-sm font-semibold">{house.name}</span>{current?.id === house.id && <Check size={16} />}</button>)}</div>{current && <div className="mt-3 rounded-xl border border-app-border bg-app-surface p-3"><div className="flex items-center gap-2"><KeyRound size={16} className="text-app-primary" /><span className="text-xs font-bold uppercase tracking-wide text-app-text-muted">Token privado</span></div><div className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded-lg bg-app-bg px-2 py-2 text-sm font-bold tracking-[0.14em] text-app-text">{current.access_code}</code><button type="button" onClick={() => void copyToken()} className="min-h-10 min-w-10 rounded-lg border border-app-border text-app-primary" aria-label="Copiar token"><Copy size={16} className="mx-auto" /></button></div><button type="button" disabled={busy} onClick={() => void regenerate()} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-app-border px-3 text-xs font-bold text-app-text-muted disabled:opacity-50"><RefreshCw size={14} /> Regenerar token</button></div>}<div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={() => setView("create")} className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-app-primary-strong px-2 text-xs font-bold text-app-on-strong"><Plus size={15} /> Nueva casa</button><button type="button" onClick={() => setView("join")} className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-app-primary px-2 text-xs font-bold text-app-primary"><KeyRound size={15} /> Unirme</button></div></> : <div><button type="button" onClick={() => setView("list")} className="mb-3 text-xs font-bold text-app-primary">← Tus casas</button>{view === "create" ? <div className="space-y-3"><label className="block text-sm font-bold text-app-text">Nombre<input value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={60} autoFocus className="mt-1.5 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm outline-none focus:border-app-primary" placeholder="Ej. Casa Maynez" /></label><button type="button" disabled={busy || !newName.trim()} onClick={() => void create()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-app-primary-strong text-sm font-bold text-app-on-strong disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />} Crear casa</button></div> : <div className="space-y-3"><label className="block text-sm font-bold text-app-text">Token privado<input value={token} onChange={(event) => setToken(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={12} autoFocus className="mt-1.5 w-full rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-sm uppercase tracking-[0.14em] outline-none focus:border-app-primary" placeholder="A1B2C3D4EFGH" /></label><button type="button" disabled={busy || token.length < 6} onClick={() => void join()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-app-primary text-sm font-bold text-app-primary disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <KeyRound size={16} />} Unirme a casa</button></div>}</div>}</div>}</div>;
}
