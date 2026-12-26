import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FUNCIONES } from '../../../core/config/funciones';

export type PestanaMapa = 'locales' | 'historial' | 'empleo';

@Component({
  selector: 'app-mapa-panel-resultados',
  standalone: true,
  imports: [CommonModule],
  template: `
    <aside class="mapa-panel mapa-superficie" data-tour="mapa-panel" aria-label="Resultados del mapa">
      <header class="mapa-panel__cabecera">
        <h2><i class="fa-solid fa-layer-group" aria-hidden="true"></i> Resultados</h2>
        <button type="button" class="mapa-panel__cerrar" (click)="cerrar.emit()" aria-label="Cerrar resultados" title="Cerrar">
          <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
        </button>
      </header>

      <div class="mapa-panel__tabs" role="tablist" aria-label="Tipos de resultado">
        @for (p of pestanas; track p.valor) {
          <button type="button" role="tab" class="mapa-panel__tab"
                  [class.mapa-panel__tab--activa]="pestana === p.valor"
                  [attr.aria-selected]="pestana === p.valor"
                  (click)="pestanaCambio.emit(p.valor)">
            <i [class]="'fa-solid ' + p.icono" aria-hidden="true"></i>
            <span>{{ p.etiqueta }}</span>
            <em>{{ conteos[p.valor] }}</em>
          </button>
        }
      </div>

      <div class="mapa-panel__buscar">
        <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
        <input type="search" [value]="busqueda" [attr.aria-label]="'Buscar en ' + pestana"
               [placeholder]="pestana === 'historial' ? 'Persona o lugar' : pestana === 'locales' ? 'Local, sector o ciudad' : 'Empresa o cargo'"
               (input)="busquedaCambio.emit($any($event.target).value)" />
        @if (filtrosActivos) {
          <button type="button" (click)="limpiar.emit()">Limpiar</button>
        }
      </div>

      <div class="mapa-panel__cuerpo" role="tabpanel">
        <ng-content></ng-content>
      </div>
    </aside>
  `,
  styles: [`
    :host { display: block; height: 100%; min-height: 0; }
    .mapa-panel {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      overflow: hidden;
      color: var(--text-primary);
    }
    .mapa-panel__cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 12px 8px;
    }
    .mapa-panel__cabecera h2 { margin: 0; font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
    .mapa-panel__cabecera h2 i { color: var(--accent); }
    .mapa-panel__cerrar {
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--text-secondary);
      cursor: pointer;
    }
    .mapa-panel__cerrar:hover { background: var(--bg-hover); color: var(--text-primary); }
    .mapa-panel__tabs {
      display: flex;
      gap: 4px;
      padding: 0 8px 8px;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .mapa-panel__tab {
      flex: 0 0 auto;
      height: 32px;
      padding: 0 10px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid transparent;
      border-radius: 999px;
      background: transparent;
      color: var(--text-secondary);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .mapa-panel__tab:hover { background: var(--bg-hover); color: var(--text-primary); }
    .mapa-panel__tab--activa { background: var(--accent-soft); color: var(--accent); border-color: var(--accent-border); }
    .mapa-panel__tab em {
      font-style: normal;
      font-size: 10px;
      padding: 0 5px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 14%, transparent);
    }
    .mapa-panel__buscar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 12px 10px;
      padding: 0 10px;
      min-height: 38px;
      border-radius: var(--map-radius-sm);
      border: var(--map-border);
      background: var(--bg-input);
      color: var(--text-secondary);
    }
    .mapa-panel__buscar input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--text-primary);
      font-size: 13px;
    }
    .mapa-panel__buscar button {
      border: 0;
      background: transparent;
      color: var(--accent);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .mapa-panel__cuerpo { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 12px; }
    button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  `]
})
export class MapaPanelResultadosComponent {
  @Input() pestana: PestanaMapa = 'historial';
  @Input() busqueda = '';
  @Input() filtrosActivos = false;
  @Input() conteos: Record<PestanaMapa, number> = { locales: 0, historial: 0, empleo: 0 };
  @Output() pestanaCambio = new EventEmitter<PestanaMapa>();
  @Output() busquedaCambio = new EventEmitter<string>();
  @Output() limpiar = new EventEmitter<void>();
  @Output() cerrar = new EventEmitter<void>();

  readonly pestanas = ([
    { valor: 'locales', etiqueta: 'Locales', icono: 'fa-store' },
    { valor: 'historial', etiqueta: 'Historial', icono: 'fa-clock-rotate-left' },
    { valor: 'empleo', etiqueta: 'Empleo', icono: 'fa-briefcase' },
  ] as { valor: PestanaMapa; etiqueta: string; icono: string }[])
    .filter((p) => FUNCIONES.empleo || p.valor !== 'empleo');
}
