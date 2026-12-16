import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { NotificacionDto } from '../../../core/models/notificacion.model';
import { Comentario, Publicacion } from '../../../core/models/perfil.model';
import { Proyecto, ComentarioProyecto } from '../../../core/models/proyecto';
import { LikeResultadoDto, ReaccionTipo } from '../../../core/models/reacciones.model';
import { PerfilService } from '../../../core/services/perfil.service';
import { CommentService } from '../../../core/services/comment.service';
import { UserPhotoService, FotoPerfil } from '../../../core/services/user-photo.service';
import { ProyectosService } from '../../../core/services/proyectos.service';
import { ConnectionService } from '../../../core/services/connection.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserProfileService } from '../../../core/services/user-profile.service';
import { ToastService } from '../../../core/services/toast.service';
import { MencionesTextoComponent } from '../../../features/perfil/components/menciones-texto/menciones-texto.component';
import { FilaAvataresReaccionesComponent } from '../reacciones/fila-avatares-reacciones.component';
import { ReaccionBotonComponent } from '../reacciones/reaccion-boton.component';
import { RecursoNotificacion, resolverRecursoNotificacion } from './notificacion-recurso.util';

@Component({
  selector: 'app-notificacion-recurso-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MencionesTextoComponent,
    FilaAvataresReaccionesComponent,
    ReaccionBotonComponent,
  ],
  templateUrl: './notificacion-recurso-modal.component.html',
  styleUrls: ['./notificacion-recurso-modal.component.scss'],
})
export class NotificacionRecursoModalComponent implements OnInit, OnDestroy {
  @Input({ required: true }) notificacion!: NotificacionDto;
  @Output() cerrado = new EventEmitter<void>();
  @Output() cambio = new EventEmitter<void>();

  @ViewChild('inputComentario') inputComentario?: ElementRef<HTMLInputElement>;

  private router = inject(Router);
  private perfilService = inject(PerfilService);
  private commentService = inject(CommentService);
  private fotos = inject(UserPhotoService);
  private proyectos = inject(ProyectosService);
  private conexiones = inject(ConnectionService);
  private auth = inject(AuthService);
  private perfiles = inject(UserProfileService);
  private toast = inject(ToastService);

  private overflowPrevio = '';
  private scrollPrevio = '';

  recurso: RecursoNotificacion | null = null;

  get r(): RecursoNotificacion {
    return this.recurso as RecursoNotificacion;
  }

  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly publicacion = signal<Publicacion | null>(null);
  readonly foto = signal<FotoPerfil | null>(null);
  readonly proyecto = signal<Proyecto | null>(null);
  readonly comentarios = signal<Comentario[]>([]);
  readonly cargandoComentarios = signal(false);
  readonly enviando = signal(false);

  readonly reaccionActual = signal<ReaccionTipo | null>(null);
  readonly likes = signal(0);

  readonly siguiendo = signal(false);
  readonly cargandoSeguir = signal(false);
  readonly seguimientoListo = signal(false);

  readonly miAvatar = this.perfiles.avatar;
  nuevoComentario = '';

  get puedeSeguir(): boolean {
    const actorId = this.notificacion?.actorId;
    if (!actorId) return false;
    const yo = this.auth.currentUser()?.id;
    return !yo || String(yo) !== String(actorId);
  }

  get nombreActor(): string {
    const n = this.notificacion;
    if (n.actorNombre?.trim()) return n.actorNombre.trim();
    if (n.actorUsername?.trim()) return '@' + n.actorUsername.trim();
    return 'Alguien';
  }

  get actorAvatar(): string | null {
    return this.notificacion?.actorAvatarUrl ?? null;
  }

  get inicialesActor(): string {
    const partes = this.nombreActor.replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  get misIniciales(): string {
    const nombre = this.auth.currentUser()?.fullName?.trim() || 'Tú';
    const partes = nombre.split(/\s+/).filter(Boolean);
    if (!partes.length) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  get etiquetaSeguir(): string {
    if (this.cargandoSeguir()) return '…';
    if (this.siguiendo()) return 'Siguiendo';
    return this.notificacion?.tipo === 'NUEVO_SEGUIDOR' ? 'Seguir de vuelta' : 'Seguir';
  }

  get etiquetaRecurso(): string {
    if (this.recurso?.tipo === 'FOTO') return 'foto';
    if (this.recurso?.tipo === 'PROYECTO') return 'proyecto';
    return 'publicación';
  }

  get accionCabecera(): string {
    const datos = this.notificacion?.datos || {};
    const recurso = datos['recurso'] || this.etiquetaRecurso;
    if (this.notificacion?.tipo === 'COMENTARIO') return `comentó en tu ${recurso}.`;
    if (this.notificacion?.tipo === 'LIKE') return `reaccionó a tu ${recurso}.`;
    return this.notificacion?.cuerpo || this.notificacion?.titulo || '';
  }

  get contextoTexto(): string {
    const datos = this.notificacion?.datos || {};
    const extracto = datos['extracto'];
    if (typeof extracto === 'string' && extracto.trim()) return `“${extracto.trim()}”`;
    const id = this.recurso?.comentarioId;
    if (id) {
      const c = this.comentarios().find((x) => String(x.id) === String(id));
      if (c) return `“${c.texto}”`;
    }
    if (this.notificacion?.tipo === 'LIKE' && this.notificacion?.cuerpo) {
      return this.notificacion.cuerpo;
    }
    return '';
  }

  get contextoEtiqueta(): string {
    const datos = this.notificacion?.datos || {};
    if (datos['extracto'] || this.recurso?.comentarioId) return 'Comentario';
    return 'Detalle';
  }

  ngOnInit(): void {
    this.overflowPrevio = document.body.style.overflow;
    this.scrollPrevio = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    this.recurso = resolverRecursoNotificacion(this.notificacion);
    this.cargarSeguimiento();
    if (!this.recurso) {
      this.cargando.set(false);
      this.error.set('Este aviso no tiene una publicación disponible.');
      return;
    }
    if (this.recurso.tipo === 'POST') this.cargarPost();
    else if (this.recurso.tipo === 'FOTO') this.cargarFoto();
    else this.cargarProyecto();
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.overflowPrevio;
    document.documentElement.style.overflow = this.scrollPrevio;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrar();
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  cerrarSiFondo(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cerrar();
  }

  private cargarSeguimiento(): void {
    const actorId = this.notificacion?.actorId;
    if (!this.puedeSeguir || !actorId) return;
    this.conexiones.checkFollowing(actorId).subscribe({
      next: (sigue) => {
        this.siguiendo.set(!!sigue);
        this.seguimientoListo.set(true);
      },
      error: () => this.seguimientoListo.set(true),
    });
  }

  alternarSeguir(): void {
    const actorId = this.notificacion?.actorId;
    if (!actorId || this.cargandoSeguir()) return;
    this.cargandoSeguir.set(true);
    const peticion = this.siguiendo()
      ? this.conexiones.unfollowUser(actorId)
      : this.conexiones.followUser(actorId);
    peticion.subscribe({
      next: () => {
        const ahoraSigue = !this.siguiendo();
        this.siguiendo.set(ahoraSigue);
        this.cargandoSeguir.set(false);
        this.toast.show(
          ahoraSigue ? `Ahora sigues a ${this.nombreActor}` : `Dejaste de seguir a ${this.nombreActor}`
        );
        this.cambio.emit();
      },
      error: () => {
        this.cargandoSeguir.set(false);
        this.toast.show('No se pudo actualizar el seguimiento');
      },
    });
  }

  irAlPerfilActor(): void {
    const destino = this.notificacion?.actorUsername || this.notificacion?.actorId;
    if (!destino) return;
    this.cerrar();
    this.router.navigateByUrl(`/app/perfil/${destino}`);
  }

  irAlPerfilAutor(): void {
    const pub = this.publicacion();
    const destino = pub?.autorUsername || pub?.autorId;
    if (!destino) return;
    this.cerrar();
    this.router.navigateByUrl(`/app/perfil/${destino}`);
  }

  private cargarPost(): void {
    const id = this.recurso!.id;
    this.perfilService.obtenerPublicacion(id).subscribe({
      next: (pub) => {
        this.publicacion.set(pub);
        this.likes.set(pub.likes ?? 0);
        this.reaccionActual.set(pub.liked ? 'LIKE' : null);
        this.cargando.set(false);
        this.cargarComentariosPost();
      },
      error: () => {
        this.cargando.set(false);
        this.error.set('Esta publicación ya no está disponible.');
      },
    });
  }

  private cargarFoto(): void {
    const id = Number(this.recurso!.id);
    if (!Number.isFinite(id)) {
      this.cargando.set(false);
      this.error.set('No se pudo cargar la foto.');
      return;
    }
    this.fotos.obtener(id).subscribe({
      next: (encontrada) => {
        this.foto.set(encontrada);
        this.likes.set(encontrada.likesCount ?? 0);
        this.reaccionActual.set(encontrada.likedByMe ? 'LIKE' : null);
        this.cargando.set(false);
        this.cargarComentariosFoto();
      },
      error: () => {
        this.cargando.set(false);
        this.error.set('Esta foto ya no está disponible.');
      },
    });
  }

  private cargarProyecto(): void {
    const id = String(this.recurso!.id);
    this.proyectos
      .getProyectos()
      .pipe(catchError(() => of([])))
      .subscribe((lista) => {
        const propio = lista.find((p) => String(p.id) === id);
        if (propio) {
          this.aplicarProyecto(propio);
          return;
        }
        this.proyectos.getPublicProyectos().subscribe({
          next: (publicos) => {
            const pub = publicos.find((p) => String(p.id) === id);
            if (pub) this.aplicarProyecto(pub);
            else {
              this.cargando.set(false);
              this.error.set('Este proyecto ya no está disponible.');
            }
          },
          error: () => {
            this.cargando.set(false);
            this.error.set('No se pudo cargar el proyecto.');
          },
        });
      });
  }

  private aplicarProyecto(p: Proyecto): void {
    this.proyecto.set(p);
    this.likes.set(p.likes ?? 0);
    this.reaccionActual.set(p.likedByMe ? 'LIKE' : null);
    this.cargando.set(false);
    this.cargarComentariosProyecto();
  }

  private cargarComentariosPost(): void {
    const id = this.recurso!.id;
    this.cargandoComentarios.set(true);
    this.commentService.list(id, 0, 50).subscribe({
      next: (page) => this.aplicarComentarios(page.content.map((c) => this.perfilService.mapComentario(c))),
      error: () => this.cargandoComentarios.set(false),
    });
  }

  private cargarComentariosFoto(): void {
    this.cargandoComentarios.set(true);
    this.fotos.comentarios(Number(this.recurso!.id), 0, 50).subscribe({
      next: (page) => this.aplicarComentarios(page.content.map((c) => this.perfilService.mapComentario(c))),
      error: () => this.cargandoComentarios.set(false),
    });
  }

  private cargarComentariosProyecto(): void {
    this.cargandoComentarios.set(true);
    this.proyectos.getComentariosProyecto(Number(this.recurso!.id), 0, 50).subscribe({
      next: (res) => this.aplicarComentarios((res.content || []).map((c) => this.mapComentarioProyecto(c))),
      error: () => this.cargandoComentarios.set(false),
    });
  }

  private aplicarComentarios(lista: Comentario[]): void {
    this.comentarios.set(lista);
    this.cargandoComentarios.set(false);
    const id = this.recurso?.comentarioId;
    if (!id) return;
    setTimeout(() => {
      const el = document.getElementById(`notif-comentario-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
  }

  private mapComentarioProyecto(c: ComentarioProyecto): Comentario {
    const autor = c.author?.fullName?.trim() || 'Usuario';
    return {
      id: c.id,
      autor,
      iniciales: c.author?.initials?.trim() || this.inicialesDe(autor),
      autorId: c.author?.id,
      autorUsername: c.author?.gitUsername || undefined,
      texto: c.content,
      likes: c.likes ?? 0,
      likedByMe: c.likedByMe ?? false,
    };
  }

  private inicialesDe(nombre: string): string {
    const partes = nombre.trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  onTotalLikes(total: number): void {
    this.likes.set(total);
    this.publicacion.update((p) => (p ? { ...p, likes: total } : p));
    this.proyecto.update((p) => (p ? { ...p, likes: total } : p));
  }

  onResultadoReaccion(r: LikeResultadoDto): void {
    const reaccion = r.liked ? (r.reaccion ?? null) : null;
    this.reaccionActual.set(reaccion);
    this.likes.set(r.total);
    this.publicacion.update((p) => (p ? { ...p, likes: r.total, liked: r.liked } : p));
    this.proyecto.update((p) => (p ? { ...p, likes: r.total, likedByMe: r.liked } : p));
    this.cambio.emit();
  }

  esComentarioDestacado(c: Comentario): boolean {
    return !!this.recurso?.comentarioId && String(c.id) === String(this.recurso.comentarioId);
  }

  esComentarioPropio(c: Comentario): boolean {
    const yo = this.auth.currentUser()?.id;
    return !!yo && !!c.autorId && String(yo) === String(c.autorId);
  }

  alternarLikeComentario(c: Comentario): void {
    const tipo = this.recurso?.tipo;
    if (tipo === 'PROYECTO') return;
    const id = this.recurso!.id;
    const peticion = tipo === 'FOTO'
      ? this.fotos.likeComentario(Number(id), c.id)
      : this.commentService.like(id, c.id);
    peticion.subscribe({
      next: (r) => {
        this.comentarios.update((lista) =>
          lista.map((item) =>
            item.id === c.id ? { ...item, likes: r.likesCount, likedByMe: r.liked } : item
          )
        );
        this.cambio.emit();
      },
      error: () => this.toast.show('No se pudo registrar el me gusta'),
    });
  }

  enfocarComentario(): void {
    this.inputComentario?.nativeElement.focus();
  }

  enviarComentario(): void {
    const texto = this.nuevoComentario.trim();
    const tipo = this.recurso?.tipo;
    if (!texto || !tipo || this.enviando()) return;
    this.enviando.set(true);
    const id = this.recurso!.id;

    const alCrear = (c: Comentario) => {
      this.comentarios.update((lista) => [...lista, c]);
      this.nuevoComentario = '';
      this.enviando.set(false);
      this.cambio.emit();
    };
    const alFallar = () => {
      this.enviando.set(false);
      this.toast.show('No se pudo publicar el comentario');
    };

    if (tipo === 'POST') {
      this.commentService.create(id, texto).subscribe({
        next: (c) => alCrear(this.perfilService.mapComentario(c)),
        error: alFallar,
      });
    } else if (tipo === 'FOTO') {
      this.fotos.comentar(Number(id), texto).subscribe({
        next: (c) => alCrear(this.perfilService.mapComentario(c)),
        error: alFallar,
      });
    } else {
      this.proyectos.comentarProyecto(Number(id), texto).subscribe({
        next: (c) => alCrear(this.mapComentarioProyecto(c)),
        error: alFallar,
      });
    }
  }

  tiempo(iso: string): string {
    if (!iso) return '';
    const fecha = new Date(iso);
    const seg = Math.max(0, Math.floor((Date.now() - fecha.getTime()) / 1000));
    if (seg < 60) return 'ahora';
    const min = Math.floor(seg / 60);
    if (min < 60) return `hace ${min} min`;
    const horas = Math.floor(min / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias < 7) return `hace ${dias} d`;
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }
}
