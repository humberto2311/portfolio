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
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LikeService } from '../../../core/services/like.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  EntidadTipo,
  LikeResultadoDto,
  REACCIONES,
  ReaccionOpcion,
  ReaccionTipo,
  opcionReaccion,
} from '../../../core/models/reacciones.model';

@Component({
  selector: 'app-reaccion-boton',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './reaccion-boton.component.html',
  styleUrls: ['./reaccion-boton.component.scss'],
})
export class ReaccionBotonComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) entidadTipo!: EntidadTipo;
  @Input({ required: true }) entidadId!: string | number;
  @Input() reaccion: ReaccionTipo | null = null;
  @Input() total: number | null = null;
  @Input() mostrarConteo = false;
  @Input() compacto = false;
  @Input() deshabilitado = false;

  @Output() resultado = new EventEmitter<LikeResultadoDto>();

  readonly opciones = REACCIONES;
  readonly abierto = signal(false);
  readonly reaccionLocal = signal<ReaccionTipo | null>(null);
  readonly totalLocal = signal<number | null>(null);
  readonly enviando = signal(false);

  private readonly menuRef = viewChild<ElementRef<HTMLElement>>('menu');
  private readonly botonRef = viewChild<ElementRef<HTMLButtonElement>>('principal');
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly likeService = inject(LikeService);
  private readonly toast = inject(ToastService);

  private hoverTimer?: ReturnType<typeof setTimeout>;
  private cierreTimer?: ReturnType<typeof setTimeout>;
  private pressTimer?: ReturnType<typeof setTimeout>;
  private longPress = false;
  private pointerFino = true;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['reaccion']) this.reaccionLocal.set(this.reaccion ?? null);
    if (changes['total']) this.totalLocal.set(this.total ?? null);
  }

  ngOnDestroy(): void {
    this.limpiarTimers();
  }

  get opcionActual(): ReaccionOpcion {
    return opcionReaccion(this.reaccionLocal());
  }

  get esFino(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  private limpiarTimers(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    if (this.cierreTimer) clearTimeout(this.cierreTimer);
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.hoverTimer = this.cierreTimer = this.pressTimer = undefined;
  }

  onMouseEnter(): void {
    if (!this.esFino || this.deshabilitado) return;
    if (this.cierreTimer) clearTimeout(this.cierreTimer);
    this.hoverTimer = setTimeout(() => this.abierto.set(true), 180);
  }

  onMouseLeave(): void {
    if (!this.esFino) return;
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.cierreTimer = setTimeout(() => this.cerrar(false), 220);
  }

  onTouchStart(): void {
    if (this.deshabilitado) return;
    this.longPress = false;
    this.pressTimer = setTimeout(() => {
      this.longPress = true;
      this.abierto.set(true);
      this.enfocarPrimera();
    }, 350);
  }

  onTouchEnd(): void {
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.pressTimer = undefined;
    if (this.longPress) setTimeout(() => (this.longPress = false), 450);
  }

  onTouchCancel(): void {
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.pressTimer = undefined;
    this.longPress = false;
  }

  onClickPrincipal(event: MouseEvent): void {
    event.stopPropagation();
    if (this.longPress) {
      this.longPress = false;
      return;
    }
    if (this.abierto()) {
      this.cerrar(false);
      return;
    }
    if (this.reaccionLocal()) this.aplicar(null);
    else this.aplicar('LIKE');
  }

  onKeyPrincipal(event: KeyboardEvent): void {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.abierto.set(true);
      setTimeout(() => this.enfocarPrimera(), 0);
    }
  }

  elegir(tipo: ReaccionTipo, event: Event): void {
    event.stopPropagation();
    const siguiente = this.reaccionLocal() === tipo ? null : tipo;
    this.cerrar(true);
    this.aplicar(siguiente);
  }

  onMenuKeydown(event: KeyboardEvent): void {
    const items = Array.from(
      this.menuRef()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (!items.length) return;
    const indice = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      items[(indice + 1 + items.length) % items.length].focus();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      items[(indice - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    }
  }

  cerrar(devolverFoco = false): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (devolverFoco) this.botonRef()?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.abierto()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.cerrar(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.abierto()) this.cerrar(true);
  }

  private enfocarPrimera(): void {
    const primero = this.menuRef()?.nativeElement.querySelector<HTMLElement>('[role="menuitem"]');
    primero?.focus();
  }

  private aplicar(tipo: ReaccionTipo | null): void {
    if (this.deshabilitado || this.enviando()) return;
    const anterior = this.reaccionLocal();
    const totalAnterior = this.totalLocal();
    this.reaccionLocal.set(tipo);
    if (totalAnterior != null) {
      const delta = (tipo ? 1 : 0) - (anterior ? 1 : 0);
      this.totalLocal.set(Math.max(0, totalAnterior + delta));
    }
    this.enviando.set(true);

    const id = String(this.entidadId);
    const peticion = tipo
      ? this.likeService.reaccionar(this.entidadTipo, id, tipo)
      : this.likeService.quitar(this.entidadTipo, id);

    peticion.subscribe({
      next: (r) => {
        const reaccion = r.liked ? (r.reaccion ?? tipo) : null;
        this.reaccionLocal.set(reaccion);
        this.totalLocal.set(r.total);
        this.enviando.set(false);
        this.resultado.emit(r);
      },
      error: () => {
        this.reaccionLocal.set(anterior);
        this.totalLocal.set(totalAnterior);
        this.enviando.set(false);
        this.toast.show('No se pudo actualizar tu reacción');
      },
    });
  }
}
