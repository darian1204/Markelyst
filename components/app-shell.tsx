"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, History, LogOut, Menu, Moon, Settings, Sun, X } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useApp } from "@/components/app-providers";

const links = [
  { href: "/casa/mandado", label: "Mi mandado", icon: ClipboardList },
  { href: "/casa/historial", label: "Historial", icon: History },
  { href: "/casa/configuracion", label: "Configuración", icon: Settings },
];

export function AppShell({ children, homeName }: { children: React.ReactNode; homeName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const { theme, toggleTheme } = useApp();

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-20 border-b border-sand/80 bg-cream/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 md:px-8">
          <Link href="/casa/mandado" className="flex items-center gap-3" onClick={() => setMenuOpen(false)}>
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-moss text-xl text-cream">✦</span>
            <span>
              <span className="block font-serif text-xl font-bold tracking-tight text-ink">Mandado de la casa</span>
              <span className="block text-xs text-leaf">{homeName}</span>
            </span>
          </Link>
          <button className="rounded-xl p-2 text-ink md:hidden" aria-label="Abrir menú" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegación principal">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${pathname === href ? "bg-white text-moss shadow-sm" : "text-ink/60 hover:bg-white/70"}`}>
                <Icon size={17} /> {label}
              </Link>
            ))}
            <button onClick={toggleTheme} className="ml-2 rounded-xl p-2 text-ink/50 hover:bg-white dark:text-white/60 dark:hover:bg-slate-800" aria-label="Cambiar tema">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
            <button onClick={signOut} className="rounded-xl p-2 text-ink/50 hover:bg-white dark:text-white/60 dark:hover:bg-slate-800" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></button>
          </nav>
        </div>
        {menuOpen && (
          <nav className="border-t border-sand bg-cream px-5 py-3 md:hidden" aria-label="Navegación móvil">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${pathname === href ? "bg-white text-moss" : "text-ink/70"}`}>
                <Icon size={18} /> {label}
              </Link>
            ))}
            <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-terracotta"><LogOut size={18} /> Cerrar sesión</button>
            <button onClick={toggleTheme} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-ink/70 dark:text-white/70">{theme === "light" ? <Moon size={18} /> : <Sun size={18} />} {theme === "light" ? "Tema oscuro" : "Tema claro"}</button>
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8 pb-28 md:px-8 md:py-12 md:pb-12">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 z-20 grid grid-cols-3 border-t border-sand bg-cream/95 px-2 py-2 backdrop-blur dark:border-white/10 dark:bg-slate-900/95 md:hidden" aria-label="Navegación inferior">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-semibold ${pathname === href ? "text-moss dark:text-honey" : "text-ink/45 dark:text-white/50"}`}><Icon size={20} />{label}</Link>)}
      </nav>
    </div>
  );
}
