export interface SerieEstadistica {
  etiqueta: string;
  valor: number;
}

export interface GrupoEstadistica {
  clave: string;
  etiqueta: string;
  valor: number;
  icono: string;
}

export interface DetalleEstadistica {
  grupo: string;
  clave?: string | null;
  etiqueta: string;
  usuario?: string | null;
  recurso?: string | null;
  enlace?: string | null;
  fecha?: string | null;
  extra?: string | null;
}

export interface MetricaEstadistica {
  clave: string;
  etiqueta: string;
  valor: number;
  icono: string;
  valorAnterior: number;
  variacion: number;
  serieDiaria: SerieEstadistica[];
  desglose?: GrupoEstadistica[];
  detalles?: DetalleEstadistica[];
}

export interface TopPublicacionEstadistica {
  id: string;
  tipo: string;
  titulo: string;
  imagenUrl: string | null;
  likes: number;
  comentarios: number;
  vistas: number;
  enlace: string;
}

export interface TopProyectoEstadistica {
  id: number;
  nombre: string;
  vistas: number;
  likes: number;
  comentarios: number;
  enlace: string;
}

export interface ActividadRecienteEstadistica {
  id: string;
  tipo: string;
  titulo: string;
  cuerpo: string;
  enlace: string;
  creadaEn: string;
  contador: number;
  leida: boolean;
}

export interface UbicacionToqueEstadistica {
  latitud: number;
  longitud: number;
  total: number;
}

export interface PanelEstadisticas {
  contexto: 'personal' | 'empresa';
  titulo: string;
  subtitulo: string;
  desde: string;
  hasta: string;
  metricas: MetricaEstadistica[];
  topPublicaciones: TopPublicacionEstadistica[];
  topProyectos: TopProyectoEstadistica[];
  actividadReciente: ActividadRecienteEstadistica[];
  toquesPorOrigen?: SerieEstadistica[];
  ubicacionesToques?: UbicacionToqueEstadistica[];
  toquesConUbicacion?: number;
  toquesTotales?: number;
}

export type AmbitoEstadisticas = 'personal' | 'empresa';

export type PeriodoEstadisticas = 7 | 30 | 90;

export interface FilaTopEstadistica {
  id: string;
  tipo: 'POST' | 'PROYECTO';
  titulo: string;
  imagenUrl: string | null;
  likes: number;
  comentarios: number;
  vistas: number;
  enlace: string;
}
