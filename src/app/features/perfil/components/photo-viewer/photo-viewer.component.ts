import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { Comentario } from '../../../../core/models/perfil.model';
import { FotoPerfil, UserPhotoService } from '../../../../core/services/user-photo.service';
import { PerfilService } from '../../../../core/services/perfil.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { AuthService } from '../../../../core/services/auth.service';
import { ModalService } from '../../../../core/services/modal.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ArchivoService } from '../../../../core/services/archivo.service';
import { ConfirmationModalService } from '../../../../core/services/confirmation-modal.service';
import { MencionesTextoComponent } from '../menciones-texto/menciones-texto.component';
import { MencionesDirective } from '../../../../shared/directives/menciones.directive';
import { LikeService } from '../../../../core/services/like.service';
import { FilaAvataresReaccionesComponent } from '../../../../shared/components/reacciones/fila-avatares-reacciones.component';
import { ReaccionBotonComponent } from '../../../../shared/components/reacciones/reaccion-boton.component';
import { LikeResultadoDto, REACCIONES, ReaccionTipo, opcionReaccion } from '../../../../core/models/reacciones.model';

@Component({
  selector: 'app-photo-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, MencionesTextoComponent, MencionesDirective, FilaAvataresReaccionesComponent, ReaccionBotonComponent],
  templateUrl: './photo-viewer.component.html',
  styleUrls: ['./photo-viewer.component.scss'],
})
export class PhotoViewerComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {
  @Input({ required: true }) foto!: FotoPerfil;
  @Input() esMiPerfil = false;
  @Input() galeria: FotoPerfil[] = [];

  @Output() cerrado = new EventEmitter<void>();
  @Output() descripcionCambiada = new EventEmitter<FotoPerfil>();
  @Output() fotoCambiada = new EventEmitter<FotoPerfil>();
  @Output() eliminada = new EventEmitter<number>();

  private fotos = inject(UserPhotoService);
  private perfiles = inject(PerfilService);
  private miPerfil = inject(UserProfileService);
  private auth = inject(AuthService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private archivos = inject(ArchivoService);
  private confirmationModal = inject(ConfirmationModalService);
  private likeService = inject(LikeService);
  private el = inject(ElementRef) as ElementRef<HTMLElement>;

  readonly reacciones = REACCIONES;
  readonly reaccionActual = signal<ReaccionTipo | null>(null);
  readonly selectorReacciones = signal(false);
  readonly reaccionando = signal(false);
  private scrollPrevio = '';

  likes = signal(0);
  likedByMe = signal(false);
  comentarios = signal<Comentario[]>([]);
  totalComentarios = signal(0);
  cargando = signal(true);
  enviando = signal(false);
  guardandoDescripcion = signal(false);

  descripcion = signal('');
  editandoDescripcion = signal(false);
  textoDescripcion = '';

  nuevoComentario = '';
  comentarioMenu = signal<string | null>(null);
  comentarioEditando = signal<string | null>(null);
  textoComentarioEditado = '';

  menuFoto = signal(false);
  textoAlternativo = signal('');
  editandoAlt = signal(false);
  guardandoAlt = signal(false);
  textoAlt = '';
  aplicandoUso = signal(false);

  readonly avatar = this.miPerfil.avatar;
  readonly iniciales = computed(() => {
    const nombre = this.auth.currentUser()?.fullName ?? '';
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  });

  get sinFila(): boolean {
    return this.foto.id <= 0;
  }

  /** Foto que se subió como publicación (id negativo, ver TabFotosComponent): aquí solo se mira. */
  get soloVer(): boolean {
    return this.foto.id < 0;
  }

  get indice(): number {
    return this.galeria.findIndex((f) => f.id === this.foto.id);
  }

  get puedeNavegar(): boolean {
    return this.galeria.length > 1 && this.indice > -1;
  }

  get tieneAnterior(): boolean {
    return this.puedeNavegar && this.indice > 0;
  }

  get tieneSiguiente(): boolean {
    return this.puedeNavegar && this.indice < this.galeria.length - 1;
  }

  get fechaSubida(): string {
    return this.fechaLegible(this.foto.createdAt);
  }

  get fechaEdicion(): string {
    const crea = this.foto.createdAt;
    const edita = this.foto.updatedAt;
    if (!edita || !crea || crea.slice(0, 10) === edita.slice(0, 10)) return '';
    return this.fechaLegible(edita);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const cambio = changes['foto'];
    if (!cambio || cambio.firstChange) return;
    if (cambio.currentValue?.id === cambio.previousValue?.id) return;

    this.aplicarFoto();
    this.cargarComentarios();
  }

  ngOnInit(): void {
    this.aplicarFoto();
    this.miPerfil.cargarMiAvatar();
    this.cargarComentarios();
  }

  ngAfterViewInit(): void {
    document.body.appendChild(this.el.nativeElement);
    this.scrollPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.scrollPrevio;
    this.el.nativeElement.remove();
  }

  private aplicarFoto(): void {
    this.likes.set(this.foto.likesCount ?? 0);
    this.likedByMe.set(this.foto.likedByMe ?? false);
    this.reaccionActual.set(null);
    this.selectorReacciones.set(false);
    if (!this.sinFila) this.cargarMiReaccion();
    this.totalComentarios.set(this.foto.commentsCount ?? 0);
    this.comentarios.set([]);
    this.descripcion.set(this.foto.descripcion ?? '');
    this.textoAlternativo.set(this.foto.textoAlternativo ?? '');
    this.editandoDescripcion.set(false);
    this.editandoAlt.set(false);
    this.comentarioMenu.set(null);
    this.comentarioEditando.set(null);
    this.menuFoto.set(false);
    this.cargando.set(true);
  }

  private cargarComentarios(): void {
    if (this.sinFila) {
      this.comentarios.set([]);
      this.cargando.set(false);
      return;
    }

    this.fotos.comentarios(this.foto.id).subscribe({
      next: (page) => {
        this.comentarios.set(page.content.map((c) => this.perfiles.mapComentario(c)));
        this.totalComentarios.set(page.totalElements);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  private cargarMiReaccion(): void {
    const id = this.foto.id;
    this.likeService.listar('FOTO', String(id), null, null, 5).subscribe({
      next: (res) => {
        if (this.foto.id !== id) return;
        const mia = res.items.find((u) => u.yo);
        this.reaccionActual.set((mia?.reaccion ?? null) as ReaccionTipo | null);
        this.likedByMe.set(!!mia);
      },
      error: () => {},
    });
  }

  opcion(tipo: ReaccionTipo | null) {
    return opcionReaccion(tipo ?? 'LIKE');
  }

  toggleSelector(event: Event): void {
    event.stopPropagation();
    this.selectorReacciones.update((v) => !v);
  }

  elegirReaccion(tipo: ReaccionTipo, event: Event): void {
    event.stopPropagation();
    this.selectorReacciones.set(false);
    this.alternarReaccion(this.reaccionActual() === tipo ? null : tipo);
  }

  onTotalLikes(total: number): void {
    this.likes.set(total);
    this.foto.likesCount = total;
  }

  onResultadoReaccion(r: LikeResultadoDto): void {
    const reaccion = r.liked ? (r.reaccion ?? null) : null;
    this.reaccionActual.set(reaccion);
    this.likedByMe.set(r.liked);
    this.likes.set(r.total);
    this.foto.likesCount = r.total;
    this.foto.likedByMe = r.liked;
  }

  like(): void {
    if (!this.puedeEscribir()) return;
    this.alternarReaccion(this.reaccionActual() ? null : 'LIKE');
  }

  private alternarReaccion(tipo: ReaccionTipo | null): void {
    if (!this.puedeEscribir() || this.reaccionando()) return;
    this.reaccionando.set(true);
    const id = String(this.foto.id);
    const peticion = tipo
      ? this.likeService.reaccionar('FOTO', id, tipo)
      : this.likeService.quitar('FOTO', id);
    peticion.subscribe({
      next: (r) => {
        const reaccion = r.liked ? (r.reaccion ?? tipo) : null;
        this.reaccionActual.set(reaccion);
        this.likedByMe.set(r.liked);
        this.likes.set(r.total);
        this.foto.likesCount = r.total;
        this.foto.likedByMe = r.liked;
        this.reaccionando.set(false);
      },
      error: () => {
        this.reaccionando.set(false);
        this.toast.show('No se pudo registrar la reacción');
      },
    });
  }

  // ====== NAVEGACIÓN DE LA GALERÍA ======

  mover(paso: number): void {
    const destino = this.galeria[this.indice + paso];
    if (destino) this.fotoCambiada.emit(destino);
  }

  @HostListener('document:keydown.arrowleft', ['$event'])
  @HostListener('document:keydown.arrowright', ['$event'])
  onFlecha(event: KeyboardEvent): void {
    const foco = event.target as HTMLElement | null;
    if (foco && (foco.tagName === 'INPUT' || foco.tagName === 'TEXTAREA')) return;

    this.mover(event.key === 'ArrowLeft' ? -1 : 1);
  }

  // ====== DESCRIPCIÓN ======

  comenzarDescripcion(): void {
    this.textoDescripcion = this.descripcion() ?? '';
    this.editandoDescripcion.set(true);
  }

  cancelarDescripcion(): void {
    this.editandoDescripcion.set(false);
    this.textoDescripcion = '';
  }

  guardarDescripcion(): void {
    if (this.guardandoDescripcion()) return;

    this.guardandoDescripcion.set(true);
    const texto = this.textoDescripcion.trim();

    this.fotos.cambiarDescripcion(this.foto.id, texto).subscribe({
      next: (foto) => {
        this.descripcion.set(foto.descripcion ?? '');
        this.editandoDescripcion.set(false);
        this.guardandoDescripcion.set(false);
        this.descripcionCambiada.emit(foto);
        this.toast.show('Descripción guardada');
      },
      error: () => {
        this.guardandoDescripcion.set(false);
        this.toast.show('No se pudo guardar la descripción');
      },
    });
  }

  // ====== COMENTARIOS ======

  enviarComentario(): void {
    const texto = this.nuevoComentario.trim();
    if (!texto || this.enviando()) return;
    if (!this.puedeEscribir()) return;

    this.enviando.set(true);
    this.fotos.comentar(this.foto.id, texto).subscribe({
      next: (dto) => {
        this.comentarios.update((lista) => [...lista, this.perfiles.mapComentario(dto)]);
        this.totalComentarios.update((n) => n + 1);
        this.nuevoComentario = '';
        this.enviando.set(false);
      },
      error: (err) => {
        this.enviando.set(false);
        this.toast.show(err?.error?.message ?? 'No se pudo publicar el comentario');
      },
    });
  }

  likeComentario(c: Comentario): void {
    if (!this.puedeEscribir()) return;

    this.fotos.likeComentario(this.foto.id, c.id).subscribe({
      next: ({ liked, likesCount }) => this.cambiarComentario(c.id, { likes: likesCount, likedByMe: liked }),
      error: () => this.toast.show('No se pudo registrar el me gusta'),
    });
  }

  toggleMenuComentario(c: Comentario, event: Event): void {
    event.stopPropagation();
    this.comentarioMenu.update((id) => (id === c.id ? null : c.id));
  }

  comenzarEdicion(c: Comentario): void {
    this.comentarioMenu.set(null);
    this.comentarioEditando.set(c.id);
    this.textoComentarioEditado = c.texto;
  }

  cancelarEdicion(): void {
    this.comentarioEditando.set(null);
    this.textoComentarioEditado = '';
  }

  guardarEdicion(c: Comentario): void {
    const texto = this.textoComentarioEditado.trim();
    if (!texto) return;

    this.fotos.editarComentario(this.foto.id, c.id, texto).subscribe({
      next: (dto) => {
        this.cambiarComentario(c.id, { texto: dto.content });
        this.cancelarEdicion();
      },
      error: () => this.toast.show('No se pudo editar el comentario'),
    });
  }

  async eliminarComentario(c: Comentario): Promise<void> {
    const confirmed = await this.confirmationModal.confirmDelete('este comentario');
    if (!confirmed) return;

    this.fotos.borrarComentario(this.foto.id, c.id).subscribe({
      next: () => {
        this.comentarios.update((lista) => lista.filter((item) => item.id !== c.id));
        this.totalComentarios.update((n) => Math.max(0, n - 1));
        this.comentarioEditando.set(null);
        this.comentarioMenu.set(null);
      },
      error: () => this.toast.show('No se pudo eliminar el comentario'),
    });
  }

  esMiComentario(c: Comentario): boolean {
    return this.perfiles.esComentarioPropio(c.autorId);
  }

  private cambiarComentario(id: string, cambios: Partial<Comentario>): void {
    this.comentarios.update((lista) =>
      lista.map((c) => (c.id === id ? { ...c, ...cambios } : c))
    );
  }

  // ====== TEXTO ALTERNATIVO ======

  comenzarAlt(): void {
    this.menuFoto.set(false);
    this.textoAlt = this.textoAlternativo() ?? '';
    this.editandoAlt.set(true);
  }

  cancelarAlt(): void {
    this.editandoAlt.set(false);
    this.textoAlt = '';
  }

  guardarAlt(): void {
    if (this.guardandoAlt()) return;

    this.guardandoAlt.set(true);
    this.fotos.cambiarTextoAlternativo(this.foto.id, this.textoAlt.trim()).subscribe({
      next: (foto) => {
        this.textoAlternativo.set(foto.textoAlternativo ?? '');
        this.editandoAlt.set(false);
        this.guardandoAlt.set(false);
        this.toast.show('Texto alternativo guardado');
      },
      error: () => {
        this.guardandoAlt.set(false);
        this.toast.show('No se pudo guardar el texto alternativo');
      },
    });
  }

  // ====== ACCIONES DE LA FOTO ======

  toggleMenuFoto(event: Event): void {
    event.stopPropagation();
    this.menuFoto.update((abierto) => !abierto);
  }

  @HostListener('document:click')
  onClickFuera(): void {
    this.menuFoto.set(false);
  }

  usarComo(tipo: 'avatar' | 'portada'): void {
    if (!this.esMiPerfil || this.aplicandoUso()) return;

    this.aplicandoUso.set(true);
    this.menuFoto.set(false);
    const campo = tipo === 'avatar' ? 'avatarUrl' : 'coverUrl';

    this.miPerfil.usarFotoEnMiPerfil(this.foto.url, campo).subscribe({
      next: () => {
        this.aplicarEnPantalla(tipo);
        this.aplicandoUso.set(false);
        this.toast.show(tipo === 'avatar' ? 'Foto de perfil actualizada' : 'Portada actualizada');
      },
      error: () => {
        this.aplicandoUso.set(false);
        this.toast.show('No se pudo usar esa foto en el perfil');
      },
    });
  }

  private aplicarEnPantalla(tipo: 'avatar' | 'portada'): void {
    if (!this.perfiles.perfil()) return;

    this.perfiles.perfil.update((p) => {
      if (!p) return p;
      return tipo === 'avatar' ? { ...p, avatarUrl: this.foto.url } : { ...p, coverUrl: this.foto.url };
    });
  }

  compartir(): void {
    this.menuFoto.set(false);
    this.archivos.guardar(this.aBlob(this.foto.url), 'foto-perfil', 'Foto del perfil').then((resultado) => {
      if (resultado === 'cancelado') return;
      this.toast.show(resultado === 'compartido' ? 'Foto compartida' : 'Foto descargada');
    });
  }

  async eliminar(): Promise<void> {
    this.menuFoto.set(false);
    if (!this.puedeEscribir()) return;

    const confirmed = await this.confirmationModal.confirmDelete('esta foto');
    if (!confirmed) return;

    this.fotos.borrar(this.foto.id).subscribe({
      next: () => {
        this.eliminada.emit(this.foto.id);
        this.toast.show('Foto eliminada');
      },
      error: () => this.toast.show('No se pudo eliminar la foto'),
    });
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  cerrarSiFondo(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cerrar();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrar();
  }

  get autenticado(): boolean {
    return this.auth.isAuthenticated();
  }

  /** Sin sesión se puede mirar, pero no likear ni comentar. */
  private puedeEscribir(): boolean {
    if (this.sinFila) {
      this.toast.show('Esta foto todavía no admite comentarios');
      return false;
    }
    if (this.auth.isAuthenticated()) return true;
    this.toast.show('Debes iniciar sesión para interactuar');
    this.modal.openLogin();
    return false;
  }

  private fechaLegible(iso?: string | null): string {
    if (!iso) return '';

    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';

    return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** Las fotos se guardan como data URL; para compartirlas hace falta el binario. */
  private aBlob(dataUrl: string): Blob {
    const [meta, datos] = dataUrl.split(',');
    if (!datos) return new Blob([], { type: 'image/jpeg' });

    const mime = /:(.*?);/.exec(meta)?.[1] ?? 'image/jpeg';
    const binario = atob(datos);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }
}
