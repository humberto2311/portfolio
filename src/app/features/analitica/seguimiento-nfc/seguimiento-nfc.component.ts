import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AnaliticaService } from '../../../core/services/analitica.service';
import { EstadoSeguimiento, FilaSeguimiento, HojaExportacion } from '../../../core/models/analitica.model';

const ESTADOS: { valor: EstadoSeguimiento; etiqueta: string; icono: string }[] = [
  { valor: 'nuevo', etiqueta: 'Nuevo', icono: 'fa-solid fa-sparkles' },
  { valor: 'seguir', etiqueta: 'Seguir', icono: 'fa-solid fa-user-plus' },
  { valor: 'llamar_despues', etiqueta: 'Llamar después', icono: 'fa-solid fa-phone' },
  { valor: 'escribir_correo', etiqueta: 'Enviar correo', icono: 'fa-solid fa-envelope' },
  { valor: 'reunion', etiqueta: 'Agendar reunión', icono: 'fa-solid fa-calendar-plus' },
  { valor: 'en_espera', etiqueta: 'En espera', icono: 'fa-solid fa-hourglass-half' },
  { valor: 'contactado', etiqueta: 'Ya contactado', icono: 'fa-solid fa-check' },
  { valor: 'descartado', etiqueta: 'Descartar', icono: 'fa-solid fa-xmark' }
];

const ORIGENES: Record<string, string> = {
  EMISION: 'Emisión NFC',
  ETIQUETA: 'Etiqueta NFC',
  NAVEGADOR: 'Navegador',
  QR: 'Código QR'
};

@Component({
  selector: 'app-seguimiento-nfc',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './seguimiento-nfc.component.html',
  styleUrl: './seguimiento-nfc.component.scss'
})
export class SeguimientoNfcComponent implements OnInit {

  private analitica = inject(AnaliticaService);

  @Input() desde?: string;
  @Input() hasta?: string;

  readonly filas = signal<FilaSeguimiento[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly guardando = signal<string | null>(null);
  readonly filtroEstado = signal<EstadoSeguimiento | 'todos'>('todos');
  readonly exportando = signal(false);
  readonly exportado = signal<HojaExportacion | null>(null);

  readonly estados = ESTADOS;

  readonly conteos = computed<Record<string, number>>(() => {
    const mapa: Record<string, number> = { todos: this.filas().length };
    for (const estado of ESTADOS) mapa[estado.valor] = 0;
    for (const fila of this.filas()) {
      mapa[fila.estado] = (mapa[fila.estado] ?? 0) + 1;
    }
    return mapa;
  });

  readonly filtradas = computed(() => {
    const filtro = this.filtroEstado();
    return filtro === 'todos' ? this.filas() : this.filas().filter((fila) => fila.estado === filtro);
  });

  ngOnInit(): void {
    this.recargar();
  }

  recargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.analitica.seguimiento().subscribe({
      next: (respuesta) => {
        this.filas.set(respuesta.filas ?? []);
        this.cargando.set(false);
      },
      error: () => {
        this.filas.set([]);
        this.cargando.set(false);
        this.error.set('No pudimos cargar tus contactos NFC.');
      }
    });
  }

  filtrar(estado: EstadoSeguimiento | 'todos'): void {
    this.filtroEstado.set(estado);
  }

  cambiarEstado(fila: FilaSeguimiento, estado: EstadoSeguimiento): void {
    if (fila.estado === estado && this.guardando() === null) return;
    this.guardando.set(fila.contactoId);
    this.analitica.guardarSeguimiento(fila.contactoId, estado, fila.nota, fila.recordarEn).subscribe({
      next: (actualizada) => {
        this.reemplazar(fila.contactoId, actualizada);
        this.guardando.set(null);
      },
      error: () => {
        this.guardando.set(null);
        this.error.set('No se pudo guardar el estado de ese contacto.');
      }
    });
  }

  guardarNota(fila: FilaSeguimiento, nota: string): void {
    this.guardando.set(fila.contactoId);
    this.analitica.guardarSeguimiento(fila.contactoId, fila.estado, nota, fila.recordarEn).subscribe({
      next: (actualizada) => {
        this.reemplazar(fila.contactoId, actualizada);
        this.guardando.set(null);
      },
      error: () => {
        this.guardando.set(null);
        this.error.set('No se pudo guardar la nota.');
      }
    });
  }

  guardarRecordatorio(fila: FilaSeguimiento, fecha: string): void {
    this.guardando.set(fila.contactoId);
    this.analitica.guardarSeguimiento(fila.contactoId, fila.estado, fila.nota, fecha || null).subscribe({
      next: (actualizada) => {
        this.reemplazar(fila.contactoId, actualizada);
        this.guardando.set(null);
      },
      error: () => {
        this.guardando.set(null);
        this.error.set('No se pudo guardar el recordatorio.');
      }
    });
  }

  exportar(): void {
    this.exportando.set(true);
    this.analitica.exportarContactos(null, this.desde || undefined, this.hasta || undefined).subscribe({
      next: (hoja) => {
        this.exportado.set(hoja);
        this.exportando.set(false);
      },
      error: () => {
        this.exportando.set(false);
        this.error.set('No se pudo preparar la exportación.');
      }
    });
  }

  descargarCsv(): void {
    const hoja = this.exportado();
    if (!hoja) return;

    const filas = [hoja.encabezados, ...hoja.filas].map((fila) =>
      fila.map((celda) => `"${String(celda ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const blob = new Blob([filas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${hoja.titulo.toLowerCase().replace(/\s+/g, '-')}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  etiquetaEstado(estado: string): string {
    return ESTADOS.find((e) => e.valor === estado)?.etiqueta ?? estado;
  }

  iconoEstado(estado: string): string {
    return ESTADOS.find((e) => e.valor === estado)?.icono ?? 'fa-solid fa-circle';
  }

  origenTexto(origen: string | null | undefined): string {
    if (!origen) return 'Sin registro de origen';
    return ORIGENES[origen.toUpperCase()] ?? origen;
  }

  enlaceCorto(enlace: string | null | undefined): string {
    if (!enlace) return '';
    const limpio = enlace.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    return limpio.length > 42 ? `${limpio.slice(0, 41)}…` : limpio;
  }

  fecha(iso: string | null | undefined): string {
    if (!iso) return 'Sin fecha';
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return 'Sin fecha';
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  fechaCorta(iso: string | null | undefined): string {
    return iso ? iso.slice(0, 10) : '';
  }

  iniciales(nombre: string | null | undefined): string {
    const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return '?';
    return partes.length === 1
      ? partes[0].slice(0, 2).toUpperCase()
      : (partes[0][0] + partes[1][0]).toUpperCase();
  }

  private reemplazar(contactoId: string, actualizada: FilaSeguimiento): void {
    this.filas.update((lista) =>
      lista.map((item) => item.contactoId === contactoId
        ? { ...item, ...actualizada }
        : item)
    );
  }
}
