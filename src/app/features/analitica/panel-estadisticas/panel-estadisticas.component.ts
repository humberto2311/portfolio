import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AmbitoEstadisticas,
  FilaTopEstadistica,
  MetricaEstadistica,
  PanelEstadisticas,
  PeriodoEstadisticas
} from '../../../core/models/estadisticas.model';
import { EstadisticasService } from '../../../core/services/estadisticas.service';
import { EmpresaService, mensajeDeError } from '../../../core/services/empresa.service';
import { TarjetaMetricaComponent } from '../tarjeta-metrica/tarjeta-metrica.component';
import { TopPublicacionesComponent } from '../top-publicaciones/top-publicaciones.component';
import { ActividadProyectosComponent } from '../actividad-proyectos/actividad-proyectos.component';
import { SeguimientoNfcComponent } from '../seguimiento-nfc/seguimiento-nfc.component';
import { BuscarEmpleoComponent } from '../buscar-empleo/buscar-empleo.component';
import { MetricaModalComponent } from '../metrica-modal/metrica-modal.component';
import { ToquesOrigenComponent } from '../toques-origen/toques-origen.component';
import { ToquesUbicacionComponent } from '../toques-ubicacion/toques-ubicacion.component';
import { EmbudoTarjetaComponent } from '../embudo-tarjeta/embudo-tarjeta.component';
import { FUNCIONES } from '../../../core/config/funciones';

@Component({
  selector: 'app-panel-estadisticas',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    TarjetaMetricaComponent,
    TopPublicacionesComponent,
    ActividadProyectosComponent,
    SeguimientoNfcComponent,
    BuscarEmpleoComponent,
    MetricaModalComponent,
    ToquesOrigenComponent,
    ToquesUbicacionComponent,
    EmbudoTarjetaComponent
  ],
  templateUrl: './panel-estadisticas.component.html',
  styleUrl: './panel-estadisticas.component.scss'
})
export class PanelEstadisticasComponent implements OnInit {

  readonly funciones = FUNCIONES;

  private estadisticasSvc = inject(EstadisticasService);
  private empresasSvc = inject(EmpresaService);
  private ruta = inject(ActivatedRoute);
  private router = inject(Router);

  readonly panel = signal<PanelEstadisticas | null>(null);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly ambito = signal<AmbitoEstadisticas>('personal');
  readonly periodo = signal<PeriodoEstadisticas>(30);
  readonly metricaAbierta = signal<MetricaEstadistica | null>(null);

  readonly periodos: { valor: PeriodoEstadisticas; etiqueta: string }[] = [
    { valor: 7, etiqueta: '7 días' },
    { valor: 30, etiqueta: '30 días' },
    { valor: 90, etiqueta: '90 días' }
  ];

  readonly empresas = computed(() => this.empresasSvc.listado());
  readonly puedeEmpresa = computed(() => this.empresas().length > 0);
  readonly empresaActiva = computed(() => this.empresasSvc.empresaActual() ?? this.empresas()[0] ?? null);
  readonly empresaId = computed(() => this.ambito() === 'empresa' ? (this.empresaActiva()?.id ?? null) : null);

  /** "Vacantes activas" solo sale con el empleo encendido. */
  readonly metricas = computed<MetricaEstadistica[]>(() =>
    (this.panel()?.metricas ?? []).filter((m) => FUNCIONES.empleo || m.clave !== 'vacantes')
  );

  readonly filasTop = computed<FilaTopEstadistica[]>(() => {
    const datos = this.panel();
    if (!datos) return [];

    const proyectos: FilaTopEstadistica[] = (datos.topProyectos ?? []).map((p) => ({
      id: String(p.id),
      tipo: 'PROYECTO' as const,
      titulo: p.nombre,
      imagenUrl: null,
      likes: p.likes,
      comentarios: p.comentarios,
      vistas: p.vistas,
      enlace: p.enlace
    }));

    const publicaciones: FilaTopEstadistica[] = (datos.topPublicaciones ?? []).map((p) => ({
      id: p.id,
      tipo: 'POST' as const,
      titulo: p.titulo,
      imagenUrl: p.imagenUrl,
      likes: p.likes,
      comentarios: p.comentarios,
      vistas: p.vistas,
      enlace: p.enlace
    }));

    return [...proyectos, ...publicaciones];
  });

  readonly sinActividad = computed(() => {
    const datos = this.panel();
    if (!datos) return true;

    const metricasEnCero = (datos.metricas ?? []).every((m) => m.valor === 0);
    return metricasEnCero
      && (datos.topPublicaciones ?? []).length === 0
      && (datos.topProyectos ?? []).length === 0;
  });

  ngOnInit(): void {
    this.leerAmbitoDeLaUrl();

    if (this.empresas().length) {
      this.ajustarAmbito();
      this.cargar();
      return;
    }

    this.empresasSvc.cargarMis().subscribe({
      next: () => {
        this.ajustarAmbito();
        this.cargar();
      },
      error: () => {
        this.ajustarAmbito();
        this.cargar();
      }
    });
  }

  cambiarAmbito(ambito: AmbitoEstadisticas): void {
    if (ambito === 'empresa' && !this.puedeEmpresa()) return;
    if (this.ambito() === ambito) return;

    this.ambito.set(ambito);
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { ambito },
      queryParamsHandling: 'merge'
    });
    this.cargar();
  }

  cambiarPeriodo(periodo: PeriodoEstadisticas): void {
    if (this.periodo() === periodo) return;
    this.periodo.set(periodo);
    this.cargar();
  }

  abrirMetrica(metrica: MetricaEstadistica): void {
    this.metricaAbierta.set(metrica);
  }

  cerrarMetrica(): void {
    this.metricaAbierta.set(null);
  }

  cargar(): void {
    if (this.ambito() === 'empresa' && !this.empresaId()) {
      this.ambito.set('personal');
    }

    this.cargando.set(true);
    this.error.set(null);
    this.metricaAbierta.set(null);

    const { desde, hasta } = this.rango();
    this.estadisticasSvc.panel(this.ambito(), this.empresaId(), desde, hasta).subscribe({
      next: (respuesta) => {
        this.panel.set(respuesta);
        this.cargando.set(false);
      },
      error: (err) => {
        this.cargando.set(false);
        this.error.set(mensajeDeError(err, 'No pudimos cargar las estadísticas. Intenta de nuevo.'));
      }
    });
  }

  private leerAmbitoDeLaUrl(): void {
    const params = this.ruta.snapshot.queryParamMap;
    const ambito = params.get('ambito');
    const modo = params.get('modo');
    const esEmpresa = ambito === 'empresa' || modo === 'empresa' || modo === 'mi-aporte';
    this.ambito.set(esEmpresa ? 'empresa' : 'personal');
  }

  private ajustarAmbito(): void {
    if (this.ambito() === 'empresa' && !this.puedeEmpresa()) {
      this.ambito.set('personal');
    }
  }

  private rango(): { desde: string; hasta: string } {
    const hoy = new Date();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    inicio.setDate(inicio.getDate() - (this.periodo() - 1));
    return { desde: this.isoLocal(inicio), hasta: this.isoLocal(hoy) };
  }

  private isoLocal(fecha: Date): string {
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
