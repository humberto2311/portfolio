import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LikeService } from '../../../core/services/like.service';
import { LikeResumenDto, opcionReaccion } from '../../../core/models/reacciones.model';
import { ListaReaccionesModalComponent } from './lista-reacciones-modal.component';

@Component({
  selector: 'app-fila-avatares-reacciones',
  standalone: true,
  imports: [CommonModule, ListaReaccionesModalComponent],
  templateUrl: './fila-avatares-reacciones.component.html',
  styleUrls: ['./fila-avatares-reacciones.component.scss'],
})
export class FilaAvataresReaccionesComponent implements OnChanges {
  @Input({ required: true }) entidadTipo!: string;
  @Input({ required: true }) entidadId!: string | number;
  @Input() mostrarTexto = true;

  @Output() totalCambia = new EventEmitter<number>();

  private likes = inject(LikeService);

  readonly resumen = signal<LikeResumenDto | null>(null);
  readonly modalAbierto = signal(false);
  private ultimoTotal = -1;

  constructor() {
    effect(() => {
      this.likes.version();
      this.cargar();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['entidadTipo'] || changes['entidadId']) {
      this.ultimoTotal = -1;
      this.cargar();
    }
  }

  cargar(): void {
    if (!this.entidadTipo || this.entidadId == null) return;
    this.likes.resumen(this.entidadTipo, String(this.entidadId)).subscribe({
      next: (r) => {
        this.resumen.set(r);
        if (r.total !== this.ultimoTotal) {
          this.ultimoTotal = r.total;
          this.totalCambia.emit(r.total);
        }
      },
      error: () => {},
    });
  }

  get entidadIdTexto(): string {
    return String(this.entidadId);
  }

  abrirModal(): void {
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
  }

  iniciales(nombre: string): string {
    const partes = (nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  emoji(reaccion: string): string {
    return opcionReaccion(reaccion).emoji;
  }
}
