import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-estado-vacio-mapa',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="vacio-mapa" [class.vacio-mapa--compacto]="compacto" role="status">
      @if (cerrable) {
        <button type="button" class="vacio-mapa__cerrar" (click)="cerrar.emit()" aria-label="Ocultar aviso">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      }
      <span class="vacio-mapa__icono"><i [class]="'fa-solid ' + icono" aria-hidden="true"></i></span>
      <p>{{ texto }}</p>
      @if (cta) {
        @if (ruta) {
          <a class="vacio-mapa__cta" [routerLink]="ruta"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>{{ cta }}</a>
        } @else {
          <button type="button" class="vacio-mapa__cta" (click)="accion.emit()">{{ cta }}</button>
        }
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .vacio-mapa {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 10px;
      padding: 20px 18px;
      text-align: center;
      border-radius: var(--map-radius);
      border: var(--map-border);
      background: var(--map-surface-solid);
      background: var(--map-surface);
      backdrop-filter: blur(var(--map-blur));
      box-shadow: var(--map-shadow);
      color: var(--text-secondary);
      font-size: 13px;
      line-height: 1.45;
    }
    .vacio-mapa p { margin: 0; }
    .vacio-mapa--compacto {
      grid-template-columns: auto 1fr auto;
      justify-items: start;
      align-items: center;
      text-align: left;
      padding: 12px;
      box-shadow: none;
      background: transparent;
      backdrop-filter: none;
      border: 0;
    }
    .vacio-mapa--compacto .vacio-mapa__icono { margin: 0; }
    .vacio-mapa__icono {
      width: 40px;
      height: 40px;
      display: grid;
      place-items: center;
      border-radius: 12px;
      color: var(--accent);
      background: var(--accent-soft);
      font-size: 16px;
    }
    .vacio-mapa__cta {
      min-height: 36px;
      padding: 0 14px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--accent-border);
      border-radius: 999px;
      background: var(--accent);
      color: var(--on-accent);
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .vacio-mapa__cerrar {
      position: absolute;
      top: 8px;
      right: 8px;
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }
    .vacio-mapa__cerrar:hover { background: var(--bg-hover); color: var(--text-primary); }
    button:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  `]
})
export class EstadoVacioMapaComponent {
  @Input() icono = 'fa-map-location-dot';
  @Input() texto = '';
  @Input() cta = '';
  @Input() ruta: string | null = null;
  @Input() compacto = false;
  @Input() cerrable = false;
  @Output() accion = new EventEmitter<void>();
  @Output() cerrar = new EventEmitter<void>();
}
