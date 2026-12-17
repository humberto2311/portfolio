import { Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SerieEstadistica } from '../../../core/models/estadisticas.model';

interface SegmentoOrigen {
  etiqueta: string;
  valor: number;
  porcentaje: number;
  color: string;
  dasharray: string;
  dashoffset: number;
}

interface FilaLeyenda {
  etiqueta: string;
  valor: number;
  porcentaje: number;
  color: string;
  indice: number;
}

const COLORES = ['#35d07f', '#5fa8ff', '#b48cff', '#f5b544', '#ff6b6b'];
const RADIO = 52;
const PERIMETRO = 2 * Math.PI * RADIO;

@Component({
  selector: 'app-toques-origen',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './toques-origen.component.html',
  styleUrl: './toques-origen.component.scss'
})
export class ToquesOrigenComponent {

  @Input() origenes: SerieEstadistica[] = [];

  readonly activo = signal<number | null>(null);

  readonly visibles = computed(() => (this.origenes ?? []).filter((origen) => origen.valor > 0));

  readonly total = computed(() => (this.origenes ?? []).reduce((suma, origen) => suma + origen.valor, 0));

  readonly segmentos = computed<SegmentoOrigen[]>(() => {
    const total = this.total();
    if (!total) return [];
    let acumulado = 0;
    return this.visibles().map((origen, indice) => {
      const fraccion = origen.valor / total;
      const largo = fraccion * PERIMETRO;
      const segmento: SegmentoOrigen = {
        etiqueta: origen.etiqueta,
        valor: origen.valor,
        porcentaje: this.porcentaje(origen.valor, total),
        color: COLORES[indice % COLORES.length],
        dasharray: `${largo} ${PERIMETRO - largo}`,
        dashoffset: -acumulado
      };
      acumulado += largo;
      return segmento;
    });
  });

  readonly leyenda = computed<FilaLeyenda[]>(() => {
    const total = this.total();
    const visibles = this.visibles();
    return (this.origenes ?? []).map((origen) => {
      const indice = origen.valor > 0 ? visibles.indexOf(origen) : -1;
      return {
        etiqueta: origen.etiqueta,
        valor: origen.valor,
        porcentaje: this.porcentaje(origen.valor, total),
        color: indice >= 0 ? COLORES[indice % COLORES.length] : 'var(--border-soft)',
        indice
      };
    });
  });

  readonly destacado = computed<SegmentoOrigen | null>(() => {
    const indice = this.activo();
    if (indice === null) return null;
    return this.segmentos()[indice] ?? null;
  });

  readonly centroValor = computed(() => this.destacado()?.valor ?? this.total());

  readonly centroEtiqueta = computed(() => this.destacado()?.etiqueta ?? 'Toques NFC');

  readonly centroDetalle = computed(() => {
    const actual = this.destacado();
    if (!actual) return 'en el periodo';
    return `${actual.porcentaje.toLocaleString('es-CO')}% del total`;
  });

  entrar(indice: number): void {
    if (indice >= 0) this.activo.set(indice);
  }

  salir(indice: number): void {
    if (this.activo() === indice) this.activo.set(null);
  }

  private porcentaje(valor: number, total: number): number {
    if (!total) return 0;
    return Math.round((valor / total) * 1000) / 10;
  }
}
