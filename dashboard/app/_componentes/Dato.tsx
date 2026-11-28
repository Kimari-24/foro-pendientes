/** Dato de apoyo en la cabecera: etiqueta gris + cifra en mono. */
export function Dato({ titulo, valor, tono = "" }: { titulo: string; valor: number | string; tono?: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-text-muted">{titulo}</dt>
      <dd className={`lcd ${tono}`}>{valor}</dd>
    </div>
  );
}

/** Barra horizontal de una sola serie (sin color de categoría): longitud = magnitud. */
export function Barra({ valor, maximo, etiqueta }: { valor: number; maximo: number; etiqueta: string }) {
  const ancho = maximo > 0 ? Math.max(valor > 0 ? 2 : 0, Math.round((valor / maximo) * 100)) : 0;
  return (
    <span className="flex items-center gap-2" title={etiqueta}>
      <span className="h-2 flex-1">
        <span className="block h-full bg-primary" style={{ width: `${ancho}%` }} />
      </span>
    </span>
  );
}
