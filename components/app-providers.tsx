"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

export type Theme = "light" | "dark" | "minimal";
type Toast = { id: number; message: string; tone: "success" | "error" | "info" };
type AppContextValue = { theme: Theme; setTheme: (theme: Theme) => void; toggleTheme: () => void; toast: (message: string, tone?: Toast["tone"]) => void };

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const applyTheme = useCallback((next: Theme) => {
    setTheme(next);
    window.localStorage.setItem("la-lista-theme", next);
    document.documentElement.dataset.theme = next;
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("la-lista-theme") as Theme | null;
    const initial = saved === "light" || saved === "dark" || saved === "minimal"
      ? saved
      : "light";
    applyTheme(initial);
  }, [applyTheme]);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === "light" ? "dark" : theme === "dark" ? "minimal" : "light");
  }, [applyTheme, theme]);

  const toast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((entry) => entry.id !== id)), 3200);
  }, []);

  return <AppContext.Provider value={{ theme, setTheme: applyTheme, toggleTheme, toast }}>
    {children}
    <div className="fixed right-4 top-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
      {toasts.map((entry) => <div key={entry.id} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${entry.tone === "error" ? "border-app-accent/30 bg-app-accent text-app-on-strong" : entry.tone === "success" ? "border-app-success/30 bg-app-success text-app-on-strong" : "border-app-border bg-app-surface text-app-text"}`}>
        {entry.tone === "success" && <CheckCircle2 size={18} />}
        <span className="flex-1">{entry.message}</span>
        <button onClick={() => setToasts((current) => current.filter((item) => item.id !== entry.id))} aria-label="Cerrar notificación"><X size={16} /></button>
      </div>)}
    </div>
  </AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp debe usarse dentro de AppProviders");
  return context;
}
