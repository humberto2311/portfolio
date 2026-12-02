import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subscription, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EnVivoService } from './en-vivo.service';
import { VideoYouTube } from './youtube.service';

/** Lo que el servidor manda a todos los del chat cada vez que la sala cambia. */
export interface SalaYouTube {
  conversacionId: string;
  video: VideoYouTube | null;
  cola: VideoYouTube[];
  sonando: boolean;
  /** Segundos del video en el instante `actualizadoEn`. */
  posicion: number;
  /** Hora del servidor (ms) en que se fijó `posicion`. */
  actualizadoEn: number;
  /** Hora del servidor (ms) al mandar este mensaje: sirve para corregir el reloj local. */
  servidorAhora: number;
  version: number;
  accion: string;
  porId: string | null;
  porNombre: string | null;
}

/**
 * Sala de YouTube de un chat: todos los que se unen ven lo mismo en el mismo segundo.
 *
 * <p>El servidor guarda dónde va el video (segundo + hora); cada navegador calcula el
 * segundo actual con su reloj corregido y se ajusta si se aleja. Cualquiera del chat
 * puede poner, pausar, mover o saltar.</p>
 */
@Injectable({ providedIn: 'root' })
export class SalaYouTubeService {
  private readonly http = inject(HttpClient);
  private readonly enVivo = inject(EnVivoService);

  /** Chat cuya sala estoy viendo (me uní). */
  readonly unidaA = signal<string | null>(null);
  /** Estado de la sala del chat abierto (aunque todavía no me haya unido). */
  readonly sala = signal<SalaYouTube | null>(null);
  readonly activa = computed(() => this.unidaA() !== null);

  /** Diferencia (ms) entre el reloj del servidor y el mío. */
  private desfase = 0;
  private observada: string | null = null;
  private escucha: Subscription | null = null;

  /** Empieza a seguir la sala de un chat (para avisar "X puso un video"). */
  observar(conversacionId: string | null | undefined): void {
    if (!conversacionId) {
      if (!this.unidaA()) this.dejarDeObservar();
      return;
    }
    if (this.observada === conversacionId) return;
    if (this.unidaA() && this.unidaA() !== conversacionId) return; // sigo en la otra sala

    this.dejarDeObservar();
    this.observada = conversacionId;

    this.escucha = this.enVivo.escuchar<SalaYouTube>(`/topic/sala.${conversacionId}`)
      .subscribe((sala) => this.recibir(sala));

    this.http.get<SalaYouTube>(this.url(conversacionId))
      .subscribe({ next: (sala) => this.recibir(sala), error: () => {} });
  }

  /** Me uno: el reproductor pasa a seguir la sala de este chat. */
  unirse(conversacionId: string): void {
    if (this.observada !== conversacionId) {
      this.unidaA.set(null);
      this.observar(conversacionId);
    }
    this.unidaA.set(conversacionId);
  }

  /** Salgo de la sala (para los demás sigue sonando). */
  salir(): void {
    this.unidaA.set(null);
  }

  /** Segundo en el que debería ir el video ahora mismo, según el servidor. */
  posicionAhora(): number {
    const sala = this.sala();
    if (!sala?.video) return 0;
    if (!sala.sonando) return sala.posicion;
    const ahoraServidor = Date.now() + this.desfase;
    return Math.max(0, sala.posicion + (ahoraServidor - sala.actualizadoEn) / 1000);
  }

  poner(video: string): Observable<SalaYouTube> {
    return this.accion('poner', { video });
  }

  encolar(video: string): Observable<SalaYouTube> {
    return this.accion('cola', { video });
  }

  pausar(posicion: number): Observable<SalaYouTube> {
    return this.accion('pausar', { posicion });
  }

  reanudar(posicion: number): Observable<SalaYouTube> {
    return this.accion('reanudar', { posicion });
  }

  mover(posicion: number): Observable<SalaYouTube> {
    return this.accion('mover', { posicion });
  }

  /** `desde` evita que dos navegadores que terminan a la vez salten dos videos. */
  siguiente(desde: string | null): Observable<SalaYouTube> {
    return this.accion('siguiente', { desde });
  }

  terminar(): Observable<SalaYouTube> {
    return this.accion('terminar', {});
  }

  private accion(nombre: string, cuerpo: Record<string, unknown>): Observable<SalaYouTube> {
    const id = this.unidaA() ?? this.observada;
    if (!id) throw new Error('No hay sala abierta');
    return this.http.post<SalaYouTube>(`${this.url(id)}/${nombre}`, cuerpo)
      .pipe(tap((sala) => this.recibir(sala)));
  }

  private recibir(sala: SalaYouTube): void {
    if (!sala || sala.conversacionId !== (this.unidaA() ?? this.observada)) return;

    const actual = this.sala();
    // Por WebSocket y por la respuesta HTTP llega lo mismo dos veces: se queda la más nueva.
    if (actual && actual.conversacionId === sala.conversacionId && sala.version < actual.version) return;

    this.desfase = sala.servidorAhora - Date.now();
    this.sala.set(sala);
  }

  private dejarDeObservar(): void {
    this.escucha?.unsubscribe();
    this.escucha = null;
    this.observada = null;
    this.sala.set(null);
  }

  private url(conversacionId: string): string {
    return `${environment.apiUrl}/api/chats/${conversacionId}/sala`;
  }
}
