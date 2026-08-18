"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { signIn, signUp } from "@/lib/api";

type FormValues = { email: string; password: string };

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>();

  async function onSubmit(values: FormValues) {
    setLoading(true);
    setMessage("");
    try {
      if (mode === "login") await signIn(values.email, values.password);
      else {
        const result = await signUp(values.email, values.password);
        if (result.needsEmailConfirmation) {
          setMessage("Cuenta creada. Revisa tu correo para confirmar la cuenta antes de entrar.");
          return;
        }
      }
      router.push("/casa/mandado");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
    } finally { setLoading(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app-bg px-5 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden border-y border-app-border bg-app-surface md:grid-cols-[0.9fr_1.1fr]">
        <div className="relative hidden overflow-hidden bg-app-primary-strong p-10 text-app-on-strong md:block">
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-app-highlight/30" />
          <div className="absolute -bottom-20 -left-16 h-56 w-56 rounded-full border-[28px] border-app-success/40" />
          <Image src="/markelyst-mark.png" alt="Markelyst" width={64} height={64} className="mb-16 rounded-2xl" priority />
          <p className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-app-highlight">Markelyst</p>
          <h1 className="max-w-xs font-serif text-5xl font-bold leading-tight">El mandado, sin vueltas.</h1>
          <p className="mt-5 max-w-xs text-sm leading-6 text-app-on-strong/75">Una lista compartida y tranquila para que en casa nunca falte lo importante.</p>
        </div>
        <div className="p-7 sm:p-12">
          <div className="mb-9 md:hidden"><Image src="/markelyst-mark.png" alt="Markelyst" width={52} height={52} className="rounded-xl" priority /></div>
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-app-accent">Markelyst · Bienvenido a casa</p>
          <h2 className="font-serif text-4xl font-bold text-app-text">{mode === "login" ? "Entrar a tu lista" : "Crea tu cuenta"}</h2>
          <p className="mt-3 text-sm leading-6 text-app-text-muted">{mode === "login" ? "Continúa donde lo dejaste." : "Empieza una lista para compartir en casa."}</p>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            <label className="block text-sm font-semibold text-app-text">Correo electrónico
              <input type="email" autoComplete="email" placeholder="tu@correo.com" className="mt-2 w-full rounded-xl border border-app-border bg-app-bg px-4 py-3 text-app-text outline-none focus:border-app-success" {...register("email", { required: "Escribe tu correo" })} />
              {errors.email && <span className="mt-1 block text-xs text-app-accent">{errors.email.message}</span>}
            </label>
            <label className="block text-sm font-semibold text-app-text">Contraseña
              <span className="relative mt-2 block"><input type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="Mínimo 6 caracteres" className="w-full rounded-xl border border-app-border bg-app-bg px-4 py-3 pr-12 text-app-text outline-none focus:border-app-success" {...register("password", { required: "Escribe tu contraseña", minLength: { value: 6, message: "Usa al menos 6 caracteres" } })} /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-app-text-muted" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button></span>
              {errors.password && <span className="mt-1 block text-xs text-app-accent">{errors.password.message}</span>}
            </label>
            {message && <p className="rounded-xl bg-app-highlight/15 px-4 py-3 text-sm text-app-text" role="status">{message}</p>}
            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-app-accent px-4 py-3.5 font-bold text-app-on-strong transition-transform active:scale-[0.98] hover:bg-app-accent/90 disabled:opacity-60">{loading ? <LoaderCircle className="animate-spin" size={19} /> : <>{mode === "login" ? "Entrar" : "Crear cuenta"}<ArrowRight size={18} /></>}</button>
          </form>
          <button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }} className="mt-7 w-full text-center text-sm font-semibold text-app-primary hover:underline">{mode === "login" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo una cuenta"}</button>
        </div>
      </div>
    </main>
  );
}
