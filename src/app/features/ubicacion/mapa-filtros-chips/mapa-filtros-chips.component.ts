import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

export type AmbitoMapa = 'personal' | 'empresarial' | 'locales' | 'amigos';

@Component({
  selector: 'app-mapa-filtros-chips',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="chips-mapa mapa-superficie" role="group" aria-label="Ámbito del mapa">
      @for (op of opcionesVisibles; track op.valor) {
        <button type="button" class="chips-mapa__chip"
                [class.chips-mapa__chip--activo]="ambito === op.valor"
                [attr.aria-pressed]="ambito === op.valor"
                (click)="alternar(op.valor)">
          <i [class]="'fa-solid ' + op.icono" aria-hidden="true"></i>
          <span>{{ op.etiqueta }}</span>
          @if (conteos[op.valor] !== undefined) { <em>{{ conteos[op.valor] }}</em> }
        </button>
      }
    </div>
  `,
  styles: [`
    :host { display: block; max-width: 100%; }
    .chips-mapa {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 999px;
      max-width: 100%;
      overflow-x: auto;
      scrollbar-width: none;
      background: transparent;
      box-shadow: none;
      border: 0;
      backdrop-filter: none;
    }
    .chips-mapa::-webkit-scrollbar { display: none; }
    .chips-mapa__chip {
      flex: 0 0 auto;
      height: 34px;
      padding: 0 12px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 1px solid transparent;
      border-radius: 999px;
      background: transparent;
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 160ms ease-out, color 160ms ease-out, border-color 160ms ease-out;
    }
    .chips-mapa__chip:hover { background: var(--bg-hover); color: var(--text-primary); }
    .chips-mapa__chip--activo {
      background: var(--accent);
      color: var(--on-accent);
      border-color: var(--accent);
    }
    .chips-mapa__chip em {
      font-style: normal;
      font-size: 11px;
      font-weight: 700;
      padding: 0 5px;
      border-radius: 999px;
      background: color-mix(in srgb, currentColor 16%, transparent);
    }
    .chips-mapa__chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (max-width: 767.98px) {
      .chips-mapa__chip { height: 38px; }
    }
  `]
})
export class MapaFiltrosChipsComponent {
  @Input() ambito: AmbitoMapa | null = null;
  @Input() conteos: Record<AmbitoMapa, number> = { personal: 0, empresarial: 0, locales: 0, amigos: 0 };
  @Input() modo: 'personal' | 'empresa' = 'personal';
  @Input() mostrarLocales = true;
  @Output() ambitoCambio = new EventEmitter<AmbitoMapa | null>();

  readonly opciones: { valor: AmbitoMapa; etiqueta: string; icono: string }[] = [
    { valor: 'personal', etiqueta: 'Personal', icono: 'fa-user' },
    { valor: 'empresarial', etiqueta: 'Empresarial', icono: 'fa-building' },
    { valor: 'locales', etiqueta: 'Locales', icono: 'fa-store' },
    { valor: 'amigos', etiqueta: 'Amigos', icono: 'fa-user-group' },
  ];

  get opcionesVisibles(): { valor: AmbitoMapa; etiqueta: string; icono: string }[] {
    const permitidos: AmbitoMapa[] = this.modo === 'empresa'
      ? ['empresarial', 'locales']
      : ['personal', 'locales', 'amigos'];
    return this.opciones
      .filter((op) => permitidos.includes(op.valor))
      .filter((op) => op.valor !== 'locales' || this.mostrarLocales)
      .map((op) => op.valor === 'empresarial' && this.modo === 'empresa'
        ? { ...op, etiqueta: 'Empresa' }
        : op);
  }

  alternar(valor: AmbitoMapa): void {
    this.ambitoCambio.emit(this.ambito === valor ? null : valor);
  }
}
