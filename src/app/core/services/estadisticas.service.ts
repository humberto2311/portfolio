import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AmbitoEstadisticas, PanelEstadisticas } from '../models/estadisticas.model';

@Injectable({ providedIn: 'root' })
export class EstadisticasService {

  private http = inject(HttpClient);
  private readonly API = `${environment.apiUrl}/api/analitica`;

  panel(ambito: AmbitoEstadisticas, empresaId: string | null, desde?: string, hasta?: string): Observable<PanelEstadisticas> {
    let params = new HttpParams().set('ambito', ambito);
    if (empresaId) params = params.set('empresaId', empresaId);
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);

    return this.http.get<PanelEstadisticas>(`${this.API}/panel`, { params });
  }
}
