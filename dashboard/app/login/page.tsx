"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BotonTema } from "../_componentes/Tema";

// Se crea al enviar, no al cargar el módulo: así el build no necesita las llaves de Supabase
const cliente = () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setCargando(true);
    setError("");
    const datos = new FormData(e.currentTarget);
    const sb = cliente();
    const { error } = await sb.auth.signInWithPassword({
      email: String(datos.get("email")),
      password: String(datos.get("password")),
    });
    setCargando(false);
    if (error) return setError("Correo o contraseña incorrectos");
    const yo = await fetch("/api/yo");
    if (yo.status === 403) {
      await sb.auth.signOut();
      return setError("Tu correo no está autorizado");
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-center gap-2 bg-surface p-12 lg:flex">
        <p className="lcd text-5xl text-primary">@</p>
        <p className="text-lg font-semibold">Tus turnos, a tiempo</p>
        <p className="max-w-sm text-sm text-text-muted">Qué temas esperan tu respuesta, cuánto falta para que venzan y cómo vas con tus personajes.</p>
      </section>

      <div className="relative flex items-center justify-center p-4">
        <BotonTema className="btn--ghost absolute top-4 right-4" />
        <form onSubmit={entrar} className="w-full max-w-sm space-y-4">
          <h1 className="text-xl font-semibold">Pendientes de rol</h1>
          <p className="text-sm text-text-muted">Inicia sesión con tu correo autorizado.</p>
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Correo</span>
            <input name="email" type="email" required autoComplete="email" className="input" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-text-muted">Contraseña</span>
            <input name="password" type="password" required autoComplete="current-password" className="input" />
          </label>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <button disabled={cargando} className="btn btn--primary w-full">
            {cargando ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
