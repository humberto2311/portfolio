import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  computed,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  DetalleEstadistica,
  GrupoEstadistica,
  MetricaEstadistica,
  SerieEstadistica
} from '../../../core/models/estadisticas.model';

interface PuntoDia extends SerieEstadistica {
  indice: number;
  fecha: string;
}

interface BarraDia extends PuntoDia {
  altura: number;
}

interface DiaResumen {
  indice: number;
  fecha: string;
  valor: number;
  porcentaje: number;
}

interface PicoDia {
  indice: number;
  fecha: string;
  valor: number;
}

const DESCRIPCIONES: Record<string, string> = {
  visitas: 'Cuántas veces abrieron tu perfil en el periodo, contando visitas directas y aperturas por toque NFC. Te dice qué tanto interés despierta tu tarjeta.',
  tarjeta: 'Cuántas veces se abrió tu tarjeta digital: por emisión NFC, etiqueta, navegador o código QR. Cada apertura es una oportunidad para que te conozcan.',
  contactos: 'Personas distintas que conociste por un toque NFC en el periodo. Aquí ves quién fue cada contacto y cómo llegó. Si alguien toca varias veces, cuenta una sola vez.',
  likes: 'Reacciones que recibieron tus historias, proyectos y publicaciones en el periodo. Aquí ves quién reaccionó y a qué contenido.',
  comentarios: 'Comentarios que dejaron otras personas en tus historias, proyectos y publicaciones. Aquí ves quién comentó, qué escribió y en qué contenido.',
  vistasProyecto: 'Veces que abrieron tus proyectos desde tu perfil o el feed. Elige un proyecto para ver cuántas vistas tuvo y quién lo vio; si no está registrado aparece como undefined.'
};

const ICONOS_GRUPO: Record<string, string> = {
  HISTORIA: 'fa-solid fa-circle-play',
  PROYECTO: 'fa-solid fa-diagram-project',
  PUBLICACION: 'fa-solid fa-newspaper',
  CONTACTO: 'fa-solid fa-user-plus',
  VISTA: 'fa-solid fa-eye'
};

const ETIQUETAS_GRUPO: Record<string, string> = {
  HISTORIA: 'Historia',
  PROYECTO: 'Proyecto',
  PUBLICACION: 'Publicación',
  CONTACTO: 'Contacto',
  VISTA: 'Vista'
};

@Component({
  selector: 'app-metrica-modal',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './metrica-modal.component.html',
  styleUrl: './metrica-modal.component.scss'
})
export class MetricaModalComponent implements OnInit, OnDestroy {

  @Input() metrica!: MetricaEstadistica;
  @Input() desglose: GrupoEstadistica[] = [];
  @Input() detalles: DetalleEstadistica[] = [];
  @Input() desde?: string;
  @Input() hasta?: string;
  @Input() contexto: 'personal' | 'empresa' = 'personal';
  @Output() cerrar = new EventEmitter<void>();

  @ViewChild('panel', { static: true }) panel?: ElementRef<HTMLElement>;

  readonly activo = signal<number | null>(null);
  readonly grupoActivo = signal<string | null>(null);

  private overflowPrevio = '';
  private focoPrevio: HTMLElement | null = null;

  readonly puntos = computed<PuntoDia[]>(() => {
    const serie = this.metrica?.serieDiaria ?? [];
    return serie.map((punto, indice) => ({
      ...punto,
      indice,
      fecha: this.etiquetaFecha(indice, punto.etiqueta)
    }));
  });

  readonly maximo = computed(() => this.puntos().reduce((max, punto) => Math.max(max, punto.valor), 0));

  readonly primeraFecha = computed(() => this.puntos()[0]?.fecha ?? '');

  readonly ultimaFecha = computed(() => {
    const lista = this.puntos();
    return lista.length ? lista[lista.length - 1].fecha : '';
  });

  readonly barras = computed<BarraDia[]>(() => {
    const max = this.maximo();
    return this.puntos().map((punto) => ({
      ...punto,
      altura: max <= 0 || punto.valor <= 0 ? 0 : Math.max(8, Math.round((punto.valor / max) * 100))
    }));
  });

  readonly total = computed(() => this.puntos().reduce((suma, punto) => suma + punto.valor, 0));

  readonly promedioTexto = computed(() => {
    const dias = this.puntos().length;
    if (!dias) return '0';
    return (this.total() / dias).toLocaleString('es-CO', { maximumFractionDigits: 1 });
  });

  readonly pico = computed<PicoDia | null>(() => {
    let mejor: PicoDia | null = null;
    for (const punto of this.puntos()) {
      if (punto.valor > 0 && (!mejor || punto.valor > mejor.valor)) {
        mejor = { indice: punto.indice, fecha: punto.fecha, valor: punto.valor };
      }
    }
    return mejor;
  });

  readonly diasConActividad = computed(() => this.puntos().filter((punto) => punto.valor > 0).length);

  readonly diaActivo = computed<BarraDia | null>(() => {
    const lista = this.barras();
    if (!lista.length) return null;
    const indice = this.activo() ?? this.pico()?.indice ?? lista.length - 1;
    return lista[indice] ?? null;
  });

  readonly diasResumen = computed<DiaResumen[]>(() => {
    const max = this.maximo();
    if (max <= 0) return [];
    return this.puntos()
      .filter((punto) => punto.valor > 0)
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 6)
      .map((punto) => ({
        indice: punto.indice,
        fecha: punto.fecha,
        valor: punto.valor,
        porcentaje: Math.max(10, Math.round((punto.valor / max) * 100))
      }));
  });

  readonly descripcion = computed(() =>
    DESCRIPCIONES[this.metrica?.clave]
    ?? 'Actividad registrada de esta métrica en el periodo seleccionado.'
  );

  readonly periodo = computed(() => {
    const inicio = this.formatearFecha(this.desde, true);
    const fin = this.formatearFecha(this.hasta, true);
    if (inicio && fin) return `${inicio} – ${fin}`;
    return inicio || fin || '';
  });

  readonly etiquetaResultados = computed(() =>
    this.detalles.length ? 'Detalles' : 'Días con más actividad'
  );

  readonly ayudaResultados = computed(() =>
    this.detalles.length
      ? 'Personas y contenido que componen esta métrica en el periodo.'
      : 'Los días que más aportaron a esta métrica en el periodo.'
  );

  readonly totalDesglose = computed(() =>
    this.desglose.reduce((suma, grupo) => suma + grupo.valor, 0)
  );

  readonly grupoSeleccionado = computed<GrupoEstadistica | null>(() => {
    const clave = this.grupoActivo();
    if (!clave) return null;
    return this.desglose.find((grupo) => grupo.clave === clave) ?? null;
  });

  readonly etiquetaFiltro = computed(() => {
    const grupo = this.grupoSeleccionado();
    if (grupo) return grupo.etiqueta;
    return this.etiquetaGrupo(this.grupoActivo() ?? '');
  });

  readonly iconoFiltro = computed(() => {
    const grupo = this.grupoSeleccionado();
    if (grupo) return grupo.icono;
    return this.iconoGrupo(this.grupoActivo() ?? '');
  });

  readonly alturaPromedio = computed(() => {
    const max = this.maximo();
    const puntos = this.puntos();
    if (max <= 0 || !puntos.length) return 0;
    const promedio = this.total() / puntos.length;
    if (promedio <= 0) return 0;
    return Math.min(100, Math.max(4, Math.round((promedio / max) * 100)));
  });

  readonly detallesFiltrados = computed<DetalleEstadistica[]>(() => {
    const grupo = this.grupoActivo();
    if (!grupo) return this.detalles;
    return this.detalles.filter((fila) => fila.clave ? fila.clave === grupo : fila.grupo === grupo);
  });

  porcentajeGrupo(grupo: GrupoEstadistica): number {
    const total = Math.max(this.totalDesglose(), this.metrica?.valor ?? 0);
    if (total <= 0 || grupo.valor <= 0) return 0;
    return Math.max(4, Math.round((grupo.valor / total) * 100));
  }

  alternarGrupo(clave: string): void {
    this.grupoActivo.update((actual) => actual === clave ? null : clave);
  }

  iconoGrupo(grupo: string): string {
    return ICONOS_GRUPO[grupo] ?? 'fa-solid fa-circle-dot';
  }

  etiquetaGrupo(grupo: string): string {
    return ETIQUETAS_GRUPO[grupo] ?? grupo;
  }

  iniciales(nombre: string | null | undefined): string {
    const texto = (nombre ?? '').trim();
    if (!texto) return '?';
    const partes = texto.split(/\s+/).filter(Boolean);
    const letras = partes.slice(0, 2).map((parte) => parte.charAt(0).toUpperCase()).join('');
    return letras || '?';
  }

  fechaDetalle(fecha: string | null | undefined): string {
    if (!fecha) return '';
    const valor = new Date(fecha);
    if (Number.isNaN(valor.getTime())) return '';
    return valor.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) + ' · '
      + valor.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }

  get variacionPositiva(): boolean {
    return this.metrica.variacion > 0;
  }

  get variacionNegativa(): boolean {
    return this.metrica.variacion < 0;
  }

  get variacionTexto(): string {
    if (!this.metrica.variacion) return 'Sin cambios';
    const signo = this.metrica.variacion > 0 ? '+' : '';
    return `${signo}${this.metrica.variacion.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`;
  }

  ngOnInit(): void {
    this.focoPrevio = document.activeElement as HTMLElement | null;
    this.overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    queueMicrotask(() => this.panel?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.overflowPrevio;
    this.focoPrevio?.focus?.();
  }

  cerrarModal(): void {
    this.cerrar.emit();
  }

  alClicFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.cerrarModal();
  }

  alEntrar(indice: number): void {
    this.activo.set(indice);
  }

  alSalir(indice: number): void {
    if (this.activo() === indice) this.activo.set(null);
  }

  @HostListener('document:keydown', ['$event'])
  alPresionarTecla(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cerrarModal();
      return;
    }
    if (evento.key !== 'Tab' || !this.panel) return;

    const enfocables = Array.from(
      this.panel.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);

    if (!enfocables.length) return;

    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    const actual = document.activeElement as HTMLElement | null;

    if (evento.shiftKey && (actual === primero || actual === this.panel.nativeElement)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && actual === ultimo) {
      evento.preventDefault();
      primero.focus();
    }
  }

  private etiquetaFecha(indice: number, respaldo: string): string {
    if (!this.desde) return respaldo;
    const base = new Date(`${this.desde}T00:00:00`);
    if (Number.isNaN(base.getTime())) return respaldo;
    const fecha = new Date(base.getFullYear(), base.getMonth(), base.getDate() + indice);
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }

  private formatearFecha(iso: string | undefined, conAnio: boolean): string {
    if (!iso) return '';
    const fecha = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleDateString('es-CO', conAnio
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'short' });
  }
}
