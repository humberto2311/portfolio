import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { ConfirmationModalService } from '../../core/services/confirmation-modal.service';
import { ToastService } from '../../core/services/toast.service';
import { BusquedaEmpleo, GraficoCv, PaginaVacantesRecientes, Postulacion, Vacante, VacanteExternaReciente, VacanteRed } from '../../core/models/empleo.model';
import { EmpleoService } from '../../core/services/empleo.service';
import { SelectorPanelComponent } from '../../shared/components/selector-panel/selector-panel.component';
import { EmpleoChatComponent } from './empleo-chat.component';
import { EmpleoGraficoComponent, TipoGraficoEmpleo } from './empleo-grafico.component';

export type FuenteEmpleo = 'todas' | 'externas' | 'red' | 'postulaciones';

@Component({
  selector: 'app-empleo',
  standalone: true,
  imports: [SelectorPanelComponent, CommonModule, FormsModule, EmpleoGraficoComponent, EmpleoChatComponent, RouterLink],
  templateUrl: './empleo.component.html',
  styleUrls: ['./empleo.component.scss'],
})
export class EmpleoComponent implements OnInit {
  private svc = inject(EmpleoService);
  private ruta = inject(ActivatedRoute);
  private confirmacion = inject(ConfirmationModalService);
  private toast = inject(ToastService);
  readonly auth = inject(AuthService);

  readonly termino = signal('');
  readonly ciudad = signal('');
  readonly modalidad = signal('');
  readonly fuente = signal<FuenteEmpleo>('todas');
  readonly buscando = signal(false);
  readonly cargandoGrafico = signal(true);
  readonly cargandoRed = signal(true);
  readonly cargandoRecientes = signal(true);
  readonly cargandoMasRecientes = signal(false);
  readonly recargandoVacantes = signal(false);
  readonly error = signal<string | null>(null);

  readonly grafico = signal<GraficoCv | null>(null);
  readonly busqueda = signal<BusquedaEmpleo | null>(null);
  readonly historial = signal<BusquedaEmpleo[]>([]);
  readonly detalle = signal<Vacante | null>(null);
  readonly filtroIa = signal(false);
  readonly tipoGrafico = signal<TipoGraficoEmpleo>('barras');
  readonly descartadas = signal<string[]>([]);
  readonly vacantesRed = signal<VacanteRed[]>([]);
  readonly vacantesExternas = signal<Vacante[]>([]);
  readonly postulaciones = signal<Postulacion[]>([]);
  readonly paginaRecientes = signal(0);
  readonly hayMasRecientes = signal(false);
  readonly totalRecientes = signal(0);
  readonly tamanoRecientes = 20;
  readonly jobAlertActivo = signal(false);
  readonly cargandoJobAlert = signal(true);
  readonly guardandoJobAlert = signal(false);

  readonly modalPostular = signal<Vacante | null>(null);
  readonly mensajePostulacion = signal('');
  readonly publicando = signal(false);
  readonly errorPostulacion = signal<string | null>(null);
  readonly retirandoId = signal<string | null>(null);

  readonly modalidades = ['', 'Remoto', 'Híbrido', 'Presencial'];
  readonly mensajesSugeridos = [
    'Me interesa el cargo y mi experiencia encaja con lo que buscan.',
    'Quiero aportar mi experiencia en el equipo y seguir creciendo aquí.',
    'Estoy disponible para ampliar detalles de mi hoja de vida.',
  ];

  private pendienteClave: string | null = null;

  readonly iaDisponible = computed(() => this.grafico() !== null);
  readonly usuario = computed(() => this.auth.currentUser());

  readonly externas = computed<Vacante[]>(() => {
    const descartes = new Set(this.descartadas());
    const busqueda = this.busqueda();
    const hayBusqueda = busqueda !== null;
    const lista = hayBusqueda
      ? (busqueda?.resultados ?? []).map((vacante) => ({
          ...vacante,
          origen: 'externa' as const,
          clave: this.claveBase(vacante),
        }))
      : this.vacantesExternas();
    const filtradas = lista.filter((vacante) => !descartes.has(vacante.clave ?? this.claveBase(vacante)));
    return hayBusqueda
      ? filtradas.sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0))
      : filtradas;
  });

  readonly redMapeadas = computed<Vacante[]>(() =>
    this.vacantesRed().map((vacante) =>
      this.desdeRed(vacante, this.postulaciones().find((postulacion) => postulacion.vacanteId === vacante.id))
    )
  );

  readonly redFiltradas = computed<Vacante[]>(() => {
    const descartes = new Set(this.descartadas());
    return this.redMapeadas()
      .filter((vacante) => !descartes.has(vacante.clave ?? ''))
      .filter((vacante) => this.coincide(vacante))
      .sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));
  });

  readonly postulacionesMapeadas = computed<Vacante[]>(() =>
    this.postulaciones()
      .map((postulacion) => {
        const base = this.vacantesRed().find((vacante) => vacante.id === postulacion.vacanteId);
        return {
          ...(base ? this.desdeRed(base, postulacion) : this.desdePostulacion(postulacion)),
          clave: `post:${postulacion.id}`,
          postulacionId: postulacion.id,
          estadoPostulacion: postulacion.estado,
          creadaPostulacion: postulacion.creadaEn,
          yaPostulado: true,
        } as Vacante;
      })
      .sort((a, b) => (this.timestamp(b.creadaPostulacion) - this.timestamp(a.creadaPostulacion)))
  );

  readonly vacantesListado = computed<Vacante[]>(() => {
    const fuente = this.fuente();
    if (fuente === 'externas') return this.externas();
    if (fuente === 'red') return this.redFiltradas();
    if (fuente === 'postulaciones') return this.postulacionesMapeadas();
    return [...this.redFiltradas(), ...this.externas()]
      .sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));
  });

  readonly vacantesParaGrafico = computed<Vacante[]>(() => this.vacantesListado());

  readonly totalTodas = computed(() => this.redFiltradas().length + this.externas().length);
  readonly totalExternas = computed(() => this.externas().length);
  readonly totalRed = computed(() => this.redFiltradas().length);
  readonly totalPostulaciones = computed(() => this.postulacionesMapeadas().length);
  readonly totalVisible = computed(() => this.vacantesListado().length);
  readonly mejorVisible = computed(() =>
    this.vacantesListado().reduce((maximo, vacante) => Math.max(maximo, vacante.puntaje ?? 0), 0)
  );
  readonly recomendaciones = computed(() => this.grafico()?.recomendaciones ?? []);
  readonly aniosExperiencia = computed(() => this.grafico()?.aniosExperiencia ?? 0);
  readonly puedeRecargarVacantes = computed(() =>
    !this.busqueda() && (this.fuente() === 'todas' || this.fuente() === 'externas')
  );

  ngOnInit(): void {
    this.ruta.queryParamMap.subscribe((params) => {
      const clave = params.get('vacante');
      if (clave) this.abrirPorClave(clave);
    });

    this.cargarGrafico();
    this.svc.historial().subscribe((lista) => this.historial.set(lista));
    this.cargarBolsa();
    this.cargarRecientes(0, true);
    this.cargarEstadoAlertas();
  }

  cargarGrafico(): void {
    this.cargandoGrafico.set(true);
    this.svc.grafico().subscribe({
      next: (resultado) => {
        this.cargandoGrafico.set(false);
        this.grafico.set(resultado?.grafico ?? null);
      },
      error: (err) => {
        this.cargandoGrafico.set(false);
        this.grafico.set(null);
        this.error.set(err?.error?.error ?? null);
      },
    });
  }

  cargarBolsa(): void {
    this.cargandoRed.set(true);
    this.svc.vacantesRed().subscribe({
      next: (lista) => {
        this.cargandoRed.set(false);
        this.vacantesRed.set(lista);
        this.asegurarSeleccion();
        this.resolverPendiente();
      },
      error: () => {
        this.cargandoRed.set(false);
        this.vacantesRed.set([]);
      },
    });
    this.svc.misPostulaciones().subscribe({
      next: (lista) => {
        this.postulaciones.set(lista);
        this.asegurarSeleccion();
        this.resolverPendiente();
      },
    });
  }

  cargarRecientes(pagina = 0, reemplazar = true): void {
    if (reemplazar) {
      this.cargandoRecientes.set(true);
    } else {
      this.cargandoMasRecientes.set(true);
    }

    this.svc.vacantesRecientes(pagina, this.tamanoRecientes).subscribe({
      next: (resultado) => {
        this.aplicarPaginaRecientes(resultado, pagina, reemplazar);
        this.cargandoRecientes.set(false);
        this.cargandoMasRecientes.set(false);
      },
      error: () => {
        this.cargandoRecientes.set(false);
        this.cargandoMasRecientes.set(false);
        if (reemplazar) this.vacantesExternas.set([]);
      },
    });
  }

  cargarMasRecientes(): void {
    if (this.cargandoRecientes() || this.cargandoMasRecientes() || !this.hayMasRecientes()) return;
    this.cargarRecientes(this.paginaRecientes() + 1, false);
  }

  recargarVacantes(): void {
    if (this.recargandoVacantes() || this.cargandoRecientes() || this.buscando()) return;
    this.recargandoVacantes.set(true);

    this.svc.recargarVacantesRecientes(0, this.tamanoRecientes).subscribe({
      next: (resultado) => {
        this.recargandoVacantes.set(false);
        if (resultado?.pagina) {
          this.aplicarPaginaRecientes(resultado.pagina, 0, true);
        } else {
          this.cargarRecientes(0, true);
        }
        if (!resultado?.completada) {
          this.toast.show('Ya hay una actualización de vacantes en curso. Intenta de nuevo en unos segundos.');
          return;
        }
        const nuevas = resultado.nuevas ?? 0;
        if (nuevas > 0) {
          if (this.fuente() === 'todas') this.cambiarFuente('externas');
          this.toast.show(nuevas === 1
            ? 'Se encontró 1 vacante nueva.'
            : `Se encontraron ${nuevas} vacantes nuevas.`);
        } else if ((resultado.errores ?? 0) > 0) {
          this.toast.show('No se pudieron consultar todos los portales. Intenta de nuevo.');
        } else {
          this.toast.show('No hay vacantes nuevas por ahora.');
        }
      },
      error: (err) => {
        this.recargandoVacantes.set(false);
        this.toast.show(err?.error?.error ?? err?.error?.message ?? 'No se pudo recargar las vacantes.');
      },
    });
  }

  private aplicarPaginaRecientes(
    resultado: PaginaVacantesRecientes | null | undefined,
    pagina: number,
    reemplazar: boolean
  ): void {
    const items = (resultado?.items ?? []).map((item) => this.desdeReciente(item));
    if (reemplazar) {
      this.vacantesExternas.set(items);
    } else {
      const actuales = this.vacantesExternas();
      const claves = new Set(actuales.map((vacante) => vacante.clave));
      this.vacantesExternas.set([
        ...actuales,
        ...items.filter((item) => !claves.has(item.clave)),
      ]);
    }
    this.paginaRecientes.set(resultado?.pagina ?? pagina);
    this.hayMasRecientes.set(Boolean(resultado?.hayMas));
    this.totalRecientes.set(resultado?.total ?? this.vacantesExternas().length);
    this.asegurarSeleccion();
    this.resolverPendiente();
  }

  cargarEstadoAlertas(): void {
    this.svc.jobAlertEstado().subscribe({
      next: (estado) => {
        this.jobAlertActivo.set(Boolean(estado?.enabled));
        this.cargandoJobAlert.set(false);
      },
      error: () => {
        this.cargandoJobAlert.set(false);
      },
    });
  }

  alternarJobAlert(): void {
    if (this.cargandoJobAlert() || this.guardandoJobAlert()) return;
    const nuevo = !this.jobAlertActivo();
    this.guardandoJobAlert.set(true);

    this.svc.actualizarJobAlert(nuevo).subscribe({
      next: (estado) => {
        this.jobAlertActivo.set(Boolean(estado?.enabled ?? nuevo));
        this.guardandoJobAlert.set(false);
        this.toast.show(this.jobAlertActivo()
          ? 'Alertas de empleo activadas.'
          : 'Alertas de empleo desactivadas.');
      },
      error: (err) => {
        this.guardandoJobAlert.set(false);
        this.toast.show(err?.error?.error ?? 'No se pudo actualizar la alerta de empleo.');
      },
    });
  }

  buscar(): void {
    const termino = this.termino().trim();
    if (!termino) {
      this.error.set('Escribe el cargo o la tecnología que buscas.');
      return;
    }

    this.buscando.set(true);
    this.error.set(null);

    this.svc.buscar(termino, this.ciudad().trim(), this.modalidad(), this.filtroIa()).subscribe({
      next: (resultado) => {
        this.buscando.set(false);
        this.busqueda.set(resultado);
        this.descartadas.set([]);
        if (resultado?.grafico) this.grafico.set(resultado.grafico);
        this.svc.historial().subscribe((lista) => this.historial.set(lista));
        this.asegurarSeleccion();
        this.resolverPendiente();
      },
      error: (err) => {
        this.buscando.set(false);
        this.error.set(err?.error?.error ?? err?.error?.message ?? 'No se pudo completar la búsqueda.');
      },
    });
  }

  cambiarFuente(fuente: FuenteEmpleo): void {
    this.fuente.set(fuente);
    this.pendienteClave = null;
    this.detalle.set(this.vacantesListado()[0] ?? null);
  }

  seleccionar(vacante: Vacante): void {
    this.pendienteClave = null;
    this.detalle.set(vacante);
  }

  descartar(vacante: Vacante): void {
    const clave = vacante.clave ?? this.claveBase(vacante);
    this.descartadas.update((lista) => [...new Set([...lista, clave])]);
    if (this.detalle() && this.clave(this.detalle() as Vacante) === clave) {
      this.detalle.set(this.vacantesListado()[0] ?? null);
    }
  }

  abrirExterno(vacante: Vacante): void {
    const url = this.urlSegura(vacante.enlace);
    if (url) window.open(url, '_blank', 'noopener');
  }

  abrirModalPostular(vacante: Vacante): void {
    if (!vacante.vacanteRedId || vacante.yaPostulado) return;
    this.mensajePostulacion.set('');
    this.errorPostulacion.set(null);
    this.modalPostular.set(vacante);
  }

  cerrarModalPostular(): void {
    if (this.publicando()) return;
    this.modalPostular.set(null);
    this.errorPostulacion.set(null);
  }

  usarMensaje(texto: string): void {
    this.mensajePostulacion.set(texto);
  }

  confirmarPostulacion(): void {
    const vacante = this.modalPostular();
    if (!vacante?.vacanteRedId || this.publicando()) return;

    this.publicando.set(true);
    this.errorPostulacion.set(null);

    this.svc.postular(vacante.vacanteRedId, this.mensajePostulacion().trim() || undefined).subscribe({
      next: (postulacion) => {
        this.publicando.set(false);
        this.postulaciones.update((lista) => [postulacion, ...lista.filter((item) => item.id !== postulacion.id)]);
        this.vacantesRed.update((lista) =>
          lista.map((item) => (item.id === postulacion.vacanteId ? { ...item, yaPostulado: true } : item))
        );
        this.modalPostular.set(null);
        this.mensajePostulacion.set('');
        this.toast.show(`Postulación enviada a ${postulacion.empresaNombre}`);

        if (this.fuente() === 'postulaciones') {
          this.detalle.set(
            this.postulacionesMapeadas().find((item) => item.postulacionId === postulacion.id) ??
            this.redMapeadas().find((item) => item.vacanteRedId === postulacion.vacanteId) ??
            null
          );
        } else {
          this.detalle.set(this.redMapeadas().find((item) => item.vacanteRedId === postulacion.vacanteId) ?? vacante);
        }
      },
      error: (err) => {
        this.publicando.set(false);
        this.errorPostulacion.set(err?.error?.error ?? err?.error?.message ?? 'No se pudo enviar la postulación.');
      },
    });
  }

  async retirarPostulacion(vacante: Vacante): Promise<void> {
    const postulacionId =
      vacante.postulacionId ??
      this.postulaciones().find((item) => item.vacanteId === (vacante.vacanteRedId ?? vacante.id))?.id;
    if (!postulacionId || this.retirandoId()) return;

    const confirmado = await this.confirmacion.confirm({
      title: 'Retirar postulación',
      message: `¿Retirar tu postulación a "${vacante.cargo}" de ${vacante.empresa ?? 'la empresa'}?`,
      confirmText: 'Retirar',
      cancelText: 'Cancelar',
      type: 'warning',
      icon: 'fa-solid fa-rotate-left',
    });
    if (!confirmado) return;

    const vacanteId = vacante.vacanteRedId ?? String(vacante.id ?? '');
    this.retirandoId.set(postulacionId);

    this.svc.retirarPostulacion(postulacionId).subscribe({
      next: () => {
        this.retirandoId.set(null);
        this.postulaciones.update((lista) => lista.filter((item) => item.id !== postulacionId));
        this.vacantesRed.update((lista) =>
          lista.map((item) => (item.id === vacanteId ? { ...item, yaPostulado: false } : item))
        );
        this.toast.show('Postulación retirada');
        this.detalle.set(this.vacantesListado()[0] ?? null);
      },
      error: (err) => {
        this.retirandoId.set(null);
        this.toast.show(err?.error?.error ?? 'No se pudo retirar la postulación.');
      },
    });
  }

  usarHistorial(item: BusquedaEmpleo): void {
    this.termino.set(item.termino);
    this.ciudad.set(item.ciudad ?? '');
    this.modalidad.set(item.modalidad ?? '');
    this.busqueda.set(item);
    this.descartadas.set([]);
    this.fuente.set('todas');
    this.asegurarSeleccion();
  }

  clave(vacante: Vacante): string {
    return vacante.clave ?? this.claveBase(vacante);
  }

  esSeleccionada(vacante: Vacante): boolean {
    const actual = this.detalle();
    return !!actual && this.clave(actual) === this.clave(vacante);
  }

  nivel(puntaje: number): 'alta' | 'media' | 'baja' {
    if (puntaje >= 70) return 'alta';
    if (puntaje >= 45) return 'media';
    return 'baja';
  }

  veredicto(puntaje: number): string {
    if (puntaje >= 85) return 'Postúlate: encajas muy bien';
    if (puntaje >= 70) return 'Vale la pena postularse';
    if (puntaje >= 45) return 'Cerca: refuerza lo que falta';
    if (puntaje > 0) return 'Aún lejos: suma experiencia';
    return 'Sin datos para comparar';
  }

  estadoEtiqueta(estado: string | null | undefined): string {
    if (!estado) return 'Enviada';
    if (estado === 'ENVIADA') return 'Enviada';
    return estado.charAt(0).toUpperCase() + estado.slice(1).toLowerCase();
  }

  iniciales(nombre: string | null | undefined): string {
    const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return 'NF';
    return partes.slice(0, 2).map((parte) => parte.charAt(0).toUpperCase()).join('');
  }

  urlSegura(valor: string | null | undefined): string | null {
    const url = (valor ?? '').trim();
    return /^https?:\/\//i.test(url) ? url : null;
  }

  fecha(valor: string | null | undefined): string {
    if (!valor) return '';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private desdeRed(vacante: VacanteRed, postulacion?: Postulacion): Vacante {
    const estado = postulacion?.estado ?? (vacante.yaPostulado ? 'ENVIADA' : null);
    return {
      id: vacante.id,
      clave: `red:${vacante.id}`,
      vacanteRedId: vacante.id,
      origen: 'red',
      cargo: vacante.cargo,
      empresa: vacante.empresaNombre,
      empresaSlug: vacante.empresaSlug,
      empresaLogoUrl: vacante.empresaLogoUrl,
      ubicacion: vacante.ubicacion,
      modalidad: vacante.modalidad,
      salario: vacante.salario,
      enlace: vacante.enlace,
      descripcion: vacante.descripcion,
      puntaje: vacante.puntaje ?? 0,
      nivel: vacante.nivel ?? this.nivel(vacante.puntaje ?? 0),
      origenPuntaje: vacante.origenPuntaje,
      portal: 'NFSocial',
      coincidencias: vacante.coincidencias ?? [],
      faltantes: vacante.faltantes ?? [],
      sugerencias: vacante.sugerencias ?? [],
      creadaEn: vacante.creadaEn,
      yaPostulado: Boolean(vacante.yaPostulado || postulacion),
      postulacionId: postulacion?.id ?? null,
      estadoPostulacion: estado,
      creadaPostulacion: postulacion?.creadaEn ?? null,
    };
  }

  private desdePostulacion(postulacion: Postulacion): Vacante {
    return {
      id: postulacion.vacanteId,
      vacanteRedId: postulacion.vacanteId,
      origen: 'red',
      cargo: postulacion.vacanteCargo,
      empresa: postulacion.empresaNombre,
      empresaSlug: postulacion.empresaSlug,
      empresaLogoUrl: postulacion.empresaLogoUrl,
      ubicacion: postulacion.ubicacion,
      modalidad: postulacion.modalidad,
      salario: postulacion.salario,
      descripcion: null,
      puntaje: postulacion.puntaje ?? 0,
      nivel: this.nivel(postulacion.puntaje ?? 0),
      portal: 'NFSocial',
      coincidencias: [],
      faltantes: [],
      sugerencias: [],
      yaPostulado: true,
    };
  }

  private desdeReciente(item: VacanteExternaReciente): Vacante {
    return {
      id: item.id,
      clave: `ext:${item.id}`,
      origen: 'externa',
      cargo: item.cargo,
      empresa: item.empresa,
      ubicacion: item.ubicacion,
      modalidad: item.modalidad,
      salario: item.salario,
      enlace: item.enlace,
      descripcion: item.descripcion,
      puntaje: item.puntaje ?? 0,
      nivel: item.nivel ?? this.nivel(item.puntaje ?? 0),
      origenPuntaje: item.origenPuntaje,
      portal: item.portal || item.fuente || 'Externa',
      coincidencias: item.coincidencias ?? [],
      faltantes: item.faltantes ?? [],
      sugerencias: item.sugerencias ?? [],
      creadaEn: item.creadaEn,
    };
  }

  private claveBase(vacante: Vacante): string {
    if (vacante.vacanteRedId) return `red:${vacante.vacanteRedId}`;
    return vacante.enlace ?? `${vacante.cargo}|${vacante.empresa}`;
  }

  private coincide(vacante: Vacante): boolean {
    const texto = this.termino().trim().toLowerCase();
    if (texto) {
      const contenido = [
        vacante.cargo,
        vacante.empresa ?? '',
        vacante.ubicacion ?? '',
        vacante.descripcion ?? '',
        (vacante.coincidencias ?? []).join(' '),
      ].join(' ').toLowerCase();
      if (!texto.split(/\s+/).every((parte) => contenido.includes(parte))) return false;
    }

    const ciudad = this.ciudad().trim().toLowerCase();
    if (ciudad) {
      const ubicacion = (vacante.ubicacion ?? '').toLowerCase();
      if (!ubicacion || !ubicacion.includes(ciudad)) return false;
    }

    const modalidad = this.modalidad().trim().toLowerCase();
    if (modalidad) {
      const valor = (vacante.modalidad ?? '').toLowerCase();
      if (!valor || (!valor.includes(modalidad) && !modalidad.includes(valor))) return false;
    }

    return true;
  }

  private asegurarSeleccion(): void {
    const actual = this.detalle();
    const lista = this.vacantesListado();
    if (actual) {
      const actualizada = lista.find((vacante) => this.clave(vacante) === this.clave(actual));
      if (actualizada) {
        if (actualizada !== actual) this.detalle.set(actualizada);
        return;
      }
    }
    if (actual && this.fuente() !== 'postulaciones' && actual.origen === 'externa') return;
    this.detalle.set(lista[0] ?? null);
  }

  private abrirPorClave(clave: string): void {
    this.pendienteClave = clave;
    this.resolverPendiente();
  }

  private resolverPendiente(): void {
    if (!this.pendienteClave) return;
    const clave = this.pendienteClave;
    const encontrada = this.vacantesListado().find(
      (vacante) =>
        this.clave(vacante) === clave ||
        vacante.enlace === clave ||
        String(vacante.id ?? '') === clave ||
        vacante.vacanteRedId === clave
    );
    if (encontrada) {
      this.detalle.set(encontrada);
      this.pendienteClave = null;
    }
  }

  private timestamp(valor: string | null | undefined): number {
    if (!valor) return 0;
    const fecha = new Date(valor).getTime();
    return Number.isNaN(fecha) ? 0 : fecha;
  }
}
