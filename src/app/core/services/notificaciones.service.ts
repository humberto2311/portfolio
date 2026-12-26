import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EnVivoService } from './en-vivo.service';
import { EmpresaService } from './empresa.service';
import { FUNCIONES } from '../config/funciones';
import {
  DispositivoPushDto,
  NotificacionDto,
  NotificacionEnVivo,
  NotificacionesPaginaDto,
  PreferenciaNotificacionDto,
} from '../models/notificacion.model';

/**
 * Avisos de partes en pausa: no se muestran ni se cuentan. SOCIAL son los "me gusta", comentarios y
 * compartidos del muro y de las fotos; los de proyectos van en PROYECTOS y siguen.
 */
export const CATEGORIAS_OCULTAS: ReadonlySet<string> = new Set([
  ...(FUNCIONES.publicaciones ? [] : ['SOCIAL']),
  ...(FUNCIONES.empleo ? [] : ['EMPLEO']),
]);

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private http = inject(HttpClient);
  private enVivo = inject(EnVivoService);
  private empresas = inject(EmpresaService);
  private readonly API = `${environment.apiUrl}/api/notificaciones`;

  readonly generales = signal<NotificacionDto[]>([]);
  readonly noLeidas = signal(0);
  readonly cursor = signal<string | null>(null);
  readonly hayMas = signal(false);
  readonly cargando = signal(false);
  readonly error = signal(false);
  readonly resumen30 = signal<NotificacionDto | null>(null);

  readonly chat = signal<NotificacionDto[]>([]);
  readonly chatNoLeidas = signal(0);

  readonly preferencias = signal<PreferenciaNotificacionDto | null>(null);
  readonly dispositivos = signal<DispositivoPushDto[]>([]);

  private enVivoSub?: Subscription;
  private iniciado = false;
  private ultimoContexto = '';

  readonly modo = computed<'personal' | 'empresa'>(() =>
    this.empresas.enModoEmpresa() && this.empresas.empresaActual() ? 'empresa' : 'personal',
  );
  readonly contextoEmpresaId = computed<string | null>(() =>
    this.modo() === 'empresa' ? this.empresas.empresaActual()?.id ?? null : null,
  );
  private readonly contexto = computed(() =>
    this.modo() === 'empresa' ? `empresa:${this.contextoEmpresaId() ?? ''}` : 'personal',
  );

  constructor() {
    effect(() => {
      const ctx = this.contexto();
      if (ctx === this.ultimoContexto) return;
      this.ultimoContexto = ctx;
      if (!this.iniciado) return;
      this.generales.set([]);
      this.cursor.set(null);
      this.hayMas.set(false);
      this.resumen30.set(null);
      this.noLeidas.set(0);
      this.cargarGenerales(true, false);
      this.cargarContador();
    }, { allowSignalWrites: true });
  }

  esVisibleEnContexto(n: NotificacionDto): boolean {
    if (CATEGORIAS_OCULTAS.has(n.categoria)) return false;

    const ambito = n.ambito ?? 'PERSONAL';
    const invitacion = n.tipo?.startsWith('INVITACION') || n.tipo?.startsWith('PERMISO');
    if (this.modo() === 'empresa') {
      if (ambito !== 'EMPRESA' && !invitacion) return false;
      const empresaId = this.contextoEmpresaId();
      return !n.empresaId || !empresaId || n.empresaId === empresaId;
    }
    return ambito !== 'EMPRESA' || Boolean(invitacion);
  }

  private paramsContexto(params: HttpParams): HttpParams {
    let salida = params.set('ambito', this.modo());
    const empresaId = this.contextoEmpresaId();
    if (this.modo() === 'empresa' && empresaId) salida = salida.set('empresaId', empresaId);
    return salida;
  }

  iniciarEnVivo(): void {
    if (this.enVivoSub) return;
    this.enVivoSub = this.enVivo
      .escuchar<NotificacionEnVivo>('/user/queue/notificaciones')
      .subscribe(() => {
        this.cargarGenerales(true);
        this.cargarContador();
      });
  }

  detenerEnVivo(): void {
    this.enVivoSub?.unsubscribe();
    this.enVivoSub = undefined;
  }

  cargarGenerales(reset = true, soloNoLeidas = false): void {
    this.iniciado = true;
    const ctx = this.contexto();
    if (ctx !== this.ultimoContexto) {
      this.ultimoContexto = ctx;
      reset = true;
      this.generales.set([]);
      this.cursor.set(null);
      this.hayMas.set(false);
    }
    if (!reset && (!this.hayMas() || this.cargando())) return;
    if (reset) {
      this.cargando.set(true);
      this.error.set(false);
    }
    let params = this.paramsContexto(new HttpParams().set('limit', '20'));
    if (soloNoLeidas) params = params.set('soloNoLeidas', 'true');
    const c = reset ? null : this.cursor();
    if (c) params = params.set('cursor', c);
    this.http.get<NotificacionesPaginaDto>(this.API, { params }).subscribe({
      next: (res) => {
        const actuales = reset ? [] : this.generales();
        const ids = new Set(actuales.map((n) => n.id));
        const nuevos = res.items.filter((n) => !ids.has(n.id) && !CATEGORIAS_OCULTAS.has(n.categoria));
        this.generales.set([...actuales, ...nuevos]);
        if (!CATEGORIAS_OCULTAS.size) this.noLeidas.set(res.noLeidas);
        this.cursor.set(res.siguienteCursor);
        this.hayMas.set(res.hayMas);
        this.cargando.set(false);

        // Una página puede traer solo avisos ocultos: se pide la siguiente en vez de decir "no hay".
        if (!nuevos.length && res.hayMas) {
          this.cargarGenerales(false, soloNoLeidas);
          this.cargando.set(true);
        }
      },
      error: () => {
        this.error.set(true);
        this.cargando.set(false);
      },
    });
  }

  listarPorCategoria(categoria: string, cursor?: string | null, limit = 20): Observable<NotificacionesPaginaDto> {
    let params = this.paramsContexto(new HttpParams().set('categoria', categoria).set('limit', String(limit)));
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<NotificacionesPaginaDto>(this.API, { params });
  }

  cargarContador(): void {
    if (CATEGORIAS_OCULTAS.size) {
      this.contarVisibles();
      return;
    }

    this.http.get<{ noLeidas: number }>(`${this.API}/contador`, { params: this.paramsContexto(new HttpParams()) }).subscribe({
      next: (r) => this.noLeidas.set(r.noLeidas ?? 0),
      error: () => {},
    });
  }

  /** El contador del servidor incluye los avisos ocultos: aquí se cuentan los que sí se ven. */
  private contarVisibles(): void {
    const params = this.paramsContexto(new HttpParams().set('limit', '50').set('soloNoLeidas', 'true'));

    this.http.get<NotificacionesPaginaDto>(this.API, { params }).subscribe({
      next: (res) => this.noLeidas.set(res.items.filter((n) => this.esVisibleEnContexto(n)).length),
      error: () => {},
    });
  }

  cargarResumen30(): void {
    this.http.get<NotificacionDto>(`${this.API}/resumen-30-dias`).subscribe({
      next: (r) => this.resumen30.set(r),
      error: () => this.resumen30.set(null),
    });
  }

  marcarLeida(n: NotificacionDto): void {
    if (n.leida) return;
    n.leida = true;
    this.generales.update((lista) =>
      lista.map((x) => (x.id === n.id ? { ...x, leida: true } : x))
    );
    this.noLeidas.update((v) => Math.max(0, v - 1));
    this.http.post(`${this.API}/${n.id}/leida`, {}).subscribe({
      error: () => {
        n.leida = false;
        this.cargarContador();
      },
    });
  }

  marcarNoLeida(n: NotificacionDto): void {
    this.http.post(`${this.API}/${n.id}/no-leida`, {}).subscribe({
      next: () => {
        this.generales.update((lista) =>
          lista.map((x) => (x.id === n.id ? { ...x, leida: false } : x))
        );
        this.noLeidas.update((v) => v + 1);
      },
    });
  }

  marcarTodasLeidas(): void {
    this.http.post(`${this.API}/leidas`, {}).subscribe({
      next: () => {
        this.generales.update((lista) => lista.map((x) => ({ ...x, leida: true })));
        this.noLeidas.set(0);
      },
    });
  }

  archivar(n: NotificacionDto): void {
    this.http.post(`${this.API}/${n.id}/archivar`, {}).subscribe({
      next: () => {
        const eraNoLeida = !n.leida;
        this.generales.update((lista) => lista.filter((x) => x.id !== n.id));
        if (eraNoLeida) this.noLeidas.update((v) => Math.max(0, v - 1));
      },
    });
  }

  ejecutarAccion(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.http.post(url, {}).subscribe({
        next: () => resolve(true),
        error: () => resolve(false),
      });
    });
  }

  cargarChat(soloNoLeidas = false): void {
    let params = new HttpParams().set('limit', '30');
    if (soloNoLeidas) params = params.set('soloNoLeidas', 'true');
    this.http.get<NotificacionesPaginaDto>(`${this.API}/chat`, { params }).subscribe({
      next: (r) => {
        this.chat.set(r.items ?? []);
        this.chatNoLeidas.set(r.noLeidas ?? 0);
      },
      error: () => {},
    });
  }

  cargarContadorChat(): void {
    this.http.get<{ noLeidas: number }>(`${this.API}/chat/contador`).subscribe({
      next: (r) => this.chatNoLeidas.set(r.noLeidas ?? 0),
      error: () => {},
    });
  }

  marcarLeidaChat(n: NotificacionDto): void {
    if (n.leida) return;
    n.leida = true;
    this.chat.update((lista) => lista.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
    this.chatNoLeidas.update((v) => Math.max(0, v - 1));
    this.http.post(`${this.API}/${n.id}/leida`, {}).subscribe({
      error: () => this.cargarContadorChat(),
    });
  }

  cargarPreferencias(): void {
    this.http.get<PreferenciaNotificacionDto>(`${this.API}/preferencias`).subscribe({
      next: (p) => this.preferencias.set(p),
      error: () => {},
    });
  }

  guardarPreferencias(dto: PreferenciaNotificacionDto): void {
    this.http.put<PreferenciaNotificacionDto>(`${this.API}/preferencias`, dto).subscribe({
      next: (p) => this.preferencias.set(p),
    });
  }

  registrarDispositivo(dto: { plataforma: string; token: string; claves?: Record<string, unknown>; agente?: string }): void {
    this.http.post<DispositivoPushDto>(`${this.API}/dispositivos`, dto).subscribe({
      next: (d) => this.dispositivos.update((lista) => [...lista.filter((x) => x.id !== d.id), d]),
    });
  }

  eliminarDispositivo(id: string): void {
    this.http.delete(`${this.API}/dispositivos/${id}`).subscribe({
      next: () => this.dispositivos.update((lista) => lista.filter((d) => d.id !== id)),
    });
  }
}
