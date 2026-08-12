"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { ArrowRight, Eye, EyeOff, LoaderCircle, ShoppingBasket } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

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
    const supabase = createClient();
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword(values)
      : await supabase.auth.signUp({ email: values.email, password: values.password });
    setLoading(false);
    if (result.error) {
      setMessage(mode === "login" ? "El correo o la contraseña no son correctos." : result.error.message);
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setMessage("Revisa tu correo para confirmar tu cuenta.");
      return;
    }
    router.push("/casa/mandado");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-[2rem] bg-white shadow-card md:grid-cols-[0.9fr_1.1fr]">
        <div className="relative hidden overflow-hidden bg-moss p-10 text-cream md:block">
          <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-honey/30" />
          <div className="absolute -bottom-20 -left-16 h-56 w-56 rounded-full border-[28px] border-leaf/40" />
          <ShoppingBasket size={38} className="mb-20 text-honey" />
          <h1 className="max-w-xs font-serif text-5xl font-bold leading-tight">El mandado, sin vueltas.</h1>
          <p className="mt-5 max-w-xs text-sm leading-6 text-cream/75">Una lista compartida y tranquila para que en casa nunca falte lo importante.</p>
        </div>
        <div className="p-7 sm:p-12">
          <div className="mb-9 md:hidden"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-moss text-2xl text-cream">✦</span></div>
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-terracotta">Bienvenido a casa</p>
          <h2 className="font-serif text-4xl font-bold text-ink">{mode === "login" ? "Entrar a tu lista" : "Crea tu cuenta"}</h2>
          <p className="mt-3 text-sm leading-6 text-ink/60">{mode === "login" ? "Continúa donde lo dejaste." : "Empieza una lista para compartir en casa."}</p>
          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            <label className="block text-sm font-semibold text-ink">Correo electrónico
              <input type="email" autoComplete="email" placeholder="tu@correo.com" className="mt-2 w-full rounded-xl border border-sand bg-cream px-4 py-3 text-ink outline-none focus:border-leaf" {...register("email", { required: "Escribe tu correo" })} />
              {errors.email && <span className="mt-1 block text-xs text-terracotta">{errors.email.message}</span>}
            </label>
            <label className="block text-sm font-semibold text-ink">Contraseña
              <span className="relative mt-2 block"><input type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="Mínimo 6 caracteres" className="w-full rounded-xl border border-sand bg-cream px-4 py-3 pr-12 text-ink outline-none focus:border-leaf" {...register("password", { required: "Escribe tu contraseña", minLength: { value: 6, message: "Usa al menos 6 caracteres" } })} /><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-ink/40" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button></span>
              {errors.password && <span className="mt-1 block text-xs text-terracotta">{errors.password.message}</span>}
            </label>
            {message && <p className="rounded-xl bg-honey/15 px-4 py-3 text-sm text-ink" role="status">{message}</p>}
            <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-terracotta px-4 py-3.5 font-bold text-white transition hover:bg-terracotta/90 disabled:opacity-60">{loading ? <LoaderCircle className="animate-spin" size={19} /> : <>{mode === "login" ? "Entrar" : "Crear cuenta"}<ArrowRight size={18} /></>}</button>
          </form>
          <button onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }} className="mt-7 w-full text-center text-sm font-semibold text-moss hover:underline">{mode === "login" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo una cuenta"}</button>
        </div>
      </div>
    </main>
  );
}
