import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

import { Vacante } from '../../core/models/empleo.model';

export type TipoGraficoEmpleo = 'barras' | 'columnas' | 'lineas' | 'area' | 'torta';

export const TIPOS_GRAFICO: { valor: TipoGraficoEmpleo; etiqueta: string; icono: string }[] = [
  { valor: 'barras', etiqueta: 'Barras', icono: 'fa-solid fa-chart-simple' },
  { valor: 'columnas', etiqueta: 'Columnas', icono: 'fa-solid fa-chart-column' },
  { valor: 'lineas', etiqueta: 'Líneas', icono: 'fa-solid fa-chart-line' },
  { valor: 'area', etiqueta: 'Área', icono: 'fa-solid fa-chart-area' },
  { valor: 'torta', etiqueta: 'Torta', icono: 'fa-solid fa-chart-pie' },
];

const PALETA = ['#38bdf8', '#22c55e', '#f59e0b', '#a855f7', '#f87171', '#14b8a6', '#eab308', '#818cf8'];

let registrado = false;

function registrarChart(): void {
  if (registrado) return;

  Chart.register(
    BarController,
    BarElement,
    LineController,
    LineElement,
    PointElement,
    DoughnutController,
    ArcElement,
    CategoryScale,
    LinearScale,
    Filler,
    Tooltip,
    Legend,
  );

  Chart.defaults.color = '#94a3b8';
  Chart.defaults.font.family = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif";
  Chart.defaults.font.size = 11;
  registrado = true;
}

@Component({
  selector: 'app-empleo-grafico',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './empleo-grafico.component.html',
  styleUrls: ['./empleo-grafico.component.scss'],
})
export class EmpleoGraficoComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() vacantes: Vacante[] = [];
  @Input() seleccionada: Vacante | null = null;
  @Input() aniosExperiencia = 0;
  @Input() tipo: TipoGraficoEmpleo = 'barras';
  @Output() cambiarTipo = new EventEmitter<TipoGraficoEmpleo>();

  @ViewChild('lienzo') lienzo?: ElementRef<HTMLCanvasElement>;

  readonly tipos = TIPOS_GRAFICO;

  private grafico: Chart | null = null;
  private listo = false;
  private pendiente: number | null = null;
  private firma = '';
  private observador?: ResizeObserver;
  private marcoObservado?: HTMLElement;

  ngAfterViewInit(): void {
    this.listo = true;
    this.observarTamano();
    this.programar();
  }

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['vacantes'] || cambios['seleccionada'] || cambios['tipo']) {
      this.programar();
    }
  }

  ngOnDestroy(): void {
    if (this.pendiente !== null) {
      clearTimeout(this.pendiente);
      this.pendiente = null;
    }
    this.observador?.disconnect();
    this.observador = undefined;
    this.grafico?.destroy();
    this.grafico = null;
    this.firma = '';
  }

  get hayDatos(): boolean {
    return this.seleccionada !== null || (this.vacantes ?? []).length > 0;
  }

  get totalVacantes(): number {
    return (this.vacantes ?? []).length;
  }

  get mejorPuntaje(): number {
    if (this.seleccionada) return Math.min(99, this.seleccionada.puntaje ?? 0);
    return (this.vacantes ?? []).reduce((maximo, vacante) => Math.max(maximo, vacante.puntaje ?? 0), 0);
  }

  get coincidencias(): string[] {
    return this.seleccionada?.coincidencias ?? [];
  }

  get brechas(): string[] {
    return this.seleccionada?.faltantes ?? [];
  }

  get nivel(): string {
    const puntaje = this.seleccionada?.puntaje ?? 0;
    if (puntaje >= 70) return 'alta';
    if (puntaje >= 45) return 'media';
    return 'baja';
  }

  get veredicto(): string {
    const puntaje = this.seleccionada?.puntaje ?? 0;
    if (puntaje >= 85) return 'Postúlate: encajas muy bien';
    if (puntaje >= 70) return 'Vale la pena postularse';
    if (puntaje >= 45) return 'Cerca, refuerza lo que falta';
    if (puntaje > 0) return 'Lejos todavía: suma experiencia';
    return 'Sin datos para comparar';
  }

  get resumenExperiencia(): string {
    const vacante = this.seleccionada;
    if (!vacante) return '';

    const texto = `${vacante.cargo ?? ''} ${vacante.descripcion ?? ''}`.toLowerCase();
    const pedido = texto.match(/(\d{1,2})\s*(?:\+\s*)?(?:años|anos)/);
    const requeridos = pedido ? Number(pedido[1]) : 0;

    if (!requeridos) {
      return this.aniosExperiencia > 0
        ? `No exige años concretos. Tienes ${this.aniosExperiencia} en tu CV.`
        : 'No exige años concretos, pero tu CV no registra experiencia.';
    }

    if (this.aniosExperiencia >= requeridos) {
      return `Pide ${requeridos} y tienes ${this.aniosExperiencia}. Cumples.`;
    }

    return `Pide ${requeridos} y tienes ${this.aniosExperiencia}. Te faltan ${requeridos - this.aniosExperiencia}.`;
  }

  get titulo(): string {
    if (this.seleccionada) {
      return `Cercanía con: ${this.seleccionada.cargo ?? 'la vacante'}`;
    }
    return 'Cercanía de tu CV con cada convocatoria';
  }

  get filasAccesibles(): { etiqueta: string; valor: number }[] {
    const { etiquetas, valores } = this.datos();
    return etiquetas.map((etiqueta, indice) => ({ etiqueta, valor: valores[indice] ?? 0 }));
  }

  get resumenAccesible(): string {
    if (!this.hayDatos) return 'Aún no hay datos de vacantes para mostrar.';
    const filas = this.filasAccesibles.map((fila) => `${fila.etiqueta}: ${fila.valor}%`).join('; ');
    return `${this.titulo}. ${filas}`;
  }

  private observarTamano(): void {
    const marco = this.lienzo?.nativeElement.parentElement;
    if (!marco || typeof ResizeObserver === 'undefined') return;
    this.marcoObservado = marco;
    this.observador = new ResizeObserver(() => {
      if (!this.listo) return;
      this.programar();
    });
    this.observador.observe(marco);
  }

  private programar(): void {
    if (!this.listo) return;

    if (this.pendiente !== null) {
      clearTimeout(this.pendiente);
    }

    this.pendiente = window.setTimeout(() => {
      this.pendiente = null;
      this.dibujar();
    }, 60);
  }

  private dibujar(): void {
    const lienzo = this.lienzo?.nativeElement;
    if (!lienzo || !this.hayDatos) return;

    const contenedor = lienzo.parentElement;
    const ancho = Math.max(220, Math.round(contenedor?.clientWidth ?? 320));
    const alto = Math.max(200, Math.round(contenedor?.clientHeight ?? 280));

    const { etiquetas, valores } = this.datos();
    if (!etiquetas.length) return;

    const firma = `${this.tipo}|${ancho}x${alto}|${etiquetas.join('|')}|${valores.join('|')}`;
    if (firma === this.firma && this.grafico) {
      return;
    }
    this.firma = firma;

    registrarChart();
    this.grafico?.destroy();

    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.style.width = `${ancho}px`;
    lienzo.style.height = `${alto}px`;

    const circular = this.tipo === 'torta';
    const esBarras = this.tipo === 'barras';
    const esLinea = this.tipo === 'lineas' || this.tipo === 'area';
    const movil = ancho < 520;
    const reduceMovimiento = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const textoPrincipal = this.cssVar('--text-primary', '#e2e8f0');
    const textoSecundario = this.cssVar('--text-secondary', '#94a3b8');
    const bordeSuave = this.cssVar('--border-soft', '#1e293b');
    const fondoCard = this.cssVar('--bg-card', '#111a2e');
    const fondoElevado = this.cssVar('--bg-elevated', '#171b21');
    const acento = this.cssVar('--accent-cyan', '#38bdf8');
    const grilla = this.transparente(textoSecundario, 0.16);

    const etiquetasEje = etiquetas.map((etiqueta) => this.corto(etiqueta, movil ? 18 : 28));
    const etiquetasTorta = etiquetas.map((etiqueta) => this.corto(etiqueta, movil ? 12 : 16));
    const colores = valores.map((valor) => this.color(valor));

    const ejeValor = {
      beginAtZero: true,
      max: 100,
      grid: { color: grilla, drawTicks: false },
      border: { display: false },
      ticks: {
        stepSize: 25,
        padding: 6,
        color: textoSecundario,
        font: { size: movil ? 10 : 11 },
        callback: (valor: string | number) => `${valor}%`,
      },
    };

    const ejeCategoria = {
      grid: { display: false, drawTicks: false },
      border: { display: false },
      ticks: {
        color: textoSecundario,
        font: { size: movil ? 10 : 11 },
        maxRotation: 0,
        minRotation: 0,
        autoSkip: true,
        autoSkipPadding: 10,
        maxTicksLimit: esBarras ? Math.max(4, Math.floor(alto / 34)) : (movil ? 5 : 10),
        padding: 6,
        callback: (valor: string | number) => etiquetasEje[Number(valor)] ?? String(valor),
      },
    };

    this.grafico = new Chart(lienzo, {
      type: circular ? 'doughnut' : esLinea ? 'line' : 'bar',
      data: {
        labels: circular ? etiquetasTorta : etiquetasEje,
        datasets: [
          circular
            ? {
                data: valores,
                backgroundColor: PALETA,
                borderColor: fondoCard,
                borderWidth: 3,
                hoverOffset: 8,
              }
            : {
                data: valores,
                backgroundColor: esLinea ? this.transparente(acento, 0.16) : colores,
                borderColor: esLinea ? acento : colores,
                borderWidth: 2,
                borderRadius: esLinea ? 0 : 8,
                borderSkipped: false,
                fill: this.tipo === 'area',
                tension: 0.35,
                pointRadius: esLinea ? 3 : 0,
                pointHoverRadius: esLinea ? 5 : 0,
                pointBackgroundColor: acento,
                pointBorderColor: fondoCard,
                pointBorderWidth: 2,
                maxBarThickness: 30,
              },
        ],
      },
      options: {
        responsive: false,
        maintainAspectRatio: false,
        resizeDelay: 200,
        indexAxis: esBarras ? 'y' : 'x',
        cutout: circular ? '62%' : undefined,
        layout: { padding: { top: 8, right: 8, bottom: 2, left: 4 } },
        interaction: { mode: esLinea ? 'index' : 'nearest', intersect: false },
        animation: reduceMovimiento ? false : { duration: 450, easing: 'easeOutQuart' },
        plugins: {
          legend: {
            display: circular,
            position: movil ? 'bottom' : 'right',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              pointStyle: 'circle',
              padding: movil ? 6 : 8,
              color: textoPrincipal,
              font: { size: movil ? 10 : 11 },
            },
          },
          tooltip: {
            displayColors: true,
            boxWidth: 8,
            boxHeight: 8,
            usePointStyle: true,
            backgroundColor: this.transparente(fondoElevado, 0.96),
            titleColor: textoPrincipal,
            bodyColor: textoSecundario,
            borderColor: bordeSuave,
            borderWidth: 1,
            cornerRadius: 10,
            padding: 12,
            animation: { duration: 0 },
            titleFont: { size: 12, weight: 'bold' },
            bodyFont: { size: 11 },
            callbacks: {
              title: (items) => {
                if (!items.length) return '';
                return this.tituloTooltip(items[0].dataIndex);
              },
              label: (contexto) => this.lineaTooltip(contexto.dataIndex),
            },
          },
        },
        scales: circular
          ? {}
          : esBarras
            ? { x: ejeValor, y: ejeCategoria }
            : { x: ejeCategoria, y: ejeValor },
      },
    });
  }

  private cssVar(nombre: string, respaldo: string): string {
    const el = this.lienzo?.nativeElement;
    if (!el) return respaldo;
    const valor = getComputedStyle(el).getPropertyValue(nombre).trim();
    return valor || respaldo;
  }

  private transparente(color: string, alfa: number): string {
    const limpio = color.trim();
    if (/^#[0-9a-f]{6}$/i.test(limpio)) {
      const r = parseInt(limpio.slice(1, 3), 16);
      const g = parseInt(limpio.slice(3, 5), 16);
      const b = parseInt(limpio.slice(5, 7), 16);
      return `rgba(${r}, ${g}, ${b}, ${alfa})`;
    }
    if (/^#[0-9a-f]{3}$/i.test(limpio)) {
      const r = parseInt(limpio[1] + limpio[1], 16);
      const g = parseInt(limpio[2] + limpio[2], 16);
      const b = parseInt(limpio[3] + limpio[3], 16);
      return `rgba(${r}, ${g}, ${b}, ${alfa})`;
    }
    const rgb = limpio.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alfa})`;
    return `color-mix(in srgb, ${limpio} ${Math.round(alfa * 100)}%, transparent)`;
  }

  private datos(): { etiquetas: string[]; valores: number[] } {
    if (this.seleccionada) {
      return this.datosDetalle(this.seleccionada);
    }

    const lista = [...(this.vacantes ?? [])].sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));

    return {
      etiquetas: lista.map((vacante) => this.corto(vacante.cargo ?? 'Vacante')),
      valores: lista.map((vacante) => vacante.puntaje ?? 0),
    };
  }

  private datosDetalle(vacante: Vacante): { etiquetas: string[]; valores: number[] } {
    const coincidencias = vacante.coincidencias?.length ?? 0;
    const faltantes = vacante.faltantes?.length ?? 0;
    const total = coincidencias + faltantes;
    const cobertura = total > 0 ? Math.round((coincidencias * 100) / total) : 0;

    return {
      etiquetas: ['Cercanía global', 'Habilidades', 'Tecnologías', 'Experiencia', 'Formación'],
      valores: [
        Math.min(99, vacante.puntaje ?? 0),
        cobertura,
        cobertura,
        this.experiencia(vacante),
        Math.min(99, Math.round((vacante.puntaje ?? 0) + 10)),
      ],
    };
  }

  private experiencia(vacante: Vacante): number {
    const texto = `${vacante.cargo ?? ''} ${vacante.descripcion ?? ''}`.toLowerCase();
    const pedidos = texto.match(/(\d{1,2})\s*(?:\+\s*)?(?:años|anos)/);
    const requeridos = pedidos ? Number(pedidos[1]) : 0;
    if (!requeridos) return this.aniosExperiencia > 0 ? 60 : 20;
    return Math.min(99, Math.round((this.aniosExperiencia * 100) / requeridos));
  }

  private tituloTooltip(indice: number): string {
    if (this.seleccionada) {
      return this.detalleDe(indice)?.etiqueta ?? '';
    }

    const ordenadas = this.ordenadas();
    const vacante = ordenadas[indice];
    if (!vacante) return '';
    const empresa = vacante.empresa ? ` — ${vacante.empresa}` : '';
    return `${vacante.cargo ?? 'Vacante'}${empresa}`;
  }

  private lineaTooltip(indice: number): string {
    if (this.seleccionada) {
      const detalle = this.detalleDe(indice);
      return detalle ? `${detalle.etiqueta}: ${detalle.valor}% — ${detalle.explicacion}` : '';
    }

    const vacante = this.ordenadas()[indice];
    if (!vacante) return '';

    const puntaje = vacante.puntaje ?? 0;
    return `Cercanía con tu CV: ${puntaje}% (${this.etiquetaNivel(puntaje)})`;
  }

  private etiquetaNivel(valor: number): string {
    if (valor >= 70) return 'buena opción';
    if (valor >= 45) return 'parcial';
    return 'baja';
  }

  private ordenadas(): Vacante[] {
    return [...(this.vacantes ?? [])].sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));
  }

  private detalleDe(indice: number): { etiqueta: string; valor: number; explicacion: string } | null {
    if (!this.seleccionada) return null;

    const coincidencias = this.seleccionada.coincidencias?.length ?? 0;
    const faltantes = this.seleccionada.faltantes?.length ?? 0;
    const total = coincidencias + faltantes;
    const cobertura = total > 0 ? Math.round((coincidencias * 100) / total) : 0;

    const filas = [
      {
        etiqueta: 'Cercanía global',
        valor: Math.min(99, this.seleccionada.puntaje ?? 0),
        explicacion: 'puntaje total de la vacante frente a tu CV',
      },
      {
        etiqueta: 'Habilidades',
        valor: cobertura,
        explicacion: `cubres ${coincidencias} de ${total} tecnologías que pide`,
      },
      {
        etiqueta: 'Tecnologías',
        valor: cobertura,
        explicacion: `de las que exige, ya tienes ${coincidencias}`,
      },
      {
        etiqueta: 'Experiencia',
        valor: this.experiencia(this.seleccionada),
        explicacion: this.resumenExperiencia,
      },
      {
        etiqueta: 'Formación',
        valor: Math.min(99, Math.round((this.seleccionada.puntaje ?? 0) + 10)),
        explicacion: 'apoyo de tu formación académica registrada',
      },
    ];

    return filas[indice] ?? null;
  }

  private color(valor: number): string {
    if (valor >= 70) return 'rgba(34, 197, 94, .88)';
    if (valor >= 45) return 'rgba(245, 158, 11, .88)';
    return 'rgba(248, 113, 113, .85)';
  }

  private corto(texto: string, max = 30): string {
    return texto.length > max ? `${texto.slice(0, max)}…` : texto;
  }
}
