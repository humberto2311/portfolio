export interface SerieAnalitica {
  etiqueta: string;
  valor: number;
}

export interface MetricaAnalitica {
  clave: string;
  etiqueta: string;
  valor: number;
  icono: string;
}

export interface AnaliticaPanel {
  contexto: 'personal' | 'empresa';
  titulo: string;
  subtitulo: string;
  desde: string;
  hasta: string;
  metricas: MetricaAnalitica[];
  visitasPorDia: SerieAnalitica[];
  origenes: SerieAnalitica[];
  clicsEnlaces: SerieAnalitica[];
  rendimientoEmpleados: SerieAnalitica[];
  ventasPos?: SerieAnalitica[];
  likesPorProyecto?: SerieAnalitica[];
  comentariosPorProyecto?: SerieAnalitica[];
  vistasPorProyecto?: SerieAnalitica[];
  seguimientoNfc?: SerieAnalitica[];
  ubicacionesToques?: { latitud: number; longitud: number; total: number; tipo?: 'PERSONAL' | 'EMPRESARIAL' | 'EMPRESA' }[];
  toquesConUbicacion?: number;
  toquesTotales?: number;
}

/** El estado que la persona pone a un contacto que conoció por un toque NFC. */
export type EstadoSeguimiento =
  | 'nuevo'
  | 'seguir'
  | 'llamar_despues'
  | 'escribir_correo'
  | 'reunion'
  | 'en_espera'
  | 'contactado'
  | 'descartado';

export interface FilaSeguimiento {
  contactoId: string;
  nombre: string | null;
  correo: string | null;
  estado: EstadoSeguimiento;
  nota: string | null;
  recordarEn: string | null;
  actualizadoEn: string | null;
  origen?: string | null;
  enlace?: string | null;
  ultimoToqueEn?: string | null;
}

export interface HojaExportacion {
  titulo: string;
  encabezados: string[];
  filas: Array<Array<string | number>>;
  total: number;
}
