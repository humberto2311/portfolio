import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EmpleoService } from '../../../core/services/empleo.service';
import { BusquedaEmpleo } from '../../../core/models/empleo.model';

@Component({
  selector: 'app-buscar-empleo',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './buscar-empleo.component.html',
  styleUrl: './buscar-empleo.component.scss'
})
export class BuscarEmpleoComponent implements OnInit {

  private empleo = inject(EmpleoService);

  readonly busquedas = signal<BusquedaEmpleo[]>([]);
  readonly cargando = signal(true);

  readonly ultima = computed(() => this.busquedas()[0] ?? null);
  readonly totalVacantes = computed(() =>
    this.busquedas().reduce((total, item) => total + (item.vacantes ?? 0), 0)
  );
  readonly mejorCercania = computed(() =>
    this.busquedas().reduce((mejor, item) => Math.max(mejor, item.mejorPuntaje ?? 0), 0)
  );

  ngOnInit(): void {
    this.empleo.historial().subscribe({
      next: (lista) => {
        this.busquedas.set(lista ?? []);
        this.cargando.set(false);
      },
      error: () => {
        this.busquedas.set([]);
        this.cargando.set(false);
      }
    });
  }

  filtros(item: BusquedaEmpleo): string[] {
    return [item.ciudad, item.modalidad].filter((valor): valor is string => !!valor);
  }

  fecha(iso: string | null | undefined): string {
    if (!iso) return '';
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
