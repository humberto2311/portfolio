export type LlamadaTipo = 'AUDIO' | 'VIDEO';
export type LlamadaEstado = 'SONANDO' | 'ACEPTADA' | 'RECHAZADA' | 'FINALIZADA';

export interface LlamadaDto {
  id: string;
  conversacionId: string;
  deId: string;
  deNombre: string;
  paraId: string;
  paraNombre: string;
  tipo: LlamadaTipo;
  estado: LlamadaEstado;
  creadoEn: number;
}

export interface LlamadaEnVivo {
  llamadaId: string;
  conversacionId: string;
  deId: string;
  deNombre: string;
  paraId: string;
  paraNombre: string;
  tipo: LlamadaTipo;
  estado: LlamadaEstado;
  seq?: number | null;
  senalTipo?: string | null;
  sdp?: string | null;
  candidate?: string | null;
}

export interface SenalLlamadaDto {
  tipo: 'OFFER' | 'ANSWER' | 'ICE';
  sdp?: string;
  candidate?: string;
}

export interface SenalDto {
  seq: number;
  tipo: 'OFFER' | 'ANSWER' | 'ICE' | string;
  sdp?: string | null;
  candidate?: string | null;
}

export interface SenalesLlamadaDto {
  estado: LlamadaEstado;
  tipo: LlamadaTipo;
  senales: SenalDto[];
}

export interface ContactoLlamada {
  id: string;
  name: string;
  avatar: string;
}
