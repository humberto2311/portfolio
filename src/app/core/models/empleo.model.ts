export interface Vacante {
  id?: number | string;
  cargo: string;
  empresa?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  enlace?: string | null;
  descripcion?: string | null;
  puntaje: number;
  nivel?: 'alta' | 'media' | 'baja' | null;
  origenPuntaje?: string | null;
  portal?: string | null;
  coincidencias: string[];
  faltantes: string[];
  sugerencias?: string[];
  origen?: 'externa' | 'red';
  clave?: string;
  empresaSlug?: string | null;
  empresaLogoUrl?: string | null;
  creadaEn?: string | null;
  vacanteRedId?: string | null;
  yaPostulado?: boolean;
  postulacionId?: string | null;
  estadoPostulacion?: string | null;
  creadaPostulacion?: string | null;
}

export interface GraficoItem {
  etiqueta: string;
  valor: number;
  nota?: string | null;
}

export interface GraficoDimension {
  clave: string;
  etiqueta: string;
  valor: number;
  maximo: number;
  porcentaje: number;
  items: GraficoItem[];
}

export interface Candidata {
  posicion: number;
  cargo: string;
  empresa?: string | null;
  ubicacion?: string | null;
  portal?: string | null;
  enlace?: string | null;
  probabilidad: number;
  brecha: number;
  coincidencias: string[];
  faltantes: string[];
}

export interface GraficoCv {
  desdeCv: boolean;
  titular?: string | null;
  resumen?: string | null;
  aniosExperiencia: number;
  indiceGeneral: number;
  dimensiones: GraficoDimension[];
  recomendaciones: string[];
  /** Vacantes ordenadas por probabilidad de pasar el filtro. */
  candidatas: Candidata[];
}

export interface BusquedaEmpleo {
  id?: number;
  termino: string;
  ciudad?: string | null;
  modalidad?: string | null;
  creadaEn?: string | null;
  expiraEn?: string | null;
  cacheada?: boolean | null;
  horasRestantes?: number | null;
  vacantes: number;
  mejorPuntaje: number;
  resultados: Vacante[];
  grafico?: GraficoCv | null;
  aviso?: string | null;
  filtroIa?: boolean | null;
  iaDisponible?: boolean | null;
}

export interface VacanteExternaReciente {
  id: string;
  fuente?: string | null;
  idExterno?: string | null;
  cargo: string;
  empresa?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  enlace?: string | null;
  descripcion?: string | null;
  portal?: string | null;
  creadaEn?: string | null;
  puntaje: number;
  nivel?: 'alta' | 'media' | 'baja' | null;
  origenPuntaje?: string | null;
  coincidencias: string[];
  faltantes: string[];
  sugerencias: string[];
}

export interface PaginaVacantesRecientes {
  items: VacanteExternaReciente[];
  pagina: number;
  tamano: number;
  total: number;
  hayMas: boolean;
}

export interface RecargaVacantesRecientes {
  pagina: PaginaVacantesRecientes;
  nuevas: number;
  actualizadas: number;
  errores: number;
  completada: boolean;
}

export interface JobAlertEstado {
  enabled: boolean;
}

export interface VacanteEmpresa {
  id: string;
  empresaId: string;
  creadorId: string;
  cargo: string;
  descripcion?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  enlace?: string | null;
  activa: boolean;
  creadaEn: string;
}

export interface VacanteEmpresaForm {
  cargo: string;
  descripcion?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  enlace?: string | null;
}

export interface VacanteRed {
  id: string;
  empresaId: string;
  empresaNombre: string;
  empresaSlug: string;
  empresaLogoUrl?: string | null;
  cargo: string;
  descripcion?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  enlace?: string | null;
  creadaEn: string;
  puntaje: number;
  nivel?: 'alta' | 'media' | 'baja' | null;
  origenPuntaje?: string | null;
  coincidencias: string[];
  faltantes: string[];
  sugerencias: string[];
  yaPostulado: boolean;
}

export interface Postulacion {
  id: string;
  vacanteId: string;
  vacanteCargo: string;
  empresaId: string;
  empresaNombre: string;
  empresaSlug: string;
  empresaLogoUrl?: string | null;
  ubicacion?: string | null;
  modalidad?: string | null;
  salario?: string | null;
  candidatoId: string;
  candidatoNombre?: string | null;
  candidatoEmail?: string | null;
  mensaje?: string | null;
  puntaje: number;
  estado: string;
  creadaEn: string;
}
