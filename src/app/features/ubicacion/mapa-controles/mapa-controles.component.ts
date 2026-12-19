import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-mapa-controles',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="controles-mapa">
      <div class="controles-mapa__zoom mapa-superficie" role="group" aria-label="Zoom del mapa">
        <button type="button" (click)="acercar.emit()" aria-label="Acercar"><i class="fa-solid fa-plus"></i></button>
        <span aria-hidden="true">{{ zoom | number:'1.0-1' }}x</span>
        <button type="button" (click)="alejar.emit()" aria-label="Alejar"><i class="fa-solid fa-minus"></i></button>
      </div>
      <button type="button" class="controles-mapa__btn mapa-superficie" (click)="recentrar.emit()" aria-label="Recentrar en Colombia" title="Recentrar">
        <i class="fa-solid fa-location-crosshairs"></i>
      </button>
      <button type="button" class="controles-mapa__btn mapa-superficie" [class.activo]="vista === 'mundo'"
              (click)="cambiarVista()" [attr.aria-pressed]="vista === 'mundo'" aria-label="Ver todo el mundo" title="Todo el mundo">
        <i class="fa-solid fa-earth-americas"></i>
      </button>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .controles-mapa { display: grid; gap: 8px; justify-items: center; }
    .controles-mapa__zoom {
      display: grid;
      justify-items: center;
      border-radius: 999px;
      overflow: hidden;
      padding: 2px;
    }
    .controles-mapa__zoom button,
    .controles-mapa__btn {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border: 0;
      background: transparent;
      color: var(--text-primary);
      font-size: 13px;
      cursor: pointer;
      transition: background 160ms ease-out, color 160ms ease-out;
    }
    .controles-mapa__zoom button:hover,
    .controles-mapa__btn:hover { background: var(--bg-hover); color: var(--accent); }
    .controles-mapa__zoom span { font-size: 10px; font-weight: 700; color: var(--text-muted); font-variant-numeric: tabular-nums; }
    .controles-mapa__btn { border-radius: 50%; }
    .controles-mapa__btn.activo { color: var(--accent); }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (max-width: 767.98px) {
      .controles-mapa__zoom button, .controles-mapa__btn { width: 44px; height: 44px; }
    }
  `]
})
export class MapaControlesComponent {
  @Input() zoom = 12;
  @Input() vista: 'mundo' | 'colombia' = 'colombia';
  @Output() acercar = new EventEmitter<void>();
  @Output() alejar = new EventEmitter<void>();
  @Output() recentrar = new EventEmitter<void>();
  @Output() vistaCambio = new EventEmitter<'mundo' | 'colombia'>();

  cambiarVista(): void {
    this.vistaCambio.emit(this.vista === 'mundo' ? 'colombia' : 'mundo');
  }
}
