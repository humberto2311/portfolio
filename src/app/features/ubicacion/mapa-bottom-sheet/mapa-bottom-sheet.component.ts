import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';

export type EstadoHoja = 'mini' | 'media' | 'completa';

@Component({
  selector: 'app-mapa-bottom-sheet',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './mapa-bottom-sheet.component.html',
  styleUrls: ['./mapa-bottom-sheet.component.scss'],
})
export class MapaBottomSheetComponent {
  @Input() estado: EstadoHoja = 'media';
  @Output() estadoCambio = new EventEmitter<EstadoHoja>();

  @ViewChild('hoja') hoja?: ElementRef<HTMLElement>;
  @ViewChild('asa') asa?: ElementRef<HTMLElement>;

  arrastrando = false;

  private pointerId: number | null = null;
  private inicioY = 0;
  private desplazamiento = 0;
  private altoHoja = 0;
  private umbral = 32;

  private readonly alturas: Record<EstadoHoja, number> = { mini: 0.22, media: 0.56, completa: 0.92 };
  private readonly orden: EstadoHoja[] = ['mini', 'media', 'completa'];

  get porcentaje(): number {
    const base = this.alturas[this.estado] * 100;
    const delta = this.altoHoja ? (this.desplazamiento / this.altoHoja) * 100 : 0;
    const minimo = this.alturas.mini * 100;
    const maximo = this.alturas.completa * 100;
    return Math.min(maximo, Math.max(minimo, base - delta));
  }

  iniciar(ev: PointerEvent): void {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;

    const el = this.asa?.nativeElement;
    if (!el) return;

    this.altoHoja = this.hoja?.nativeElement.getBoundingClientRect().height || window.innerHeight;
    this.umbral = Math.max(28, this.altoHoja * 0.14);
    this.arrastrando = true;
    this.pointerId = ev.pointerId;
    this.inicioY = ev.clientY;
    this.desplazamiento = 0;

    el.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  }

  mover(ev: PointerEvent): void {
    if (!this.arrastrando || ev.pointerId !== this.pointerId) return;
    this.desplazamiento = ev.clientY - this.inicioY;
  }

  soltar(ev: PointerEvent): void {
    if (!this.arrastrando || ev.pointerId !== this.pointerId) return;

    const indice = this.orden.indexOf(this.estado);
    let siguiente = indice;

    if (Math.abs(this.desplazamiento) >= this.umbral) {
      if (this.desplazamiento < 0) {
        siguiente = Math.min(this.orden.length - 1, indice + 1);
      } else {
        siguiente = Math.max(0, indice - 1);
      }
    }

    const nuevo = this.orden[siguiente];
    if (nuevo !== this.estado) {
      this.estado = nuevo;
      this.estadoCambio.emit(nuevo);
    }

    this.liberarCaptura(ev.pointerId);
  }

  cancelar(ev?: PointerEvent): void {
    if (ev && this.pointerId !== null && ev.pointerId !== this.pointerId) return;
    this.liberarCaptura(this.pointerId);
  }

  ciclar(): void {
    const indice = this.orden.indexOf(this.estado);
    const nuevo = this.orden[(indice + 1) % this.orden.length];
    this.estado = nuevo;
    this.estadoCambio.emit(nuevo);
  }

  @HostListener('window:resize')
  alRedimensionar(): void {
    const el = this.hoja?.nativeElement;
    if (el && !this.arrastrando) {
      this.altoHoja = el.getBoundingClientRect().height;
    }
  }

  private liberarCaptura(pointerId: number | null): void {
    const el = this.asa?.nativeElement;

    if (pointerId !== null && el?.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }

    this.arrastrando = false;
    this.pointerId = null;
    this.desplazamiento = 0;
  }
}
