import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BusquedaEmpleo, JobAlertEstado, PaginaVacantesRecientes, Postulacion, RecargaVacantesRecientes, VacanteEmpresa, VacanteEmpresaForm, VacanteRed } from '../models/empleo.model';

@Injectable({ providedIn: 'root' })
export class EmpleoService {
  private http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/empleo`;

  /**
   * Gráfico de compatibilidad del CV. Se pide siempre antes de cualquier filtro
   * y nunca dispara scraping: el backend lo arma desde la hoja de vida.
   */
  grafico(): Observable<BusquedaEmpleo> {
    return this.http.get<BusquedaEmpleo>(`${this.base}/grafico`);
  }

  /** Búsqueda con filtros. El backend responde desde el caché de 24 h si está vigente. */
  buscar(termino: string, ciudad?: string, modalidad?: string, conIa = false): Observable<BusquedaEmpleo> {
    return this.http.post<BusquedaEmpleo>(`${this.base}/buscar`, { termino, ciudad, modalidad, usarIa: conIa });
  }

  contador(ambito: 'personal' | 'empresa' = 'personal', empresaId?: string | null): Observable<{ total: number }> {
    let params = new HttpParams().set('ambito', ambito);
    if (empresaId) params = params.set('empresaId', empresaId);
    return this.http.get<{ total: number }>(`${this.base}/vacantes/contador`, { params })
      .pipe(catchError(() => of({ total: 0 })));
  }

  ultima(): Observable<BusquedaEmpleo | null> {
    return this.http.get<BusquedaEmpleo>(`${this.base}/ultima`).pipe(catchError(() => of(null)));
  }

  historial(): Observable<BusquedaEmpleo[]> {
    return this.http.get<BusquedaEmpleo[]>(`${this.base}/historial`).pipe(catchError(() => of([])));
  }

  borrar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  vacantesEmpresa(empresaId: string): Observable<VacanteEmpresa[]> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.get<VacanteEmpresa[]>(`${this.base}/vacantes`, { params })
      .pipe(catchError(() => of([])));
  }

  crearVacanteEmpresa(empresaId: string, form: VacanteEmpresaForm): Observable<VacanteEmpresa> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.post<VacanteEmpresa>(`${this.base}/vacantes`, form, { params });
  }

  cerrarVacanteEmpresa(empresaId: string, id: string): Observable<void> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.delete<void>(`${this.base}/vacantes/${id}`, { params });
  }

  vacantesRed(): Observable<VacanteRed[]> {
    return this.http.get<VacanteRed[]>(`${this.base}/vacantes/red`)
      .pipe(catchError(() => of([])));
  }

  vacantesRecientes(page = 0, size = 20): Observable<PaginaVacantesRecientes> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size));
    return this.http.get<PaginaVacantesRecientes>(`${this.base}/vacantes/recientes`, { params })
      .pipe(catchError(() => of({ items: [], pagina: page, tamano: size, total: 0, hayMas: false })));
  }

  recargarVacantesRecientes(page = 0, size = 20): Observable<RecargaVacantesRecientes> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size));
    return this.http.post<RecargaVacantesRecientes>(`${this.base}/vacantes/recargar`, {}, { params });
  }

  jobAlertEstado(): Observable<JobAlertEstado> {
    return this.http.get<JobAlertEstado>(`${environment.apiUrl}/api/users/me/job-alerts`)
      .pipe(catchError(() => of({ enabled: false })));
  }

  actualizarJobAlert(enabled: boolean): Observable<JobAlertEstado> {
    return this.http.patch<JobAlertEstado>(`${environment.apiUrl}/api/users/me/job-alerts`, { enabled });
  }

  misPostulaciones(): Observable<Postulacion[]> {
    return this.http.get<Postulacion[]>(`${this.base}/postulaciones`)
      .pipe(catchError(() => of([])));
  }

  postular(vacanteId: string, mensaje?: string): Observable<Postulacion> {
    return this.http.post<Postulacion>(`${this.base}/vacantes/${vacanteId}/postular`, { mensaje });
  }

  retirarPostulacion(postulacionId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/postulaciones/${postulacionId}`);
  }

  postulacionesVacante(empresaId: string, vacanteId: string): Observable<Postulacion[]> {
    const params = new HttpParams().set('empresaId', empresaId);
    return this.http.get<Postulacion[]>(`${this.base}/vacantes/${vacanteId}/postulaciones`, { params })
      .pipe(catchError(() => of([])));
  }
}
