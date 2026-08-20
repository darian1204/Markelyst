"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Download, FileWarning, LoaderCircle, Moon, Nfc, Palette, Save, Sparkles, Sun, UserRound } from "lucide-react";
import { getHousehold, updateDisplayName, updateHouseholdName } from "@/lib/api";
import type { Household, HouseholdMember } from "@/lib/types";
import { useApp, type Theme } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";
import { BackupActions } from "@/components/backup-actions";
import { clearErrorLog, readErrorLog } from "@/lib/error-log";
import { downloadText } from "@/lib/export-utils";
import { categoryLabels } from "@/lib/types";
import { PricePreferences } from "@/components/price-preferences";

const themeOptions: { value: Theme; label: string; description: string; icon: typeof Sun }[] = [
  { value: "light", label: "Claro", description: "Cálido y natural", icon: Sun },
  { value: "dark", label: "Oscuro", description: "Cómodo de noche", icon: Moon },
  { value: "minimal", label: "Minimalista", description: "Limpio y neutro", icon: Sparkles },
];

export function SettingsPage() {
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [userId, setUserId] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const { theme, setTheme, toast, shoppingMode, setShoppingMode, categoryOrder, setCategoryOrder } = useApp();
  const [errorCount, setErrorCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { user, household: nextHousehold, members: nextMembers } = await getHousehold();
        setUserId(user.id);
        setEmail(user.email ?? "");
        setDisplayName(user.display_name ?? "");
        if (!nextHousehold) { setSetupRequired(true); return; }
        if (!cancelled) {
          setHousehold(nextHousehold);
          setName(nextHousehold.name);
          setMembers(nextMembers);
        }
      } catch {
        toast("No se pudo cargar la configuración", "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [toast]);

  useEffect(() => { setErrorCount(readErrorLog().length); }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!household || !name.trim()) return;
    setSaving(true);
    try {
      const updated = await updateHouseholdName(name.trim());
      setHousehold(updated);
      setSaved(true);
      toast("Nombre guardado", "success");
      setTimeout(() => setSaved(false), 2500);
    } catch {
      toast("No se pudo guardar", "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    try {
      const updated = await updateDisplayName(displayName.trim());
      setDisplayName(updated.display_name ?? "");
      setProfileSaved(true);
      toast("Nombre de usuario guardado", "success");
      setTimeout(() => setProfileSaved(false), 2500);
    } catch { toast("No se pudo guardar el nombre de usuario", "error"); }
    finally { setSavingProfile(false); }
  }

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center text-app-primary"><LoaderCircle className="animate-spin" /></div>;
  if (setupRequired) return <HouseholdSetup onReady={() => window.location.reload()} />;

  return (
    <div className="animate-page-enter max-w-2xl">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-app-accent">Tu espacio</p>
      <h1 className="font-serif text-5xl font-bold tracking-[-0.04em] text-app-text md:text-6xl">Configuración</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-app-text-muted">Una casa compartida, con todo claro.</p>

      <form onSubmit={saveProfile} className="mt-10 border-y border-app-border py-7">
        <div className="flex items-start gap-3">
          <UserRound className="mt-0.5 shrink-0 text-app-primary" />
          <div><h2 className="font-bold text-app-text">Tu nombre de usuario</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Así aparecerás cuando agregues o compres un producto.</p></div>
        </div>
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-5 w-full rounded-xl border border-app-border bg-app-bg px-4 py-3 text-app-text outline-none focus:border-app-success" maxLength={60} placeholder="Cómo quieres que te vean" />
        <button disabled={savingProfile || !displayName.trim() || displayName.trim().length > 60} className="mt-5 flex items-center gap-2 rounded-xl bg-app-accent px-5 py-3 font-bold text-app-on-strong disabled:opacity-60">
          {savingProfile ? <LoaderCircle className="animate-spin" size={18} /> : profileSaved ? <Check size={18} /> : <Save size={18} />}
          {profileSaved ? "Guardado" : "Guardar nombre"}
        </button>
      </form>

      <form onSubmit={save} className="mt-8 border-y border-app-border py-7">
        <label className="block text-sm font-bold text-app-text">
          Nombre de la casa
          <input value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-app-border bg-app-bg px-4 py-3 font-normal text-app-text outline-none focus:border-app-success" maxLength={60} />
        </label>
        <label className="mt-5 block text-sm font-bold text-app-text">
          Correo de la cuenta
          <input value={email} readOnly className="mt-2 w-full rounded-xl border border-app-border bg-app-surface-muted px-4 py-3 font-normal text-app-text-muted outline-none" />
        </label>
        <button disabled={saving || household?.owner_id !== userId || name.trim().length === 0 || name.trim().length > 60} className="mt-7 flex items-center gap-2 rounded-xl bg-app-accent px-5 py-3 font-bold text-app-on-strong disabled:opacity-60">
          {saving ? <LoaderCircle className="animate-spin" size={18} /> : saved ? <Check size={18} /> : <Save size={18} />}
          {household?.owner_id !== userId ? "Solo el propietario puede editar" : saved ? "Guardado" : "Guardar cambios"}
        </button>
      </form>

      <section className="mt-8 border-y border-app-border py-7">
        <div className="flex items-start gap-3">
          <Palette className="mt-0.5 shrink-0 text-app-primary" />
          <div>
            <h2 className="font-bold text-app-text">Apariencia</h2>
            <p className="mt-1 text-sm leading-6 text-app-text-muted">Elige cómo quieres ver tu lista. El cambio se guarda en este dispositivo.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema de la aplicación">
          {themeOptions.map(({ value, label, description, icon: Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={theme === value} onClick={() => setTheme(value)} className={`flex min-h-28 flex-col items-start justify-between rounded-xl border p-4 text-left transition focus-visible:outline-app-accent ${theme === value ? "border-app-primary bg-app-primary/10 text-app-primary shadow-sm" : "border-app-border bg-app-surface-muted text-app-text-muted hover:border-app-primary/60 hover:bg-app-surface"}`}>
              <span className="flex items-center gap-2 font-bold"><Icon size={19} />{label}</span>
              <span className="text-xs leading-5 text-app-text-muted">{description}</span>
            </button>
          ))}
        </div>
      </section>

      <PricePreferences />

      <section className="mt-8 border-y border-app-border py-7">
        <h2 className="font-bold text-app-text">Casa compartida</h2>
        <p className="mt-2 text-sm text-app-text-muted">Código de acceso: <strong className="text-app-primary">{household?.access_code}</strong></p>
        <div className="mt-4 space-y-2">{members.map((member) => <p key={member.id} className="text-sm text-app-text-muted">{member.display_name ?? "Sin nombre"} · {member.role === "owner" ? "propietario" : "miembro"}</p>)}</div>
      </section>

      <section className="mt-8 border-y border-app-border py-7">
        <div className="flex items-start gap-3">
          <Download className="mt-0.5 shrink-0 text-app-primary" />
          <div><h2 className="font-bold text-app-text">Exportar y respaldar</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Descarga la lista, copia lo necesario o guarda un respaldo completo antes de cambiar de teléfono.</p></div>
        </div>
        <div className="mt-5"><BackupActions /></div>
      </section>

      <section className="mt-8 border-y border-app-border py-7">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 shrink-0 text-app-primary" />
          <div><h2 className="font-bold text-app-text">Durante el mandado</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Ajustes guardados en este dispositivo para comprar con una mano.</p></div>
        </div>
        <button type="button" onClick={() => setShoppingMode(!shoppingMode)} aria-pressed={shoppingMode} className={`mt-5 flex min-h-12 w-full items-center justify-between rounded-xl border px-4 py-3 text-left ${shoppingMode ? "border-app-primary bg-app-primary/10" : "border-app-border bg-app-surface"}`}><span><strong className="block text-sm text-app-text">Modo “comprando”</strong><span className="text-xs text-app-text-muted">Texto y controles más grandes; intenta mantener la pantalla activa.</span></span><span className="text-xs font-bold uppercase text-app-primary">{shoppingMode ? "Activo" : "Inactivo"}</span></button>
        <div className="mt-6"><p className="text-sm font-bold text-app-text">Recorrido del supermercado</p><p className="mt-1 text-xs text-app-text-muted">Las categorías aparecen en este orden en tu lista.</p><div className="mt-3 space-y-2">{categoryOrder.map((category, index) => <div key={category} className="flex items-center justify-between gap-3 rounded-xl border border-app-border bg-app-surface px-3 py-2.5"><span className="text-sm font-semibold text-app-text">{index + 1}. {categoryLabels[category]}</span><span className="flex gap-1"><button type="button" disabled={index === 0} onClick={() => { const next = [...categoryOrder]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; setCategoryOrder(next); }} className="min-h-9 min-w-9 rounded-lg border border-app-border text-app-primary disabled:opacity-30" aria-label={`Mover ${categoryLabels[category]} hacia arriba`}><ArrowUp size={15} className="mx-auto" /></button><button type="button" disabled={index === categoryOrder.length - 1} onClick={() => { const next = [...categoryOrder]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; setCategoryOrder(next); }} className="min-h-9 min-w-9 rounded-lg border border-app-border text-app-primary disabled:opacity-30" aria-label={`Mover ${categoryLabels[category]} hacia abajo`}><ArrowDown size={15} className="mx-auto" /></button></span></div>)}</div></div>
      </section>

      <section className="mt-8 border-y border-app-border py-7">
        <div className="flex items-start gap-3"><FileWarning className="mt-0.5 shrink-0 text-app-primary" /><div><h2 className="font-bold text-app-text">Registro local de errores</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Guarda hasta 40 errores técnicos recientes en este dispositivo. No se suben automáticamente.</p></div></div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" disabled={!errorCount} onClick={() => downloadText("registro-de-errores-markelyst.json", JSON.stringify(readErrorLog(), null, 2), "application/json;charset=utf-8")} className="flex min-h-11 items-center gap-2 rounded-xl border border-app-border px-4 py-2 text-sm font-bold text-app-text disabled:opacity-50"><Download size={16} /> Descargar ({errorCount})</button><button type="button" disabled={!errorCount} onClick={() => { clearErrorLog(); setErrorCount(0); toast("Registro de errores limpiado", "success"); }} className="min-h-11 rounded-xl border border-app-border px-4 py-2 text-sm font-bold text-app-text disabled:opacity-50">Limpiar registro</button></div>
      </section>

      <section className="mt-8 border-l-4 border-app-success bg-app-success/10 p-5">
        <div className="flex gap-3"><Nfc className="mt-0.5 shrink-0 text-app-primary" /><div><h2 className="font-bold text-app-text">Atajo NFC</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Programa una etiqueta con <code className="rounded bg-app-surface px-1.5 py-0.5 text-xs">/casa/mandado</code>. El README explica el uso y limitaciones.</p></div></div>
      </section>
    </div>
  );
}
