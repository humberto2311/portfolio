import { Component, HostListener, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Observable, finalize, of, switchMap } from 'rxjs';
import { PerfilService } from '../../../../core/services/perfil.service';
import { PostService } from '../../../../core/services/post.service';
import { imagenDePerfilComoDataUrl } from '../../../../core/utils/imagen.util';
import { Publicacion } from '../../../../core/models/perfil.model';
import { FotoPerfil, UserPhotoService } from '../../../../core/services/user-photo.service';
import { UserProfileService } from '../../../../core/services/user-profile.service';
import { ResumeService } from '../../../../core/services/resume.service';
import { ResumeSaveService } from '../../../../core/services/resume-save.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ArchivoService } from '../../../../core/services/archivo.service';
import { ConfirmationModalService } from '../../../../core/services/confirmation-modal.service';
import { PostCardComponent } from '../post-card/post-card.component';
import { PhotoViewerComponent } from '../photo-viewer/photo-viewer.component';
import { FUNCIONES } from '../../../../core/config/funciones';

/** Foto que se subió como publicación. Solo se puede borrar desde aquí si no llevaba texto. */
interface FotoDelMuro extends FotoPerfil {
  publicacionId: string | null;
}

@Component({
  selector: 'app-tab-fotos',
  standalone: true,
  imports: [CommonModule, PostCardComponent, PhotoViewerComponent],
  templateUrl: './tab-fotos.component.html',
  styleUrls: ['./tab-fotos.component.scss']
})
export class TabFotosComponent implements OnChanges {
  @Input({ required: true }) userId!: string;
  @Input() esMiPerfil = false;

  readonly funciones = FUNCIONES;

  private fotosSvc = inject(UserPhotoService);
  private perfilService = inject(PerfilService);
  private posts = inject(PostService);
  private miPerfil = inject(UserProfileService);
  private resume = inject(ResumeService);
  private resumeSave = inject(ResumeSaveService);
  private toast = inject(ToastService);
  private archivos = inject(ArchivoService);
  private confirmationModal = inject(ConfirmationModalService);

  fotos = signal<FotoPerfil[]>([]);
  menuAbierto = signal<number | null>(null);
  ampliada = signal<FotoPerfil | null>(null);
  cargando = signal(true);
  subiendo = signal(false);
  ocupado = signal(false);

  publicaciones = this.perfilService.publicaciones;

  /** Todo lo que se publica con imagen vive aquí, con sus likes y comentarios. */
  postsConMedia = computed<Publicacion[]>(() =>
    FUNCIONES.publicaciones ? this.publicaciones().filter(p => !!p.imagen) : []
  );

  /** Con el muro oculto, las fotos que ya se habían subido como publicación siguen en la galería. */
  private readonly fotosDelMuro = signal<FotoDelMuro[]>([]);

  readonly galeria = computed<FotoPerfil[]>(() => {
    const yaEstan = new Set(this.fotos().map(f => f.url));
    return [...this.fotos(), ...this.fotosDelMuro().filter(f => !yaEstan.has(f.url))];
  });

  ngOnChanges(): void {
    this.cargar();
  }

  private cargar(): void {
    if (!this.userId) return;

    this.cargando.set(true);
    this.fotosSvc.listar(this.userId).subscribe({
      next: (lista) => {
        // La portada y el avatar ya los muestra el header; aquí se ven igual, son parte de la galería.
        this.fotos.set(lista ?? []);
        this.cargando.set(false);
      },
      error: () => {
        this.fotos.set([]);
        this.cargando.set(false);
      }
    });

    if (FUNCIONES.publicaciones) this.perfilService.cargarPublicaciones(this.userId);
    else this.cargarFotosDelMuro(this.userId);
  }

  private cargarFotosDelMuro(userId: string): void {
    this.fotosDelMuro.set([]);

    this.posts.feed(userId).subscribe({
      next: (pagina) => {
        if (userId !== this.userId) return;

        // Id negativo: el visor las abre sin "me gusta" ni comentarios, que son de la publicación.
        this.fotosDelMuro.set(
          pagina.content
            .filter(p => !!p.imageUrl && String(p.author?.id) === String(userId))
            .map((p, i) => ({ id: -(i + 1), url: p.imageUrl!, publicacionId: p.content?.trim() ? null : p.id }))
        );
      },
      error: () => undefined,
    });
  }

  puedeEliminar(foto: FotoPerfil): boolean {
    return foto.id > 0 || !!this.publicacionDe(foto);
  }

  private publicacionDe(foto: FotoPerfil): string | null {
    return this.fotosDelMuro().find(f => f.id === foto.id)?.publicacionId ?? null;
  }

  toggleMenu(foto: FotoPerfil, event: Event): void {
    event.stopPropagation();
    this.menuAbierto.update(id => (id === foto.id ? null : foto.id));
  }

  ampliar(foto: FotoPerfil): void {
    this.ampliada.set(foto);
    this.menuAbierto.set(null);
  }

  cerrar(): void {
    this.ampliada.set(null);
  }

  async eliminar(foto: FotoPerfil): Promise<void> {
    this.menuAbierto.set(null);

    const confirmed = await this.confirmationModal.confirmDelete('esta foto');
    if (!confirmed) return;

    const publicacion = this.publicacionDe(foto);
    const borrado: Observable<void> = publicacion ? this.posts.delete(publicacion) : this.fotosSvc.borrar(foto.id);

    borrado.subscribe({
      next: () => {
        this.alEliminar(foto.id);
        this.toast.show('Foto eliminada');
      },
      error: () => this.toast.show('No se pudo eliminar la foto'),
    });
  }

  alEliminar(photoId: number): void {
    const borrada = this.galeria().find(f => f.id === photoId);

    this.fotos.update(list => list.filter(f => f.id !== photoId));
    this.fotosDelMuro.update(list => list.filter(f => f.id !== photoId));
    this.cerrar();
    if (borrada) this.despegarDelPerfil(borrada);
  }

  private despegarDelPerfil(foto: FotoPerfil): void {
    const enPantalla = this.perfilService.perfil();
    if (!enPantalla) return;

    const avatar = enPantalla.avatarUrl === foto.url ? undefined : enPantalla.avatarUrl;
    const portada = enPantalla.coverUrl === foto.url ? undefined : enPantalla.coverUrl;
    if (avatar === enPantalla.avatarUrl && portada === enPantalla.coverUrl) return;

    this.perfilService.perfil.update(p => (p ? { ...p, avatarUrl: avatar, coverUrl: portada } : p));
    this.toast.show('La foto ya no está en el perfil');
  }

  usarEn(foto: FotoPerfil, campo: 'avatarUrl' | 'coverUrl'): void {
    if (this.ocupado()) return;

    this.menuAbierto.set(null);
    this.ocupado.set(true);
    this.miPerfil.usarFotoEnMiPerfil(foto.url, campo).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.perfilService.perfil.update(p =>
          p ? { ...p, [campo]: foto.url } : p
        );
        this.toast.show(campo === 'avatarUrl' ? 'Foto de perfil actualizada' : 'Portada actualizada');
      },
      error: () => {
        this.ocupado.set(false);
        this.toast.show('No se pudo usar esa foto en el perfil');
      },
    });
  }

  usarEnCv(foto: FotoPerfil): void {
    if (this.ocupado() || !this.userId) return;

    this.menuAbierto.set(null);
    this.ocupado.set(true);

    this.resume.getProfileByUserId(this.userId).pipe(
      switchMap(cv => (cv?.id ? of(cv) : this.resumeSave.ensureProfile(this.userId))),
      switchMap(cv => this.resumeSave.updateProfile(cv.id!, { ...cv, avatarUrl: foto.url })),
      finalize(() => this.ocupado.set(false)),
    ).subscribe({
      next: () => this.toast.show('Foto usada en tu hoja de vida'),
      error: () => this.toast.show('No se pudo usar esa foto en el CV'),
    });
  }

  alCambiarDescripcion(foto: FotoPerfil): void {
    this.fotos.update(list =>
      list.map(f => (f.id === foto.id ? { ...f, descripcion: foto.descripcion } : f))
    );
    this.ampliada.update(actual =>
      actual?.id === foto.id ? { ...actual, descripcion: foto.descripcion } : actual
    );
  }

  descargar(foto: FotoPerfil): void {
    this.archivos.guardar(this.aBlob(foto.url), 'foto-perfil', 'Foto del perfil').then((resultado) => {
      if (resultado === 'cancelado') return;
      this.toast.show(resultado === 'compartido' ? 'Foto compartida' : 'Foto descargada');
    });
  }

  /** Con el muro, la foto sube como publicación (con sus likes y comentarios). Sin él, va directo a la galería. */
  elegirArchivo(): void {
    if (!this.esMiPerfil || this.subiendo()) return;

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const archivo = input.files?.[0];
      if (!archivo) return;
      if (FUNCIONES.publicaciones) this.publicar(archivo);
      else void this.guardarEnGaleria(archivo);
    };
    input.click();
  }

  private async guardarEnGaleria(archivo: File): Promise<void> {
    this.subiendo.set(true);

    let url: string;
    try {
      url = await imagenDePerfilComoDataUrl(archivo, 'portada');
    } catch {
      this.subiendo.set(false);
      this.toast.show('No se pudo leer el archivo');
      return;
    }

    this.fotosSvc.subir(url).pipe(finalize(() => this.subiendo.set(false))).subscribe({
      next: (foto) => {
        this.fotos.update(list => [foto, ...list]);
        this.toast.show('Foto agregada a tu galería');
      },
      error: () => this.toast.show('No se pudo subir la foto'),
    });
  }

  private publicar(archivo: File): void {
    this.subiendo.set(true);

    const lector = new FileReader();
    lector.onload = () => {
      this.perfilService.crearPublicacion('', String(lector.result)).subscribe({
        next: () => {
          this.subiendo.set(false);
          this.toast.show('Foto publicada en tu galería');
        },
        error: () => {
          this.subiendo.set(false);
          this.toast.show('No se pudo publicar la foto');
        }
      });
    };
    lector.onerror = () => {
      this.subiendo.set(false);
      this.toast.show('No se pudo leer el archivo');
    };
    lector.readAsDataURL(archivo);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cerrar();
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
