import { Component, Input, Output, EventEmitter, computed, inject, signal, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Observable } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { PerfilData } from '../../../../core/models/perfil.model';
import { ToastService } from '../../../../core/services/toast.service';
import { ConnectionService } from '../../../../core/services/connection.service';
import { AuthService } from '../../../../core/services/auth.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { ModalService } from '../../../../core/services/modal.service';
import { SidePanelService } from '../../../../core/services/side-panel.service';
import { FotoPerfil, UserPhotoService } from '../../../../core/services/user-photo.service';
import { imagenDePerfilComoDataUrl } from '../../../../core/utils/imagen.util';
import { PhotoViewerComponent } from '../photo-viewer/photo-viewer.component';
import { SpotifyWidgetComponent } from '../../../../shared/components/spotify-widget/spotify-widget.component';
import { EstadosService } from '../../../../core/services/estados.service';
import { EstadosVisorComponent } from '../../../estados/estados-visor.component';
import { GrupoEstados } from '../../../../core/models/estado.model';
import { FUNCIONES } from '../../../../core/config/funciones';
import { AudienciaService } from '../../../../core/services/audiencia.service';
import { NotasUsuarioComponent } from '../../../../shared/components/notas-usuario/notas-usuario.component';

interface CambiosPerfilSocial {
  role?: string;
  state?: string;
  avatarUrl?: string;
  coverUrl?: string;
  coverPosition?: string;
}

@Component({
  selector: 'app-perfil-header',
  standalone: true,
  imports: [CommonModule, FormsModule, PhotoViewerComponent, SpotifyWidgetComponent, EstadosVisorComponent, NotasUsuarioComponent],
  templateUrl: './perfil-header.component.html',
  styleUrls: ['./perfil-header.component.scss']
})
export class PerfilHeaderComponent implements OnChanges {
  @Input({ required: true }) perfil!: PerfilData;
  @Input() esMiPerfil: boolean = false;

  @Output() accionCv = new EventEmitter<void>();
  @Output() accionProyectos = new EventEmitter<void>();
  @Output() accionMensaje = new EventEmitter<void>();

  private readonly estadosSvc = inject(EstadosService);
  readonly funciones = FUNCIONES;
  private readonly audienciaSvc = inject(AudienciaService);
  private readonly toasts = inject(ToastService);

  readonly menuAbierto = signal(false);
  readonly relacion = signal<{ bloqueado: boolean; bloqueaMe: boolean; restringido: boolean; mejorAmigo: boolean } | null>(null);

  readonly estadosDelPerfil = signal<GrupoEstados | null>(null);
  readonly viendoEstado = signal(false);
  readonly hayEstado = computed(() => (this.estadosDelPerfil()?.estados.length ?? 0) > 0);

  readonly elegirAvatar = signal(false);

  preguntarAvatar(): void {
    // Con historia, siempre se pregunta: foto o estado. Sin historia, se abre la foto.
    if (this.hayEstado()) {
      const abriendo = !this.elegirAvatar();

      // Solo uno abierto a la vez: si estaba el menú de "..." se cierra.
      this.menuAbierto.set(false);
      this.elegirAvatar.set(abriendo);
      return;
    }

    this.verFoto();
  }

  verFoto(): void {
    this.elegirAvatar.set(false);
    this.abrirVisor('avatar');
  }

  verEstadoDesdeMenu(): void {
    this.elegirAvatar.set(false);
    this.verEstado();
  }

  /** Cierra el menú de la foto al salir de él o al elegir una opción. */
  cerrarMenuAvatar(): void {
    this.elegirAvatar.set(false);
  }

  /** Cierra el menú de "..." al sacar el ratón o al elegir una opción. */
  cerrarMenuOpciones(): void {
    this.menuAbierto.set(false);
  }

  verEstado(): void {
    if (this.hayEstado()) this.viendoEstado.set(true);
  }

  cargarRelacion(): void {
    // /api/audiencia/** exige sesión: sin ella, la petición solo produce un 401. El
    // visitante anónimo ve el perfil sin datos de relación (no hay nada que mostrar).
    if (!this.authService.isAuthenticated()) {
      this.relacion.set(null);
      return;
    }

    this.audienciaSvc.relacion(this.perfil.id).subscribe({
      next: (relacion) => this.relacion.set(relacion),
      error: () => this.relacion.set(null)
    });
  }

  alternarMenu(): void {
    const abriendo = !this.menuAbierto();

    // Solo uno abierto a la vez: si estaba el menú de la foto, se cierra.
    this.elegirAvatar.set(false);
    this.menuAbierto.set(abriendo);
  }

  cambiarRestriccion(): void {
    const actual = this.relacion();
    const accion: Observable<unknown> = actual?.restringido
      ? this.audienciaSvc.quitarRestriccion(this.perfil.id)
      : this.audienciaSvc.restringir(this.perfil.id);

    accion.subscribe({
      next: () => {
        this.menuAbierto.set(false);
        this.toasts.show(actual?.restringido ? 'Restricción quitada' : 'Persona restringida');
        this.cargarRelacion();
      },
      error: () => this.toasts.show('No se pudo actualizar la restricción')
    });
  }

  cambiarMejorAmigo(): void {
    const actual = this.relacion();
    const accion: Observable<unknown> = actual?.mejorAmigo
      ? this.audienciaSvc.quitarMejorAmigo(this.perfil.id)
      : this.audienciaSvc.agregarMejorAmigo(this.perfil.id);

    accion.subscribe({
      next: () => {
        this.menuAbierto.set(false);
        this.toasts.show(actual?.mejorAmigo ? 'Quitado de mejores amigos' : 'Agregado a mejores amigos');
        this.cargarRelacion();
      },
      error: () => this.toasts.show('No se pudo actualizar la lista')
    });
  }

  cambiarBloqueo(): void {
    const actual = this.relacion();

    if (actual?.bloqueado) {
      this.menuAbierto.set(false);
      this.toasts.show('Desbloqueo disponible en Privacidad');
      return;
    }

    this.audienciaSvc.bloquear(this.perfil.id, 'TODO').subscribe({
      next: () => {
        this.menuAbierto.set(false);
        this.toasts.show('Persona bloqueada');
        this.cargarRelacion();
      },
      error: () => this.toasts.show('No se pudo bloquear')
    });
  }

  cargarEstado(): void {
    if (!FUNCIONES.historias) return;

    this.estadosSvc.deUsuario(String(this.perfil.id)).subscribe({
      next: (grupo) => this.estadosDelPerfil.set(grupo),
      error: () => this.estadosDelPerfil.set(null),
    });
  }

  isFollowing = false;
  cargandoAccion = false;
  verificandoEstado = true;
  cambiandoEstado = false;

  private toast = inject(ToastService);
  private connectionService = inject(ConnectionService);
  readonly authService = inject(AuthService);
  private userProfileService = inject(UserProfileService);
  private modalSvc = inject(ModalService);
  private sidePanelSvc = inject(SidePanelService);
  private fotosSvc = inject(UserPhotoService);

  /** Foto del header abierta en grande: avatar o portada, con likes y comentarios. */
  fotoAbierta = signal<FotoPerfil | null>(null);
  fotosGaleria = signal<FotoPerfil[]>([]);
  private fotoDelHeader: FotoPerfil | null = null;
  private tipoAbierto: 'avatar' | 'portada' = 'avatar';

  get disponible(): boolean {
    const estado = (this.perfil?.estado ?? '').toUpperCase();
    return !estado.includes('SIN');
  }

  // ====== ESCRITURA DEL PERFIL SOCIAL ======

  /**
   * El perfil social se guarda completo, así que siempre se lee primero.
   * Una cuenta nueva puede no tener fila: en ese caso se parte de los datos
   * que ya se ven en pantalla para no borrar rol ni estado.
   */
  private actualizarPerfilSocial(
    cambios: CambiosPerfilSocial,
    exito: string,
    fracaso: string,
    alFallar?: () => void
  ): void {
    this.userProfileService.getMiPerfilSocial().subscribe({
      next: (social) => this.escribir({ ...(social ?? {}), ...cambios }, cambios, exito, fracaso, alFallar),
      error: () => this.escribir(
        { role: this.perfil.rol, state: this.perfil.estado, ...cambios }, cambios, exito, fracaso, alFallar
      ),
    });
  }

  private escribir(
    data: any,
    cambios: CambiosPerfilSocial,
    exito: string,
    fracaso: string,
    alFallar?: () => void
  ): void {
    this.userProfileService.guardarMiPerfilSocial(data).subscribe({
      next: () => {
        if (cambios.role !== undefined) this.perfil.rol = cambios.role;
        if (cambios.state !== undefined) this.perfil.estado = cambios.state;
        if (cambios.avatarUrl !== undefined) this.perfil.avatarUrl = cambios.avatarUrl;
        if (cambios.coverUrl !== undefined) this.perfil.coverUrl = cambios.coverUrl;
        if (cambios.coverPosition !== undefined) this.perfil.coverPosition = cambios.coverPosition;
        this.exito(exito);
      },
      error: () => {
        this.fracaso(fracaso);
        alFallar?.();
      },
    });
  }

  private exito(mensaje: string): void {
    this.guardandoRol = false;
    this.cambiandoEstado = false;
    this.subiendoImagen = false;
    this.editandoRol = false;
    this.toast.show(mensaje);
  }

  private fracaso(mensaje: string): void {
    this.guardandoRol = false;
    this.cambiandoEstado = false;
    this.subiendoImagen = false;
    this.toast.show(mensaje);
  }

  // ====== EDITAR EL ROL (lápiz junto al nombre) ======

  editandoRol = false;
  textoRol = '';
  guardandoRol = false;

  editarRol(): void {
    if (!this.esMiPerfil) return;
    this.textoRol = this.perfil.rol ?? '';
    this.editandoRol = true;
  }

  cancelarRol(): void {
    this.editandoRol = false;
    this.textoRol = '';
  }

  guardarRol(): void {
    if (!this.esMiPerfil || this.guardandoRol) return;

    this.guardandoRol = true;
    this.actualizarPerfilSocial({ role: this.textoRol.trim() || 'User' }, 'Rol actualizado', 'No se pudo guardar el rol');
  }

  // ====== FOTO DE PERFIL Y PORTADA ======

  subiendoImagen = false;

  /** Abre el selector de archivos del sistema; el input se crea al vuelo y se descarta al terminar. */
  elegirImagen(tipo: 'avatar' | 'portada'): void {
    if (!this.esMiPerfil || this.subiendoImagen) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';

    input.onchange = () => {
      const archivo = input.files?.[0];
      if (archivo) this.subirImagen(archivo, tipo);
    };
    input.click();
  }

  private subirImagen(archivo: File, tipo: 'avatar' | 'portada'): void {
    this.subiendoImagen = true;

    imagenDePerfilComoDataUrl(archivo, tipo).then(
      (dataUrl) => {
        if (tipo === 'portada') this.posicionY.set(50);
        this.actualizarPerfilSocial(
          tipo === 'avatar' ? { avatarUrl: dataUrl } : { coverUrl: dataUrl, coverPosition: '50% 50%' },
          tipo === 'avatar' ? 'Foto de perfil actualizada' : 'Portada actualizada',
          'No se pudo guardar la imagen'
        );
      },
      () => this.fracaso('No se pudo procesar la imagen')
    );
  }

  /** El backend guarda null cuando la URL viene vacía, así el header vuelve al degradado. */
  quitarPortada(): void {
    if (!this.esMiPerfil || this.subiendoImagen) return;

    this.subiendoImagen = true;
    this.posicionY.set(50);
    this.actualizarPerfilSocial({ coverUrl: '' }, 'Portada eliminada', 'No se pudo quitar la portada');
  }

  acomodando = false;
  posicionY = signal(50);
  private arrastrando = false;
  private toqueY = 0;
  private toquePosicion = 50;
  private portadaMovida = false;

  get fondoPortada(): string {
    return `50% ${this.posicionY()}%`;
  }

  clicPortada(): void {
    if (this.acomodando) return;
    if (this.portadaMovida) {
      this.portadaMovida = false;
      return;
    }
    this.abrirVisor('portada');
  }

  alternarAcomodo(): void {
    if (!this.esMiPerfil) return;
    this.acomodando = !this.acomodando;
    if (!this.acomodando) this.guardarPosicion();
  }

  centrarPortada(): void {
    this.posicionY.set(50);
    this.guardarPosicion();
  }

  onToqueInicio(event: PointerEvent): void {
    if (!this.acomodando) return;

    this.arrastrando = true;
    this.toqueY = event.clientY;
    this.toquePosicion = this.posicionY();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  onToqueMover(event: PointerEvent): void {
    if (!this.arrastrando) return;

    const alto = (event.currentTarget as HTMLElement).getBoundingClientRect().height || 1;
    const salto = event.clientY - this.toqueY;
    this.posicionY.set(this.porcentaje(this.toquePosicion - (salto / alto) * 100));
  }

  cancelarArrastre(): void {
    this.arrastrando = false;
  }

  onToqueFin(event: PointerEvent): void {
    if (!this.arrastrando) return;

    this.arrastrando = false;
    this.portadaMovida = Math.abs(event.clientY - this.toqueY) > 4;
    this.guardarPosicion();
  }

  private guardarPosicion(): void {
    const valor = `50% ${this.posicionY()}%`;
    if (valor === this.perfil.coverPosition) return;

    const anterior = this.desdeValor(this.perfil.coverPosition);
    this.actualizarPerfilSocial({ coverPosition: valor }, 'Portada acomodada', 'No se pudo guardar la posición',
      () => this.posicionY.set(anterior));
  }

  private desdeValor(valor?: string): number {
    const y = Number((valor ?? '').split(' ')[1]?.replace('%', ''));
    return Number.isFinite(y) ? y : 50;
  }

  private porcentaje(valor: number): number {
    return Math.round(Math.min(100, Math.max(0, valor)));
  }

  /**
   * Avatar y portada viven también en la galería; asegurar() devuelve esa fila
   * (creándola si es antigua) y es la que permite likear y comentar la foto.
   */
  private urlAbierta = '';

  abrirVisor(tipo: 'avatar' | 'portada'): void {
    const url = tipo === 'avatar' ? this.perfil.avatarUrl : this.perfil.coverUrl;
    if (!url) return;

    this.tipoAbierto = tipo;
    this.urlAbierta = url;
    this.fotoDelHeader = { id: 0, userId: this.perfil.id, url };
    this.fotoAbierta.set(this.fotoDelHeader);
    this.fotosGaleria.set([]);

    this.fotosSvc.listar(this.perfil.id).subscribe({
      next: (lista) => this.conGaleria(lista ?? []),
      error: () => {},
    });

    this.fotosSvc.asegurar(this.perfil.id, url).subscribe({
      next: (foto) => this.encajar(foto),
      error: () => {},
    });
  }

  private conGaleria(lista: FotoPerfil[]): void {
    const abierta = this.fotoAbierta();
    if (!abierta || abierta.url !== this.urlAbierta) return;

    this.fotosGaleria.set(lista);
    if (abierta.id !== 0) return;

    const misma = lista.find((f) => f.url === this.urlAbierta);
    if (misma) this.encajar(misma);
  }

  private encajar(foto: FotoPerfil): void {
    const actual = this.fotoAbierta();
    if (!actual || actual.url !== foto.url || actual.id === foto.id) return;

    this.fotoDelHeader = foto;
    this.fotoAbierta.set(foto);
  }

  /** Borrar desde el visor también despega la foto del perfil: el backend ya lo hace, aquí se refleja. */
  alEliminarFoto(photoId: number): void {
    this.fotoAbierta.set(null);
    if (this.fotoDelHeader?.id !== photoId) return;

    if (this.tipoAbierto === 'avatar') this.perfil.avatarUrl = undefined;
    else this.perfil.coverUrl = undefined;
  }

  /** Botón DISPONIBLE / SIN DISPONIBILIDAD (solo en el perfil propio). */
  toggleDisponibilidad(): void {
    if (!this.esMiPerfil || this.cambiandoEstado) return;

    const nuevo = this.disponible ? 'SIN DISPONIBILIDAD' : 'DISPONIBLE';
    this.cambiandoEstado = true;
    this.actualizarPerfilSocial({ state: nuevo },
      nuevo === 'DISPONIBLE' ? 'Ahora estás disponible' : 'Te marcaste sin disponibilidad',
      'No se pudo guardar el estado');
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['perfil'] && this.perfil) {
      this.cargarEstado();
      this.verificarEstadoSeguimiento();

      if (!this.esMiPerfil && this.perfil.id) {
        this.cargarRelacion();
      }
      this.posicionY.set(this.desdeValor(this.perfil.coverPosition));
      this.acomodando = false;
    }
  }

  verificarEstadoSeguimiento() {
    this.verificandoEstado = true;
    this.isFollowing = false;
    
    // Si no está logueado, no consultamos al backend para evitar errores 401
    if (!this.authService.isAuthenticated()) {
      this.verificandoEstado = false;
      return;
    }

    if (!this.esMiPerfil && this.perfil?.id) {
      this.connectionService.checkFollowing(this.perfil.id).subscribe({
        next: (follows) => {
          this.isFollowing = follows;
          this.verificandoEstado = false;
        },
        error: () => {
          this.isFollowing = false;
          this.verificandoEstado = false;
        }
      });
    } else {
      this.verificandoEstado = false;
    }
  }

  toggleFollow(): void {
    // Si no está logueado, abre el modal
    if (!this.authService.isAuthenticated()) {
      this.toast.show('Debes iniciar sesión para seguir a este usuario');
      this.modalSvc.openLogin(); 
      return;
    }

    if (this.cargandoAccion || this.verificandoEstado) return;
    this.cargandoAccion = true;

    const action$ = this.isFollowing
      ? this.connectionService.unfollowUser(this.perfil.id)
      : this.connectionService.followUser(this.perfil.id);

    action$.subscribe({
      next: () => {
        this.isFollowing = !this.isFollowing;
        this.toast.show(
          this.isFollowing
            ? `Ahora sigues a ${this.perfil.nombre}`
            : `Has dejado de seguir a ${this.perfil.nombre}`
        );
        this.cargandoAccion = false;
      },
      error: () => {
        this.toast.show('Error al procesar la solicitud');
        this.cargandoAccion = false;
      }
    });
  }

  // ====== ACCIÓN DE MENSAJE ======
  onMensaje(): void {
    if (!this.authService.isAuthenticated()) {
      this.toast.show('Debes iniciar sesión para enviar un mensaje');
      this.modalSvc.openLogin();
      return;
    }

    this.sidePanelSvc.abrirChatCon({
      id: this.perfil.id,
      name: this.perfil.nombre,
      avatar: this.perfil.avatarUrl,
      statusText: this.perfil.estado ?? '',
    });
    this.accionMensaje.emit();
  }
}