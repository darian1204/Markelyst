"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle, Moon, Nfc, Palette, Save, Sparkles, Sun, UserRound } from "lucide-react";
import { getCurrentUser, getHousehold, updateDisplayName, updateHouseholdName } from "@/lib/api";
import type { Household, HouseholdMember } from "@/lib/types";
import { useApp, type Theme } from "@/components/app-providers";
import { HouseholdSetup } from "@/components/household-setup";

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
  const { theme, setTheme, toast } = useApp();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const user = await getCurrentUser();
        if (!user) return;
        setUserId(user.id);
        setEmail(user.email ?? "");
        setDisplayName(user.display_name ?? "");
        const { household: nextHousehold, members: nextMembers } = await getHousehold();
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

      <section className="mt-8 border-y border-app-border py-7">
        <h2 className="font-bold text-app-text">Casa compartida</h2>
        <p className="mt-2 text-sm text-app-text-muted">Código de acceso: <strong className="text-app-primary">{household?.access_code}</strong></p>
        <div className="mt-4 space-y-2">{members.map((member) => <p key={member.id} className="text-sm text-app-text-muted">{member.display_name ?? "Sin nombre"} · {member.role === "owner" ? "propietario" : "miembro"}</p>)}</div>
      </section>

      <section className="mt-8 border-l-4 border-app-success bg-app-success/10 p-5">
        <div className="flex gap-3"><Nfc className="mt-0.5 shrink-0 text-app-primary" /><div><h2 className="font-bold text-app-text">Atajo NFC</h2><p className="mt-1 text-sm leading-6 text-app-text-muted">Programa una etiqueta con <code className="rounded bg-app-surface px-1.5 py-0.5 text-xs">/casa/mandado</code>. El README explica el uso y limitaciones.</p></div></div>
      </section>
    </div>
  );
}
