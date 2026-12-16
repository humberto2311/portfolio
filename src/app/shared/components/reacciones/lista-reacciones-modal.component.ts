import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LikeService } from '../../../core/services/like.service';
import { ConnectionService } from '../../../core/services/connection.service';
import {
  LikeUsuarioDto,
  REACCIONES,
  opcionReaccion,
} from '../../../core/models/reacciones.model';

@Component({
  selector: 'app-lista-reacciones-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './lista-reacciones-modal.component.html',
  styleUrls: ['./lista-reacciones-modal.component.scss'],
})
export class ListaReaccionesModalComponent implements OnChanges, OnDestroy {
  @Input() abierto = false;
  @Input({ required: true }) entidadTipo!: string;
  @Input({ required: true }) entidadId!: string;

  @Output() cerrado = new EventEmitter<void>();
  @Output() cambio = new EventEmitter<void>();

  @ViewChild('dialogo') dialogo?: ElementRef<HTMLElement>;

  private likes = inject(LikeService);
  private conexiones = inject(ConnectionService);

  readonly reacciones = REACCIONES;
  readonly items = signal<LikeUsuarioDto[]>([]);
  readonly total = signal(0);
  readonly porReaccion = signal<Record<string, number>>({});
  readonly siguienteCursor = signal<string | null>(null);
  readonly hayMas = signal(false);
  readonly cargando = signal(false);
  readonly cargandoMas = signal(false);
  readonly error = signal(false);
  readonly filtro = signal<string | null>(null);
  readonly actualizando = signal<string | null>(null);

  private overflowPrevio = '';
  private scrollPrevio = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['abierto']) {
      if (this.abierto) {
        this.abrir();
      } else {
        this.liberarScroll();
      }
    }
    if (this.abierto && (changes['entidadTipo'] || changes['entidadId'])) {
      this.cargar(true);
    }
  }

  ngOnDestroy(): void {
    this.liberarScroll();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.abierto) this.cerrar();
  }

  private abrir(): void {
    this.filtro.set(null);
    this.items.set([]);
    this.scrollPrevio = window.scrollY ? String(window.scrollY) : '';
    this.overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.cargar(true);
    setTimeout(() => this.dialogo?.nativeElement.focus(), 0);
  }

  private liberarScroll(): void {
    if (this.overflowPrevio !== undefined) {
      document.body.style.overflow = this.overflowPrevio;
      this.overflowPrevio = '';
    }
  }

  cerrar(): void {
    this.cerrado.emit();
  }

  cambiarFiltro(reaccion: string | null): void {
    if (this.filtro() === reaccion) return;
    this.filtro.set(reaccion);
    this.cargar(true);
  }

  cargar(reset: boolean): void {
    if (!this.entidadTipo || this.entidadId == null) return;
    if (reset) {
      this.cargando.set(true);
      this.error.set(false);
      this.siguienteCursor.set(null);
    } else {
      if (this.cargandoMas() || !this.hayMas()) return;
      this.cargandoMas.set(true);
    }

    this.likes
      .listar(
        this.entidadTipo,
        String(this.entidadId),
        this.filtro(),
        reset ? null : this.siguienteCursor(),
        20
      )
      .subscribe({
        next: (res) => {
          this.total.set(res.total);
          this.porReaccion.set(res.porReaccion ?? {});
          this.items.update((prev) => (reset ? res.items : [...prev, ...res.items]));
          this.siguienteCursor.set(res.siguienteCursor);
          this.hayMas.set(res.hayMas);
          this.cargando.set(false);
          this.cargandoMas.set(false);
        },
        error: () => {
          this.error.set(true);
          this.cargando.set(false);
          this.cargandoMas.set(false);
        },
      });
  }

  recargar(): void {
    this.cargar(true);
    this.cambio.emit();
  }

  alternarSeguir(usuario: LikeUsuarioDto, event: Event): void {
    event.stopPropagation();
    if (usuario.yo || this.actualizando()) return;
    this.actualizando.set(usuario.usuarioId);
    const peticion = usuario.sigoA
      ? this.conexiones.unfollowUser(usuario.usuarioId)
      : this.conexiones.followUser(usuario.usuarioId);
    peticion.subscribe({
      next: () => {
        this.items.update((lista) =>
          lista.map((u) =>
            u.usuarioId === usuario.usuarioId ? { ...u, sigoA: !usuario.sigoA } : u
          )
        );
        this.actualizando.set(null);
      },
      error: () => this.actualizando.set(null),
    });
  }

  irAlPerfil(usuario: LikeUsuarioDto): void {
    if (!usuario.username) return;
    window.location.assign(`/app/perfil/${usuario.username}`);
  }

  opcion(tipo: string) {
    return opcionReaccion(tipo);
  }

  iniciales(nombre: string): string {
    const partes = (nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  trackItem(_: number, item: LikeUsuarioDto): string {
    return item.usuarioId;
  }

  reaccionesConConteo(): string[] {
    const mapa = this.porReaccion();
    return this.reacciones.map((r) => r.tipo).filter((t) => (mapa[t] ?? 0) > 0);
  }

  conteo(tipo: string): number {
    return this.porReaccion()[tipo] ?? 0;
  }

  perfilUrl(usuario: LikeUsuarioDto): string {
    return usuario.username ? `/app/perfil/${usuario.username}` : '/app/perfil';
  }
}
