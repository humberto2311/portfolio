import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocalRegistrado } from '../../features/ubicacion/ubicacion.model';

export interface LocalApiDto {
  id: string;
  nombre: string;
  sector?: string | null;
  servicio?: string | null;
  ciudad?: string | null;
  lugar?: string | null;
  latitud: number;
  longitud: number;
  empresaId?: string | null;
  propietarioId?: string | null;
  activo?: boolean;
  ambito?: 'PERSONAL' | 'EMPRESA';
  creadoEn?: string;
}

export interface LocalesPaginaDto {
  locales: LocalApiDto[];
  total: number;
  siguienteCursor: string | null;
}

export interface LocalForm {
  nombre: string;
  sector?: string | null;
  servicio?: string | null;
  ciudad?: string | null;
  lugar?: string | null;
  latitud: number;
  longitud: number;
}

@Injectable({ providedIn: 'root' })
export class LocalesService {
  private http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/locales`;

  listar(
    ambito: 'personal' | 'empresa',
    empresaId?: string | null,
    filtros: { sector?: string; ciudad?: string; texto?: string; cursor?: string | null; limit?: number } = {},
  ): Observable<LocalesPaginaDto> {
    let params = new HttpParams().set('ambito', ambito).set('limit', String(filtros.limit ?? 50));
    if (empresaId) params = params.set('empresaId', empresaId);
    if (filtros.sector) params = params.set('sector', filtros.sector);
    if (filtros.ciudad) params = params.set('ciudad', filtros.ciudad);
    if (filtros.texto) params = params.set('texto', filtros.texto);
    if (filtros.cursor) params = params.set('cursor', filtros.cursor);
    return this.http.get<LocalesPaginaDto>(this.base, { params });
  }

  crear(ambito: 'personal' | 'empresa', empresaId: string | null, form: LocalForm): Observable<LocalApiDto> {
    let params = new HttpParams().set('ambito', ambito);
    if (empresaId) params = params.set('empresaId', empresaId);
    return this.http.post<LocalApiDto>(this.base, form, { params });
  }

  comoLocal(dto: LocalApiDto): LocalRegistrado {
    return {
      id: dto.id,
      nombre: dto.nombre,
      sector: dto.sector ?? '',
      servicio: dto.servicio ?? '',
      ciudad: dto.ciudad ?? '',
      lugar: dto.lugar ?? '',
      latitud: dto.latitud,
      longitud: dto.longitud,
      calificacion: 0,
      empresaId: dto.empresaId ?? null,
      propietarioId: dto.propietarioId ?? null,
      activo: dto.activo ?? true,
      ambito: dto.ambito ?? (dto.empresaId ? 'EMPRESA' : 'PERSONAL'),
      creadoEn: dto.creadoEn,
    };
  }
}
