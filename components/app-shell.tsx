"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Calculator, ClipboardList, History, LogOut, Moon, MoreVertical, RefreshCw, Settings, Sparkles, Sun, X } from "lucide-react";
import { useState } from "react";
import { signOut as signOutApi } from "@/lib/api";
import { useApp } from "@/components/app-providers";
import { HouseholdSwitcher } from "@/components/household-switcher";
import FloatingNavigation from "@/components/rareui/FloatingNavigation/FloatingNavigation";

const links = [
  { href: "/casa/mandado", label: "Mi mandado", icon: ClipboardList },
  { href: "/casa/presupuesto", label: "Presupuesto", icon: Calculator },
  { href: "/casa/historial", label: "Historial", icon: History },
  { href: "/casa/configuracion", label: "Configuración", icon: Settings },
];

const floatingNavigationItems = [
  { id: "/casa/mandado", label: "Lista", icon: <ClipboardList size={20} /> },
  { id: "/casa/presupuesto", label: "Presupuesto", icon: <Calculator size={20} /> },
  { id: "/casa/historial", label: "Historial", icon: <History size={20} /> },
  { id: "/casa/configuracion", label: "Configuración", icon: <Settings size={20} /> },
];

export function AppShell({ children, homeName }: { children: React.ReactNode; homeName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const { theme, toggleTheme } = useApp();

  async function signOut() {
    await signOutApi();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-app-bg">
      <header className="sticky top-0 z-20 border-b border-app-border/80 bg-app-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 md:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-app-primary-strong shadow-sm transition-transform active:scale-90">
              <Link href="/casa/mandado" onClick={() => setMenuOpen(false)}><Image src="/markelyst-mark.png" alt="" width={40} height={40} className="h-full w-full object-cover" priority /></Link>
            </span>
            <span className="min-w-0">
              <Link href="/casa/mandado" onClick={() => setMenuOpen(false)} className="block font-serif text-xl font-bold tracking-tight text-app-text">Markelyst</Link>
              <HouseholdSwitcher currentName={homeName} />
            </span>
          </div>
          {pathname === "/casa/mandado" && <button type="button" onClick={() => window.dispatchEvent(new Event("refresh-list"))} className="ml-auto mr-1 min-h-11 min-w-11 rounded-xl p-2 text-app-text-muted transition-transform active:scale-90 hover:text-app-primary md:hidden" aria-label="Actualizar lista" title="Actualizar lista"><RefreshCw size={19} /></button>}
          <button type="button" className="min-h-11 min-w-11 rounded-xl p-2 text-app-text transition-transform active:scale-90 md:hidden" aria-label="Abrir menú" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={22} /> : <MoreVertical size={22} />}
          </button>
          <nav className="hidden items-center gap-5 md:flex" aria-label="Navegación principal">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={`flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-semibold transition ${pathname === href ? "border-app-accent text-app-text" : "border-transparent text-app-text-muted hover:border-app-border hover:text-app-text"}`}>
                <Icon size={17} /> {label}
              </Link>
            ))}
            {pathname === "/casa/mandado" && <button type="button" onClick={() => window.dispatchEvent(new Event("refresh-list"))} className="ml-1 border-l border-app-border pl-5 text-app-text-muted hover:text-app-primary" aria-label="Actualizar lista" title="Actualizar lista"><RefreshCw size={18} /></button>}
            <button type="button" onClick={toggleTheme} className="ml-1 min-h-11 min-w-11 border-l border-app-border pl-5 text-app-text-muted hover:text-app-text" aria-label="Cambiar tema">{theme === "light" ? <Moon size={18} /> : theme === "dark" ? <Sparkles size={18} /> : <Sun size={18} />}</button>
            <button type="button" onClick={signOut} className="min-h-11 min-w-11 text-app-text-muted hover:text-app-accent" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></button>
          </nav>
        </div>
        {menuOpen && (
          <nav className="animate-mobile-menu-in border-t border-app-border bg-app-bg px-5 py-3 md:hidden" aria-label="Navegación móvil">
            {links.filter(({ href }) => href !== "/casa/configuracion").map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-transform active:scale-[0.98] ${pathname === href ? "bg-app-surface text-app-primary" : "text-app-text-muted"}`}>
                <Icon size={18} /> {label}
              </Link>
            ))}
            <Link href="/casa/configuracion" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-app-text-muted transition-transform active:scale-[0.98]"><Settings size={18} /> Configuración</Link>
            <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-app-accent"><LogOut size={18} /> Cerrar sesión</button>
            <button onClick={toggleTheme} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-app-text-muted ">{theme === "light" ? <Moon size={18} /> : theme === "dark" ? <Sparkles size={18} /> : <Sun size={18} />} {theme === "light" ? "Tema oscuro" : theme === "dark" ? "Tema minimalista" : "Tema claro"}</button>
          </nav>
        )}
      </header>
      <main className={`animate-page-enter mx-auto min-h-[calc(100dvh-5.5rem)] max-w-6xl px-5 pb-28 md:min-h-0 md:px-10 ${pathname === "/casa/mandado" ? "py-3 md:py-12 md:pb-16" : "py-10 md:py-16 md:pb-16"}`}>{children}</main>
      <FloatingNavigation
        items={floatingNavigationItems}
        activeId={links.some(({ href }) => href === pathname) ? pathname : "/casa/mandado"}
        onItemSelect={(id) => {
          setMenuOpen(false);
          if (id !== pathname) router.push(id);
        }}
        aria-label="Navegación inferior"
        className="bottom-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
      />
    </div>
  );
}
