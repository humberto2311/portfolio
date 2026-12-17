import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SerieEstadistica } from '../../../core/models/estadisticas.model';

interface PuntoSparkline {
  x: number;
  y: number;
  valor: number;
}

@Component({
  selector: 'app-tarjeta-metrica',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tarjeta-metrica.component.html',
  styleUrl: './tarjeta-metrica.component.scss'
})
export class TarjetaMetricaComponent {

  private static secuencia = 0;

  @Input() titulo = '';
  @Input() valor = 0;
  @Input() variacion = 0;
  @Input() valorAnterior = 0;
  @Input() icono = 'fa-solid fa-chart-simple';
  @Input() sparkline: SerieEstadistica[] = [];
  @Output() abrirDetalle = new EventEmitter<void>();

  readonly gradienteId = `metrica-spark-${++TarjetaMetricaComponent.secuencia}`;

  get variacionPositiva(): boolean {
    return this.variacion > 0;
  }

  get variacionNegativa(): boolean {
    return this.variacion < 0;
  }

  get variacionTexto(): string {
    if (!this.variacion) return 'Sin cambios';
    const signo = this.variacion > 0 ? '+' : '';
    return `${signo}${this.variacion.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`;
  }

  get puntos(): PuntoSparkline[] {
    const datos = (this.sparkline ?? []).slice(-30);
    if (!datos.length) return [];
    const max = Math.max(...datos.map((punto) => punto.valor), 0);
    return datos.map((punto, indice) => ({
      x: datos.length === 1 ? 50 : (indice / (datos.length - 1)) * 100,
      y: max <= 0 || punto.valor <= 0 ? 33 : 33 - (punto.valor / max) * 28,
      valor: punto.valor
    }));
  }

  get lineaTrazo(): string {
    const puntos = this.puntos;
    if (!puntos.length) return '';
    if (puntos.length === 1) {
      return `M 0 ${puntos[0].y} L 100 ${puntos[0].y}`;
    }
    return puntos.map((punto, indice) => `${indice === 0 ? 'M' : 'L'} ${punto.x.toFixed(2)} ${punto.y.toFixed(2)}`).join(' ');
  }

  get areaTrazo(): string {
    const puntos = this.puntos;
    if (!puntos.length) return '';
    const linea = this.lineaTrazo;
    return `${linea} L 100 36 L 0 36 Z`;
  }

  get picoPunto(): PuntoSparkline | null {
    const puntos = this.puntos;
    let mejor: PuntoSparkline | null = null;
    for (const punto of puntos) {
      if (punto.valor > 0 && (!mejor || punto.valor > mejor.valor)) mejor = punto;
    }
    return mejor;
  }

  get resumenSparkline(): string {
    return (this.sparkline ?? []).slice(-30).map((punto) => `${punto.etiqueta}: ${punto.valor}`).join(', ');
  }

  abrir(): void {
    this.abrirDetalle.emit();
  }
}
