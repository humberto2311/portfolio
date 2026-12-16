export type EntidadTipo = 'POST' | 'FOTO' | 'PROYECTO' | 'COMENTARIO';

export type ReaccionTipo = 'LIKE' | 'LOVE' | 'CELEBRATE' | 'SUPPORT' | 'FUNNY' | 'WOW' | 'SAD';

export interface ReaccionOpcion {
  tipo: ReaccionTipo;
  etiqueta: string;
  icono: string;
  emoji: string;
  color: string;
}

export const REACCIONES: ReaccionOpcion[] = [
  { tipo: 'LIKE', etiqueta: 'Me gusta', icono: 'fa-thumbs-up', emoji: '👍', color: '#3b82f6' },
  { tipo: 'LOVE', etiqueta: 'Me encanta', icono: 'fa-heart', emoji: '❤️', color: '#ef4444' },
  { tipo: 'FUNNY', etiqueta: 'Me divierte', icono: 'fa-face-laugh-squint', emoji: '😆', color: '#eab308' },
  { tipo: 'WOW', etiqueta: 'Me asombra', icono: 'fa-face-surprise', emoji: '😮', color: '#f59e0b' },
  { tipo: 'SAD', etiqueta: 'Me entristece', icono: 'fa-face-sad-tear', emoji: '😢', color: '#64748b' },
  { tipo: 'CELEBRATE', etiqueta: 'Me enoja', icono: 'fa-face-angry', emoji: '😡', color: '#dc2626' },
  { tipo: 'SUPPORT', etiqueta: 'Me importa', icono: 'fa-hand-holding-heart', emoji: '🤗', color: '#8b5cf6' },
];

export function opcionReaccion(tipo?: string | null): ReaccionOpcion {
  return REACCIONES.find((r) => r.tipo === tipo) ?? REACCIONES[0];
}

export interface LikeUsuarioDto {
  usuarioId: string;
  nombre: string;
  username: string;
  avatarUrl: string | null;
  amigosEnComun: number;
  sigoA: boolean;
  meSigue: boolean;
  esMiAmigo: boolean;
  reaccion: ReaccionTipo;
  yo: boolean;
}

export interface LikeListadoDto {
  entidadTipo: string;
  entidadId: string;
  total: number;
  porReaccion: Record<string, number>;
  items: LikeUsuarioDto[];
  siguienteCursor: string | null;
  hayMas: boolean;
}

export interface AvatarDestacadoDto {
  usuarioId: string;
  nombre: string;
  avatarUrl: string | null;
  reaccion: ReaccionTipo;
  yo: boolean;
}

export interface LikeResumenDto {
  total: number;
  porReaccion: Record<string, number>;
  avataresDestacados: AvatarDestacadoDto[];
  incluyeAlUsuarioActual: boolean;
  textoResumen: string;
}

export interface LikeResultadoDto {
  liked: boolean;
  reaccion: ReaccionTipo | null;
  total: number;
  porReaccion: Record<string, number>;
}
