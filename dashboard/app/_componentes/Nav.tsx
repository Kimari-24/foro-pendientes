"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import { BotonTema } from "./Tema";

const ENLACES = [
  { href: "/", texto: "Pendientes" },
  { href: "/clasificar", texto: "Por clasificar" },
  { href: "/metricas", texto: "Métricas" },
  { href: "/temas", texto: "Temas" },
];

// usePathname lee datos de la URL: con cacheComponents debe ir dentro de <Suspense>
export function Nav() {
  return (
    <Suspense fallback={<header className="barra h-[49px]" />}>
      <NavInterna />
    </Suspense>
  );
}

function NavInterna() {
  const ruta = usePathname();
  const router = useRouter();

  async function salir(): Promise<void> {
    await fetch("/api/auth/salir", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="barra">
      <a href="#contenido" className="saltar">
        Ir al contenido
      </a>
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center px-4">
        <Link href="/" className="mr-2 flex min-h-12 items-center gap-2 font-semibold sm:mr-6">
          {/* burbuja de diálogo: turnos por responder */}
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 4h16v12H8l-4 4z" />
            <path d="M8 9h8M8 12h5" />
          </svg>
          <span className="sr-only sm:not-sr-only">Rol</span>
        </Link>
        {ENLACES.map((e) => {
          const activo = e.href === "/" ? ruta === "/" : ruta.startsWith(e.href);
          return (
            <Link key={e.href} href={e.href} aria-current={activo ? "page" : undefined} className="btn btn--sm">
              {e.texto}
            </Link>
          );
        })}
        <BotonTema className="ml-auto" />
        <button onClick={salir} className="btn btn--sm">
          Salir
        </button>
      </nav>
    </header>
  );
}
