import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  Observable,
  catchError,
  forkJoin,
  map,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

import { Publicacion, UserProfileDto } from '../../../../core/models/perfil.model';
import { VisibilidadContenido, VISIBILIDADES } from '../../../../core/models/privacidad.model';
import { Empresa } from '../../../../core/models/empresa.model';
import { PerfilService } from '../../../../core/services/perfil.service';
import { ShareService } from '../../../../core/services/share.service';
import { ChatService } from '../../../../core/services/chat.service';
import { EstadosService } from '../../../../core/services/estados.service';
import { EmpresaService } from '../../../../core/services/empresa.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { FUNCIONES } from '../../../../core/config/funciones';
import {
  SugerenciaUsuario,
  UserDirectoryService,
} from '../../../../core/services/user-directory.service';

@Component({
  selector: 'app-share-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './share-modal.component.html',
  styleUrls: ['./share-modal.component.scss'],
})
export class ShareModalComponent implements OnInit {
  @Input({ required: true }) post!: Publicacion;
  @Output() cerrado = new EventEmitter<void>();

  @ViewChild('descripcion') descripcionRef?: ElementRef<HTMLTextAreaElement>;

  private perfilService = inject(PerfilService);
  private shareService = inject(ShareService);
  private chatService = inject(ChatService);
  private estadosSvc = inject(EstadosService);
  private empresaSvc = inject(EmpresaService);
  private toast = inject(ToastService);
  private authService = inject(AuthService);
  private directorio = inject(UserDirectoryService);
  private router = inject(Router);

  readonly funciones = FUNCIONES;

  texto = '';
  enviando = signal(false);
  error = signal<string | null>(null);

  visibilidad = signal<VisibilidadContenido>('PUBLICO');
  permitidos = signal<string[]>([]);
  excluidos = signal<string[]>([]);
  audienciaAbierta = signal(false);
  modoLista = signal<'permitidos' | 'excluidos' | null>(null);
  busqueda = signal('');
  red = signal<SugerenciaUsuario[]>([]);

  readonly opcionesAudiencia = VISIBILIDADES.filter(
    (opcion) => opcion.valor !== 'SOLO_LISTA'
  );

  readonly miNombre = computed(
    () => this.authService.currentUser()?.fullName?.trim() || 'Tu perfil'
  );

  readonly miIniciales = computed(() => this.inicialesDe(this.miNombre()));

  readonly miAvatar = computed(() => this.perfilService.miPerfil()?.avatarUrl ?? null);

  readonly etiquetaAudiencia = computed(() => {
    const base =
      VISIBILIDADES.find((opcion) => opcion.valor === this.visibilidad())?.etiqueta ??
      'Público';
    const ocultos = this.excluidos().length;
    const visibles = this.permitidos().length;
    if (this.visibilidad() === 'SOLO_LISTA') {
      return visibles ? `Solo ${visibles} ${visibles === 1 ? 'persona' : 'personas'}` : 'Solo personas que elijas';
    }
    return ocultos ? `${base} · ${ocultos} sin ver` : base;
  });

  readonly iconoAudiencia = computed(() => {
    switch (this.visibilidad()) {
      case 'MEJORES_AMIGOS':
        return 'fa-solid fa-star';
      case 'SEGUIDORES':
        return 'fa-solid fa-user-group';
      case 'SOLO_LISTA':
        return 'fa-solid fa-user-check';
      case 'PRIVADO':
        return 'fa-solid fa-lock';
      default:
        return 'fa-solid fa-globe';
    }
  });

  readonly candidatos = computed(() => {
    const consulta = this.busqueda().trim().toLowerCase();
    const ya = new Set([...this.permitidos(), ...this.excluidos()]);
    const miId = String(this.authService.currentUser()?.id ?? '');
    return this.red()
      .filter((persona) => !!persona.id && String(persona.id) !== miId)
      .filter((persona) => !consulta || persona.nombre.toLowerCase().includes(consulta) || (persona.username ?? '').toLowerCase().includes(consulta))
      .filter((persona) => !ya.has(persona.id))
      .slice(0, 40);
  });

  readonly nombreExcluidos = computed(() =>
    this.excluidos().map((id) => this.nombreDe(id)).filter(Boolean).join(', ')
  );

  readonly nombrePermitidos = computed(() =>
    this.permitidos().map((id) => this.nombreDe(id)).filter(Boolean).join(', ')
  );

  sugerencias = signal<SugerenciaUsuario[]>([]);
  indice = signal(0);
  abiertoSugerencias = signal(false);

  redSeguidos = signal<SugerenciaUsuario[]>([]);
  verTodosSeguidos = signal(false);

  readonly seguidos = computed(() => {
    const todos = this.redSeguidos();
    return this.verTodosSeguidos() ? todos : todos.slice(0, 6);
  });

  readonly seguidosOcultos = computed(() =>
    Math.max(0, this.redSeguidos().length - 6)
  );

  enviados = signal<Set<string>>(new Set());
  accionEnCurso = signal<string | null>(null);
  perfilPickerAbierto = signal(false);
  grupoPickerAbierto = signal(false);
  empresas = signal<Empresa[]>([]);

  private tokenInicio = -1;

  ngOnInit(): void {
    this.directorio.cargarRed().subscribe((red) => {
      this.red.set(red ?? []);
      this.redSeguidos.set((red ?? []).filter((s) => s.relacion === 'Sigues'));
    });
  }

  // ====== AUDIENCIA DEL COMPARTIDO ======

  alternarAudiencia(): void {
    this.audienciaAbierta.update((valor) => !valor);
    if (!this.audienciaAbierta()) this.modoLista.set(null);
  }

  elegirAudiencia(valor: VisibilidadContenido): void {
    this.visibilidad.set(valor);
    if (valor !== 'SOLO_LISTA') this.permitidos.set([]);
    this.modoLista.set(null);
  }

  abrirLista(modo: 'permitidos' | 'excluidos'): void {
    if (modo === 'permitidos') this.visibilidad.set('SOLO_LISTA');
    this.busqueda.set('');
    this.modoLista.set(this.modoLista() === modo ? null : modo);
  }

  estaListado(id: string): boolean {
    return (this.modoLista() === 'permitidos' ? this.permitidos() : this.excluidos()).includes(id);
  }

  alternarPersona(id: string): void {
    const modo = this.modoLista();
    if (!modo) return;
    const actual = modo === 'permitidos' ? this.permitidos() : this.excluidos();
    const otro = modo === 'permitidos' ? this.excluidos() : this.permitidos();
    const nuevo = actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id];
    if (modo === 'permitidos') {
      this.permitidos.set(nuevo);
      this.excluidos.set(otro.filter((x) => x !== id));
    } else {
      this.excluidos.set(nuevo);
      this.permitidos.set(otro.filter((x) => x !== id));
    }
  }

  nombreDe(id: string): string {
    return this.red().find((persona) => persona.id === id)?.nombre ?? '';
  }

  // ====== AUTOCOMPLETADO CON @ ======

  onInput(event: Event): void {
    const el = event.target as HTMLTextAreaElement;
    this.texto = el.value;

    const caret = el.selectionStart ?? el.value.length;
    const antes = el.value.slice(0, caret);
    const match = /(?:^|[\s(])@([\w.\-]*)$/.exec(antes);

    if (!match) {
      this.cerrarSugerencias();
      return;
    }

    this.tokenInicio = caret - match[1].length - 1;
    this.indice.set(0);
    this.buscarSugerencias(match[1]);
  }

  private buscarSugerencias(query: string): void {
    this.directorio.buscar(query, 8).subscribe({
      next: (lista) => {
        const conUsuario = lista.filter((s) => !!s.username);
        this.sugerencias.set(conUsuario);
        this.abiertoSugerencias.set(conUsuario.length > 0);
      },
      error: () => this.cerrarSugerencias(),
    });
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.abiertoSugerencias()) return;
    const total = this.sugerencias().length;
    if (total === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.indice.update((i) => (i + 1) % total);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.indice.update((i) => (i - 1 + total) % total);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.elegir(this.sugerencias()[this.indice()]);
    } else if (event.key === 'Escape') {
      this.cerrarSugerencias();
    }
  }

  elegir(sugerencia: SugerenciaUsuario): void {
    if (this.tokenInicio < 0) return;

    const antes = this.texto.slice(0, this.tokenInicio);
    const resto = this.texto
      .slice(this.tokenInicio)
      .replace(/^@[\w.\-]*/, '')
      .replace(/^\s+/, '');
    const insertado = `@${sugerencia.username} `;
    this.texto = antes + insertado + resto;

    const posicion = (antes + insertado).length;
    this.cerrarSugerencias();

    setTimeout(() => {
      const el = this.descripcionRef?.nativeElement;
      if (el) {
        el.focus();
        el.setSelectionRange(posicion, posicion);
      }
    });
  }

  private cerrarSugerencias(): void {
    this.abiertoSugerencias.set(false);
    this.sugerencias.set([]);
    this.tokenInicio = -1;
  }

  // ====== MENCIONES ======

  menciones(): string[] {
    const re = /@([\w.\-]+)/g;
    const unicas = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.texto)) !== null) {
      unicas.add(m[1]);
    }
    return Array.from(unicas);
  }

  // ====== ENLACE Y MENSAJE ======

  enlacePublicacion(): string {
    const origen = typeof location !== 'undefined' ? location.origin : '';
    const destino = this.post.autorUsername || this.post.autorId;
    return destino
      ? `${origen}/app/perfil/${encodeURIComponent(destino)}?post=${this.post.id}`
      : `${origen}/app/feed`;
  }

  private mensajeConEnlace(): string {
    const nota = this.texto.trim();
    return nota ? `${nota}\n${this.enlacePublicacion()}` : this.enlacePublicacion();
  }

  private textoHistoria(): string {
    const nota = this.texto.trim();
    const base = nota || `Publicación de ${this.post.autor}`;
    return `${base.slice(0, 180)}\n${this.enlacePublicacion()}`;
  }

  // ====== ENVIAR A CONTACTOS ======

  enviarAMensajero(persona: SugerenciaUsuario): void {
    if (!persona.id || this.accionEnCurso()) return;
    this.accionEnCurso.set(persona.id);
    this.chatService.enviar(persona.id, this.mensajeConEnlace()).subscribe({
      next: () => {
        this.marcarEnviado(persona.id);
        this.accionEnCurso.set(null);
        this.toast.show(`Enviado a ${persona.nombre}`);
      },
      error: () => {
        this.accionEnCurso.set(null);
        this.toast.show('No se pudo enviar el mensaje');
      },
    });
  }

  yaEnviado(id: string): boolean {
    return this.enviados().has(id);
  }

  private marcarEnviado(id: string): void {
    const set = new Set(this.enviados());
    set.add(id);
    this.enviados.set(set);
  }

  // ====== ACCIONES DE COMPARTIR ======

  abrirMensajero(): void {
    const enlace = this.enlacePublicacion();
    this.copiarEnlace(enlace, 'Enlace copiado. Elige a quién enviarlo en Mensajes.');
    this.router.navigateByUrl('/app/mensajes');
  }

  abrirWhatsApp(): void {
    const texto = encodeURIComponent(this.mensajeConEnlace());
    window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener');
  }

  publicarEnHistoria(): void {
    if (this.accionEnCurso()) return;
    this.accionEnCurso.set('historia');
    this.estadosSvc.publicarBorrador({
      texto: this.textoHistoria(),
      imagen: this.post.imagen ?? null,
      video: null,
      audio: null,
      stickers: [],
      musica: null,
      visibilidad: this.visibilidad(),
      permitidos: this.permitidos(),
      excluidos: this.excluidos(),
    }).subscribe({
      next: () => {
        this.accionEnCurso.set(null);
        this.estadosSvc.notificarCambio();
        this.toast.show('Historia publicada');
      },
      error: (err) => {
        this.accionEnCurso.set(null);
        this.toast.show(
          err?.error?.message || err?.error?.error || 'No se pudo publicar la historia'
        );
      },
    });
  }

  copiarEnlaceAccion(): void {
    this.copiarEnlace(this.enlacePublicacion(), 'Enlace copiado');
  }

  private copiarEnlace(texto: string, aviso: string): void {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      this.toast.show('Tu navegador no permite copiar el enlace');
      return;
    }
    navigator.clipboard.writeText(texto).then(
      () => this.toast.show(aviso),
      () => this.toast.show('No se pudo copiar el enlace'),
    );
  }

  alternarPickerPerfil(): void {
    this.grupoPickerAbierto.set(false);
    this.perfilPickerAbierto.update((v) => !v);
  }

  alternarPickerGrupo(): void {
    this.perfilPickerAbierto.set(false);
    const abrir = !this.grupoPickerAbierto();
    this.grupoPickerAbierto.set(abrir);
    if (!abrir) return;
    this.empresaSvc.cargarMis().subscribe((lista) => this.empresas.set(lista ?? []));
  }

  compartirEnPerfilDe(persona: SugerenciaUsuario): void {
    if (!persona.id || this.accionEnCurso()) return;
    this.accionEnCurso.set('perfil:' + persona.id);
    this.shareService.share(this.post.id, persona.id, this.texto.trim() || undefined).subscribe({
      next: () => {
        this.accionEnCurso.set(null);
        this.perfilPickerAbierto.set(false);
        this.toast.show(`Solicitud enviada a ${persona.nombre}`);
      },
      error: () => {
        this.accionEnCurso.set(null);
        this.toast.show('No se pudo compartir en ese perfil');
      },
    });
  }

  compartirEnGrupo(empresa: Empresa): void {
    if (this.accionEnCurso()) return;
    this.accionEnCurso.set('grupo:' + empresa.id);
    this.chatService
      .abrirGrupoEmpresa(empresa.id)
      .pipe(
        switchMap((chat) => this.chatService.enviarEmpresa(empresa.id, chat.id, this.mensajeConEnlace()))
      )
      .subscribe({
        next: () => {
          this.accionEnCurso.set(null);
          this.grupoPickerAbierto.set(false);
          this.toast.show(`Enviado al grupo de ${empresa.nombre}`);
        },
        error: () => {
          this.accionEnCurso.set(null);
          this.toast.show('No se pudo enviar al grupo');
        },
      });
  }

  inicialesDe(nombre: string): string {
    const partes = (nombre || '?').replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  corto(nombre: string): string {
    return (nombre || 'Usuario').trim().split(/\s+/)[0];
  }

  // ====== ENVIAR SOLICITUDES ======

  enviar(): void {
    if (this.enviando()) return;

    const usuarios = this.menciones();
    const mensaje = this.texto.trim() || undefined;

    if (usuarios.length === 0 && this.visibilidad() === 'SOLO_LISTA' && this.permitidos().length === 0) {
      this.error.set('Elige al menos una persona para «Mostrar solo a».');
      return;
    }

    this.enviando.set(true);
    this.error.set(null);

    if (usuarios.length === 0) {
      this.compartirEnMiPerfil(mensaje);
      return;
    }

    // Resuelve cada @usuario; los que no existen se ignoran para no romper el share.
    const resoluciones = usuarios.map((username) =>
      this.perfilService.buscarPersonas('@' + username).pipe(
        map((lista) => lista[0] ?? null),
        catchError(() => of(null))
      )
    );

    forkJoin(resoluciones)
      .pipe(
        switchMap((personas) => {
          const validas = personas.filter((p): p is UserProfileDto => !!p);

          if (validas.length === 0) {
            // Ninguna mención existe: se comparte en el perfil propio.
            return this.enviarAMiPerfil(mensaje).pipe(map(() => 0));
          }

          const peticiones = validas.map((persona) =>
            this.perfilService.resolverPerfilId(persona).pipe(
              switchMap((perfilId) =>
                this.shareService.share(this.post.id, perfilId, mensaje)
              )
            )
          );

          return forkJoin(peticiones).pipe(map(() => validas.length));
        })
      )
      .subscribe({
        next: (cantidad) => {
          if (cantidad === 0) {
            this.terminar('Publicación compartida en tu perfil');
            return;
          }
          const aviso =
            cantidad === 1
              ? `Solicitud enviada a @${usuarios[0]}: debe aceptarla`
              : `Solicitudes enviadas a ${cantidad} personas`;
          this.terminar(aviso);
        },
        error: (err) => this.fallar(err),
      });
  }

  private compartirEnMiPerfil(mensaje?: string): void {
    this.enviarAMiPerfil(mensaje).subscribe({
      next: () => this.terminar('Publicación compartida en tu perfil'),
      error: (err) => this.fallar(err),
    });
  }

  private enviarAMiPerfil(mensaje?: string): Observable<unknown> {
    const miId = this.miPerfilId();
    if (!miId) {
      return throwError(() => new Error('No se pudo identificar tu perfil'));
    }
    return this.shareService.share(this.post.id, miId, mensaje, {
      visibilidad: this.visibilidad(),
      permitidos: this.permitidos(),
      excluidos: this.excluidos(),
    }).pipe(
      tap(() => this.agregarLocalmente(mensaje))
    );
  }

  /** Refleja el compartido en el muro actual sin recargar. */
  private agregarLocalmente(mensaje?: string): void {
    this.perfilService.agregarPublicacionExistente({
      ...this.post,
      descripcionCompartido: mensaje ?? this.post.descripcionCompartido,
    });
    this.perfilService.marcarCompartido(this.post.id);
  }

  private terminar(mensaje: string): void {
    this.enviando.set(false);
    this.toast.show(mensaje);
    this.cerrado.emit();
  }

  private fallar(err: any): void {
    this.enviando.set(false);
    this.error.set(
      err?.error?.message ||
        err?.error?.error ||
        err?.message ||
        'No se pudo compartir la publicación'
    );
  }

  private miPerfilId(): string | null {
    const usuario = this.authService.currentUser();
    if (usuario?.id) return String(usuario.id);
    return this.perfilService.perfil()?.id ?? null;
  }

  cerrar(): void {
    this.cerrado.emit();
  }
}