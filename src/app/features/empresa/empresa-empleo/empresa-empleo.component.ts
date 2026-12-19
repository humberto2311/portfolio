import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Postulacion, VacanteEmpresa } from '../../../core/models/empleo.model';
import { ConfirmationModalService } from '../../../core/services/confirmation-modal.service';
import { EmpleoService } from '../../../core/services/empleo.service';
import { EmpresaService } from '../../../core/services/empresa.service';
import { ToastService } from '../../../core/services/toast.service';
import { SelectorPanelComponent } from '../../../shared/components/selector-panel/selector-panel.component';
import { TalentoComponent } from '../../talento/talento.component';

@Component({
  selector: 'app-empresa-empleo',
  standalone: true,
  imports: [FormsModule, RouterLink, SelectorPanelComponent, TalentoComponent],
  templateUrl: './empresa-empleo.component.html',
  styleUrls: ['./empresa-empleo.component.scss'],
})
export class EmpresaEmpleoComponent implements OnInit {
  readonly empresas = inject(EmpresaService);
  private empleo = inject(EmpleoService);
  private toast = inject(ToastService);
  private confirmacion = inject(ConfirmationModalService);

  readonly empresaActiva = this.empresas.empresaActual;
  readonly cargando = signal(true);
  readonly vacantes = signal<VacanteEmpresa[]>([]);
  readonly publicando = signal(false);
  readonly cerrando = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly postulacionesAbiertas = signal<{ vacanteId: string; items: Postulacion[] } | null>(null);
  readonly cargandoPostulaciones = signal<string | null>(null);

  readonly cargo = signal('');
  readonly descripcion = signal('');
  readonly ubicacion = signal('');
  readonly modalidad = signal('');
  readonly salario = signal('');
  readonly enlace = signal('');

  readonly modalidades = ['Presencial', 'Híbrido', 'Remoto'];
  readonly descripcionMax = 4000;
  readonly creando = signal(false);

  readonly puedeEditar = computed(() => {
    const acceso = this.empresas.acceso();
    if (acceso) return acceso.publica === true;
    const rol = this.empresaActiva()?.rolPropio ?? null;
    return rol === 'ADMIN' || rol === 'EDITOR';
  });

  readonly rolActual = computed(() => {
    return this.empresas.acceso()?.rolEtiqueta
      ?? this.empresaActiva()?.rolEtiqueta
      ?? 'Miembro';
  });

  ngOnInit(): void {
    const activa = this.empresas.activaId();
    if (!activa) {
      this.cargando.set(false);
      return;
    }
    this.cargar(activa);
  }

  private cargar(empresaId: string): void {
    this.cargando.set(true);
    this.empresas.cargarPanel(empresaId).subscribe();
    this.empleo.vacantesEmpresa(empresaId).subscribe((lista) => {
      this.vacantes.set(lista);
      this.cargando.set(false);
    });
  }

  abrirCreacion(): void {
    if (!this.puedeEditar()) return;
    this.formError.set(null);
    this.creando.set(true);
  }

  cancelarCreacion(): void {
    if (this.publicando()) return;
    this.formError.set(null);
    this.creando.set(false);
  }

  elegirModalidad(valor: string): void {
    this.modalidad.update((actual) => (actual === valor ? '' : valor));
  }

  publicar(): void {
    const empresaId = this.empresaActiva()?.id;
    if (!empresaId || this.publicando() || !this.puedeEditar()) return;

    const cargo = this.cargo().trim();
    if (!cargo) {
      this.formError.set('Escribe el cargo de la vacante.');
      return;
    }

    const enlace = this.limpiar(this.enlace());
    if (enlace && !this.urlSegura(enlace)) {
      this.formError.set('El enlace debe empezar por http:// o https://');
      return;
    }

    this.publicando.set(true);
    this.formError.set(null);

    this.empleo.crearVacanteEmpresa(empresaId, {
      cargo,
      descripcion: this.limpiar(this.descripcion()),
      ubicacion: this.limpiar(this.ubicacion()),
      modalidad: this.limpiar(this.modalidad()),
      salario: this.limpiar(this.salario()),
      enlace,
    }).subscribe({
      next: (vacante) => {
        this.publicando.set(false);
        this.vacantes.update((lista) => [vacante, ...lista]);
        this.cargo.set('');
        this.descripcion.set('');
        this.ubicacion.set('');
        this.modalidad.set('');
        this.salario.set('');
        this.enlace.set('');
        this.creando.set(false);
        this.toast.show('Vacante publicada.');
      },
      error: (err) => {
        this.publicando.set(false);
        this.formError.set(err?.error?.error ?? 'No se pudo publicar la vacante.');
      },
    });
  }

  async cerrar(vacante: VacanteEmpresa): Promise<void> {
    const empresaId = this.empresaActiva()?.id;
    if (!empresaId || this.cerrando()) return;

    const confirmado = await this.confirmacion.confirm({
      title: 'Cerrar vacante',
      message: `¿Cerrar la vacante "${vacante.cargo}"? Dejará de aparecer en la bolsa de empleo.`,
      confirmText: 'Cerrar vacante',
      cancelText: 'Cancelar',
      type: 'warning',
      icon: 'fa-solid fa-briefcase',
    });
    if (!confirmado) return;

    this.cerrando.set(vacante.id);
    this.empleo.cerrarVacanteEmpresa(empresaId, vacante.id).subscribe({
      next: () => {
        this.cerrando.set(null);
        this.vacantes.update((lista) => lista.filter((item) => item.id !== vacante.id));
        this.toast.show('Vacante cerrada.');
      },
      error: (err) => {
        this.cerrando.set(null);
        this.toast.show(err?.error?.error ?? 'No se pudo cerrar la vacante.');
      },
    });
  }

  verPostulantes(vacante: VacanteEmpresa): void {
    const empresaId = this.empresaActiva()?.id;
    if (!empresaId || this.cargandoPostulaciones()) return;

    if (this.postulacionesAbiertas()?.vacanteId === vacante.id) {
      this.postulacionesAbiertas.set(null);
      return;
    }

    this.cargandoPostulaciones.set(vacante.id);
    this.empleo.postulacionesVacante(empresaId, vacante.id).subscribe({
      next: (items) => {
        this.cargandoPostulaciones.set(null);
        this.postulacionesAbiertas.set({ vacanteId: vacante.id, items });
      },
      error: (err) => {
        this.cargandoPostulaciones.set(null);
        this.toast.show(err?.error?.error ?? 'No se pudieron cargar los postulantes.');
      },
    });
  }

  urlSegura(valor: string | null | undefined): string | null {
    const url = (valor ?? '').trim();
    return /^https?:\/\//i.test(url) ? url : null;
  }

  iniciales(nombre: string | null | undefined): string {
    const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return 'EM';
    return partes.length === 1
      ? partes[0].slice(0, 2).toUpperCase()
      : (partes[0][0] + partes[1][0]).toUpperCase();
  }

  fecha(valor: string | null | undefined): string {
    if (!valor) return '';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private limpiar(valor: string): string | null {
    const texto = valor.trim();
    return texto ? texto : null;
  }
}
