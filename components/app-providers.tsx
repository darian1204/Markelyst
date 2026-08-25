"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { supermarketCategoryOrder } from "@/lib/product-utils";
import { recordClientError } from "@/lib/error-log";
import type { ItemCategory } from "@/lib/types";

export type Theme = "light" | "dark" | "minimal";
type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; message: string; tone: "success" | "error" | "info"; action?: ToastAction };
type AppContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  toast: (message: string, tone?: Toast["tone"], action?: ToastAction) => void;
  online: boolean;
  shoppingMode: boolean;
  setShoppingMode: (enabled: boolean) => void;
  categoryOrder: ItemCategory[];
  setCategoryOrder: (order: ItemCategory[]) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);
  const [shoppingMode, setShoppingModeState] = useState(false);
  const [categoryOrder, setCategoryOrderState] = useState<ItemCategory[]>(supermarketCategoryOrder);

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

  const setShoppingMode = useCallback((enabled: boolean) => {
    setShoppingModeState(enabled);
    window.localStorage.setItem("la-lista-shopping-mode", String(enabled));
  }, []);

  const setCategoryOrder = useCallback((order: ItemCategory[]) => {
    const valid = supermarketCategoryOrder.filter((category) => order.includes(category));
    const next = [...valid, ...supermarketCategoryOrder.filter((category) => !valid.includes(category))];
    setCategoryOrderState(next);
    window.localStorage.setItem("la-lista-category-order", JSON.stringify(next));
  }, []);

  useEffect(() => {
    const savedMode = window.localStorage.getItem("la-lista-shopping-mode");
    setShoppingModeState(savedMode === "true");
    const savedOrder = window.localStorage.getItem("la-lista-category-order");
    if (savedOrder) {
      try { setCategoryOrder(JSON.parse(savedOrder) as ItemCategory[]); } catch { /* usa el orden predeterminado */ }
    }
  }, [setCategoryOrder]);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    const onAuthExpired = () => { if (window.location.pathname !== "/login") window.location.assign("/login?expired=1"); };
    const onError = (event: ErrorEvent) => recordClientError(event.error ?? event.message, "window.error");
    const onRejection = (event: PromiseRejectionEvent) => recordClientError(event.reason, "unhandledrejection");
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    window.addEventListener("auth-expired", onAuthExpired);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("auth-expired", onAuthExpired);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  const toast = useCallback((message: string, tone: Toast["tone"] = "info", action?: ToastAction) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone, action }]);
    window.setTimeout(() => setToasts((current) => current.filter((entry) => entry.id !== id)), 3200);
  }, []);

  return <AppContext.Provider value={{ theme, setTheme: applyTheme, toggleTheme, toast, online, shoppingMode, setShoppingMode, categoryOrder, setCategoryOrder }}>
    {children}
    {!online && <div role="status" className="fixed inset-x-4 top-4 z-40 rounded-xl border border-app-accent/30 bg-app-accent px-4 py-3 text-center text-sm font-semibold text-app-on-strong shadow-lg">Sin conexión. Puedes consultar lo que ya está cargado; vuelve a conectarte antes de hacer cambios.</div>}
    <div className="fixed right-4 top-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
      {toasts.map((entry) => <div key={entry.id} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${entry.tone === "error" ? "border-app-accent/30 bg-app-accent text-app-on-strong" : entry.tone === "success" ? "border-app-success/30 bg-app-success text-app-on-strong" : "border-app-border bg-app-surface text-app-text"}`}>
        {entry.tone === "success" && <CheckCircle2 size={18} />}
        <span className="flex-1">{entry.message}</span>
        {entry.action && <button type="button" onClick={() => { entry.action?.onClick(); setToasts((current) => current.filter((item) => item.id !== entry.id)); }} className="min-h-9 rounded-lg border border-current px-3 text-xs font-bold uppercase tracking-wide">{entry.action.label}</button>}
        <button type="button" onClick={() => setToasts((current) => current.filter((item) => item.id !== entry.id))} className="min-h-9 min-w-9" aria-label="Cerrar notificación"><X size={16} /></button>
      </div>)}
    </div>
  </AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp debe usarse dentro de AppProviders");
  return context;
}
