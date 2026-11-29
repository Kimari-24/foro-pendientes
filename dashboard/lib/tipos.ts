import type { ForoBasico } from "./enlaces";

export type EstadoPendiente = "abierto" | "cerrado_a_tiempo" | "atrasado" | "cerrado_tarde" | "dormido" | "descartado";
export type PlazoModo = "tipo" | "horas" | "fecha" | "fin_de_mes" | "sin_plazo";

export interface Pendiente {
  id: number;
  temaId: number | null;
  titulo: string;
  url: string | null;
  foro: string;
  personaje: string | null;
  tipo: string | null;
  /** Tiene vencimiento: cuenta para el porcentaje a tiempo. */
  conPlazo: boolean;
  /** El tema aún no se clasificó en el dashboard. */
  sinClasificar: boolean;
  /** Anotado con /nuevo: no tiene tema que lo cierre. */
  manual: boolean;
  creadoEn: string; // ISO, fecha del mensaje ajeno
  venceEn: string | null;
  cerradoEn: string | null;
  estado: EstadoPendiente;
}

export interface Tema {
  id: number;
  titulo: string;
  /** Nombre confirmado de la dinámica; si no hay, el título. */
  nombre: string;
  url: string;
  foro: string;
  seccion: string | null;
  personaje: string | null;
  tipoId: number | null;
  tipo: string | null;
  estado: "activo" | "archivado";
  clasificado: boolean;
  plazoModo: PlazoModo;
  plazoHoras: number | null;
  venceEl: string | null;
  /** Fecha del primer mensaje guardado (cuándo empecé a seguirlo). */
  detectadoEn: string | null;
}

export interface TipoActividad {
  id: number;
  nombre: string;
  plazoHoras: number | null;
  plazoFinDeMes: boolean;
  secciones: string[];
}

export type RespuestaCheckin = "si" | "no" | "atrasado";

export interface Checkin {
  fecha: string; // YYYY-MM-DD, hora de CDMX
  respuesta: RespuestaCheckin;
  nota: string | null;
}

export interface PersonajeBasico {
  id: number;
  nombre: string;
  foroId: number;
}

export interface Datos {
  pendientes: Pendiente[];
  temas: Tema[];
  checkins: Checkin[];
  tipos: TipoActividad[];
  foros: ForoBasico[];
  personajes: PersonajeBasico[];
}
