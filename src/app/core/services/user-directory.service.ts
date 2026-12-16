import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';

import { ConexionDto, UserProfileDto } from '../models/perfil.model';
import { ConnectionService } from './connection.service';
import { PerfilService } from './perfil.service';
import { AuthService } from './auth.service';
import { ContactoNfc, ToqueNfcService } from './toque-nfc.service';

export type RelacionUsuario = 'Sigues' | 'Te sigue' | 'Por NFC' | 'Sugerido';

export interface SugerenciaUsuario {
  username: string;
  id: string;
  nombre: string;
  iniciales: string;
  avatarUrl?: string;
  relacion: RelacionUsuario;
}

/**
 * Directorio de personas para autocompletar con @ y para el buscador del navbar.
 * Ordena las sugerencias en tres capas: a quién sigo, quién me sigue y el resto.
 */
@Injectable({ providedIn: 'root' })
export class UserDirectoryService {
  private connectionService = inject(ConnectionService);
  private perfilService = inject(PerfilService);
  private authService = inject(AuthService);
  private toques = inject(ToqueNfcService);

  private red: SugerenciaUsuario[] = [];
  private carga$?: Observable<SugerenciaUsuario[]>;

  /** Carga (una sola vez) seguidos + seguidores + toda la red. */
  cargarRed(): Observable<SugerenciaUsuario[]> {
    if (this.red.length > 0) return of(this.red);
    if (this.carga$) return this.carga$;

    this.carga$ = forkJoin({
      tocados: this.toques.sugerencias().pipe(catchError(() => of([] as ContactoNfc[]))),
      siguiendo: this.connectionService
        .getMyFollowing()
        .pipe(catchError(() => of([] as ConexionDto[]))),
      seguidores: this.connectionService
        .getMyFollowers()
        .pipe(catchError(() => of([] as ConexionDto[]))),
      todos: this.perfilService.listarUsuarios(),
    }).pipe(
      map(({ tocados, siguiendo, seguidores, todos }) =>
        this.construir(tocados, siguiendo, seguidores, todos)
      ),
      catchError(() => of([] as SugerenciaUsuario[])),
      tap((lista) => {
        this.red = lista;
        this.carga$ = undefined;
      }),
      shareReplay(1)
    );

    return this.carga$;
  }

  /** Fuerza a recargar (por si cambió a quién sigue). */
  recargar(): void {
    this.red = [];
    this.carga$ = undefined;
  }

  /**
   * Busca por username o nombre en TODA la app, no solo en la red cercana.
   * El backend trae a cualquier usuario; la red local aporta la etiqueta de relación.
   */
  buscar(termino: string, limite = 8): Observable<SugerenciaUsuario[]> {
    const query = termino.replace(/^@/, '').toLowerCase().trim();
    if (!query) return of([]);

    return this.cargarRed().pipe(
      switchMap((red) =>
        // El avatar viaja como base64 dentro de la respuesta, así que se piden
        // solo los que caben en el desplegable: 3x era un MB por búsqueda.
        this.buscarRemoto(query, limite).pipe(
          map((remoto) => this.combinar(red, remoto, query, limite))
        )
      )
    );
  }

  private combinar(
    red: SugerenciaUsuario[],
    remoto: SugerenciaUsuario[],
    query: string,
    limite: number
  ): SugerenciaUsuario[] {
    const mapa = new Map<string, SugerenciaUsuario>();

    for (const s of this.filtrar(red, query)) {
      mapa.set(this.clave(s), s);
    }
    for (const s of remoto) {
      const clave = this.clave(s);
      if (!mapa.has(clave)) mapa.set(clave, s);
    }

    return this.filtrar(Array.from(mapa.values()), query).slice(0, limite);
  }

  private construir(
    tocados: ContactoNfc[],
    siguiendo: ConexionDto[],
    seguidores: ConexionDto[],
    todos: UserProfileDto[]
  ): SugerenciaUsuario[] {
    const mapa = new Map<string, SugerenciaUsuario>();

    const agregar = (s: SugerenciaUsuario) => {
      if (!s.username && !s.id) return;
      const clave = this.clave(s);
      if (mapa.has(clave) || this.esMiUsuario(s)) return;
      mapa.set(clave, s);
    };

    for (const c of tocados ?? []) {
      if (!c.usuario) continue;
      agregar({
        username: c.usuario,
        id: c.usuario,
        nombre: c.nombre || c.usuario,
        iniciales: this.iniciales(c.nombre || c.usuario),
        relacion: 'Por NFC',
      });
    }

    for (const c of siguiendo ?? []) {
      agregar({
        username: c.usernameContact || '',
        id: c.contactId,
        nombre: c.nombreContact || c.usernameContact || 'Usuario',
        iniciales: this.iniciales(c.nombreContact || c.usernameContact || '?'),
        avatarUrl: c.avatarUrl,
        relacion: 'Sigues',
      });
    }

    // En los seguidores la otra persona viene en los campos "user".
    for (const c of seguidores ?? []) {
      agregar({
        username: c.usernameUser || '',
        id: c.userId || c.contactId,
        nombre: c.nombreUser || c.usernameUser || 'Usuario',
        iniciales: this.iniciales(c.nombreUser || c.usernameUser || '?'),
        avatarUrl: c.avatarUrl,
        relacion: 'Te sigue',
      });
    }

    for (const u of todos ?? []) {
      agregar({
        username: u.gitUsername || this.handleDe(u.fullName, String(u.id)),
        id: String(u.id),
        nombre: u.fullName || u.gitUsername || 'Usuario',
        iniciales: this.iniciales(u.fullName || u.gitUsername || '?'),
        avatarUrl: u.avatarUrl ?? undefined,
        relacion: 'Sugerido',
      });
    }

    return Array.from(mapa.values());
  }

  private clave(s: SugerenciaUsuario): string {
    return (s.id || s.username).toLowerCase();
  }

  private filtrar(red: SugerenciaUsuario[], query: string): SugerenciaUsuario[] {
    const puntaje = (s: SugerenciaUsuario): number => {
      const usuario = s.username.toLowerCase();
      const nombre = s.nombre.toLowerCase();
      if (!query) return 0;
      if (usuario.startsWith(query)) return 0;
      if (usuario.includes(query)) return 1;
      if (nombre.startsWith(query)) return 2;
      if (nombre.includes(query)) return 3;
      return -1;
    };

    const prioridad: Record<RelacionUsuario, number> = {
      'Por NFC': 0,
      'Sigues': 1,
      'Te sigue': 2,
      'Sugerido': 3,
    };

    return red
      .filter((s) => puntaje(s) >= 0)
      .sort(
        (a, b) =>
          puntaje(a) - puntaje(b) ||
          prioridad[a.relacion] - prioridad[b.relacion]
      );
  }

  private buscarRemoto(
    query: string,
    limite: number
  ): Observable<SugerenciaUsuario[]> {
    return this.perfilService.buscarPersonas(query).pipe(
      map((personas) =>
        (personas ?? [])
          .filter((p) => !this.esYo(p))
          .slice(0, limite)
          .map<SugerenciaUsuario>((p) => ({
            username: p.gitUsername || this.handleDe(p.fullName, String(p.id)),
            id: String(p.id),
            nombre: p.fullName || p.gitUsername || 'Usuario',
            iniciales: this.iniciales(p.fullName || p.gitUsername || '?'),
            avatarUrl: p.avatarUrl ?? undefined,
            relacion: 'Sugerido',
          }))
      ),
      catchError(() => of([] as SugerenciaUsuario[]))
    );
  }

  private esMiUsuario(s: SugerenciaUsuario): boolean {
    const yo = this.authService.currentUser();
    if (!yo) return false;
    if (s.id && String(s.id) === String(yo.id)) return true;
    return !!s.username && !!yo.gitUsername &&
      yo.gitUsername.toLowerCase() === s.username.toLowerCase();
  }

  private esYo(persona: UserProfileDto): boolean {
    const yo = this.authService.currentUser();
    if (!yo) return false;
    return (
      String(persona.id) === String(yo.id) ||
      (!!persona.email && persona.email === yo.email) ||
      (!!persona.gitUsername &&
        !!yo.gitUsername &&
        persona.gitUsername.toLowerCase() === yo.gitUsername.toLowerCase())
    );
  }

  private handleDe(nombre: string | undefined, id: string): string {
    const base = (nombre || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (base) return base;
    return `usuario-${id.slice(0, 8)}`;
  }

  private iniciales(nombre: string): string {
    if (!nombre) return '?';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }
}
