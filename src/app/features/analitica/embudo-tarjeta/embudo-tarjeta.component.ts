import { Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { EmbudoTarjeta, PasoEmbudo } from '../../../core/models/estadisticas.model';

interface FilaEmbudo {
  clave: string;
  etiqueta: string;
  valor: number;
  /** Ancho de la barra frente al primer paso (0–100). */
  ancho: number;
  /** Porcentaje del paso anterior que llegó a este (null en el primero). */
  pasa: number | null;
}

/** Texto corto de cada paso para la frase "dónde se pierde más gente". */
const CORTO: Record<string, string> = {
  toques: 'abrir la tarjeta',
  contactos: 'quedar como contacto',
  seguimiento: 'hacerles seguimiento',
  reunion: 'llegar a reunión'
};

/**
 * Embudo de la tarjeta: de cuántas personas que la abren sale una reunión.
 * Cada barra es tan ancha como su cantidad frente al primer paso; la caída entre pasos ES el dibujo.
 */
@Component({
  selector: 'app-embudo-tarjeta',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './embudo-tarjeta.component.html',
  styleUrl: './embudo-tarjeta.component.scss'
})
export class EmbudoTarjetaComponent {

  private readonly datos = signal<EmbudoTarjeta | null>(null);

  @Input() set embudo(valor: EmbudoTarjeta | null | undefined) {
    this.datos.set(valor ?? null);
  }

  readonly filas = computed<FilaEmbudo[]>(() => {
    const pasos: PasoEmbudo[] = this.datos()?.pasos ?? [];
    const primero = pasos[0]?.valor ?? 0;

    return pasos.map((paso, i) => {
      const anterior = i > 0 ? pasos[i - 1].valor : null;
      const ancho = primero > 0 ? (paso.valor / primero) * 100 : 0;
      return {
        clave: paso.clave,
        etiqueta: paso.etiqueta,
        valor: paso.valor,
        // Una barra con algo nunca desaparece del todo: 3 de 500 se ve como una raya, no como nada.
        ancho: paso.valor > 0 ? Math.max(ancho, 4) : 0,
        pasa: anterior === null ? null : anterior > 0 ? Math.round((paso.valor / anterior) * 100) : 0
      };
    });
  });

  readonly sinToques = computed(() => (this.filas()[0]?.valor ?? 0) === 0);

  /** El paso al que menos gente llega desde el anterior: ahí conviene mejorar primero. */
  readonly lectura = computed<string | null>(() => {
    const filas = this.filas();
    if (filas.length < 2 || this.sinToques()) return null;

    let peor: FilaEmbudo | null = null;
    let previo: FilaEmbudo | null = null;
    let desde: FilaEmbudo | null = null;
    for (const fila of filas) {
      if (previo && previo.valor > 0 && fila.pasa !== null && (!peor || fila.pasa < (peor.pasa ?? 101))) {
        peor = fila;
        desde = previo;
      }
      previo = fila;
    }
    if (!peor || !desde) return null;

    if (peor.pasa === 0) {
      return `Nadie pasó de ${CORTO[desde.clave] ?? desde.etiqueta.toLowerCase()} a ${CORTO[peor.clave] ?? peor.etiqueta.toLowerCase()} en este periodo.`;
    }
    return `Donde más gente se pierde es entre ${CORTO[desde.clave] ?? desde.etiqueta.toLowerCase()} y ${CORTO[peor.clave] ?? peor.etiqueta.toLowerCase()}: solo pasa el ${peor.pasa} %.`;
  });

  readonly medibles = computed(() => this.datos()?.toquesMedibles ?? 0);
  readonly conClic = computed(() => this.datos()?.toquesConClic ?? 0);
  readonly porcentajeClic = computed(() =>
    this.medibles() > 0 ? Math.round((this.conClic() / this.medibles()) * 100) : 0);

  descripcion(fila: FilaEmbudo): string {
    const base = `${fila.etiqueta}: ${fila.valor}`;
    return fila.pasa === null ? base : `${base}, el ${fila.pasa} % del paso anterior`;
  }
}
