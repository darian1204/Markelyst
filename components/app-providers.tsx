"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

type Theme = "light" | "dark";
type Toast = { id: number; message: string; tone: "success" | "error" | "info" };
type AppContextValue = { theme: Theme; toggleTheme: () => void; toast: (message: string, tone?: Toast["tone"]) => void };

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const saved = window.localStorage.getItem("la-lista-theme") as Theme | null;
    const initial = saved ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "light" ? "dark" : "light";
      window.localStorage.setItem("la-lista-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const toast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((entry) => entry.id !== id)), 3200);
  }, []);

  return <AppContext.Provider value={{ theme, toggleTheme, toast }}>
    {children}
    <div className="fixed right-4 top-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
      {toasts.map((entry) => <div key={entry.id} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${entry.tone === "error" ? "border-terracotta/30 bg-terracotta text-white" : entry.tone === "success" ? "border-leaf/30 bg-leaf text-white" : "border-sand bg-white text-ink dark:bg-slate-800 dark:text-white"}`}>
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
