export interface NotificacionDto {
  id: string;
  tipo: string;
  categoria: string;
  prioridad: string;
  titulo: string;
  cuerpo: string;
  actorId: string | null;
  actorNombre: string | null;
  actorUsername: string | null;
  actorAvatarUrl: string | null;
  entidadTipo: string | null;
  entidadId: string | null;
  enlace: string;
  datos: Record<string, any> | null;
  grupoClave: string | null;
  contador: number;
  leida: boolean;
  creadaEn: string;
  actualizadaEn: string | null;
  ambito?: 'PERSONAL' | 'EMPRESA';
  empresaId?: string | null;
}


export interface NotificacionesPaginaDto {
  items: NotificacionDto[];
  noLeidas: number;
  siguienteCursor: string | null;
  hayMas: boolean;
}

export interface PreferenciaCategoriaDto {
  categoria: string;
  inApp?: boolean | null;
  push?: boolean | null;
  email?: boolean | null;
}

export interface PreferenciaNotificacionDto {
  inAppActivo?: boolean | null;
  pushActivo?: boolean | null;
  emailActivo?: boolean | null;
  resumen30DiasActivo?: boolean | null;
  resumenEmailActivo?: boolean | null;
  vistaPreviaPush?: boolean | null;
  quietInicio?: string | null;
  quietFin?: string | null;
  zonaHoraria?: string | null;
  categorias?: PreferenciaCategoriaDto[] | null;
}

export interface DispositivoPushDto {
  id: string;
  plataforma: string;
  activo: boolean;
  ultimaVezEn: string | null;
}

export interface NotificacionEnVivo {
  id: string;
  tipo: string;
  categoria: string;
  prioridad: string;
  titulo: string;
  cuerpo: string;
  enlace: string;
  actorNombre: string | null;
  actorAvatarUrl: string | null;
  contador: number;
  creadaEn: number;
}

export interface ResumenMetrica {
  clave: string;
  etiqueta: string;
  valor: number;
  icono: string;
}
