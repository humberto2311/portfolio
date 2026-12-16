import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LikeToggleResponse } from '../models/perfil.model';
import {
  LikeListadoDto,
  LikeResultadoDto,
  LikeResumenDto,
  ReaccionTipo,
} from '../models/reacciones.model';

@Injectable({ providedIn: 'root' })
export class LikeService {
  private http = inject(HttpClient);
  private readonly API = `${environment.apiUrl}/api/posts`;
  private readonly API_LIKES = `${environment.apiUrl}/api/likes`;

  readonly version = signal(0);

  toggle(postId: string): Observable<LikeToggleResponse> {
    return this.http.post<LikeToggleResponse>(
      `${this.API}/${postId}/likes`,
      {}
    ).pipe(tap(() => this.version.update((v) => v + 1)));
  }

  count(postId: string): Observable<number> {
    return this.http.get<number>(`${this.API}/${postId}/likes/count`);
  }

  listar(
    entidadTipo: string,
    entidadId: string,
    reaccion?: string | null,
    cursor?: string | null,
    limit = 20
  ): Observable<LikeListadoDto> {
    let params = new HttpParams()
      .set('entidadTipo', entidadTipo)
      .set('entidadId', entidadId)
      .set('limit', String(limit));
    if (reaccion) params = params.set('reaccion', reaccion);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<LikeListadoDto>(`${this.API_LIKES}`, { params });
  }

  resumen(entidadTipo: string, entidadId: string): Observable<LikeResumenDto> {
    const params = new HttpParams()
      .set('entidadTipo', entidadTipo)
      .set('entidadId', entidadId);
    return this.http.get<LikeResumenDto>(`${this.API_LIKES}/resumen`, { params });
  }

  reaccionar(
    entidadTipo: string,
    entidadId: string,
    reaccion: ReaccionTipo
  ): Observable<LikeResultadoDto> {
    return this.http
      .post<LikeResultadoDto>(`${this.API_LIKES}`, { entidadTipo, entidadId, reaccion })
      .pipe(tap(() => this.version.update((v) => v + 1)));
  }

  quitar(entidadTipo: string, entidadId: string): Observable<LikeResultadoDto> {
    const params = new HttpParams()
      .set('entidadTipo', entidadTipo)
      .set('entidadId', entidadId);
    return this.http
      .delete<LikeResultadoDto>(`${this.API_LIKES}`, { params })
      .pipe(tap(() => this.version.update((v) => v + 1)));
  }
}
