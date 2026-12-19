import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, of, switchMap } from 'rxjs';

import { Vacante } from '../../../core/models/empleo.model';
import { EmpleoService } from '../../../core/services/empleo.service';
import { EmpresaService } from '../../../core/services/empresa.service';
import { MapaService, UbicacionEmpresa } from '../../../core/services/mapa.service';

export interface VacanteUbicada {
  vacante: Vacante;
  lat: number;
  lng: number;
  ciudad: string;
  direccion: string;
  fuente: string;
}

@Component({
  selector: 'app-empleo-mapa',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './empleo-mapa.component.html',
  styleUrls: ['./empleo-mapa.component.scss'],
})
export class EmpleoMapaComponent implements OnInit, OnChanges {
  private empleo = inject(EmpleoService);
  private empresas = inject(EmpresaService);
  private mapa = inject(MapaService);
  private router = inject(Router);

  @Input() embebido = false;
  @Input() ambito: 'personal' | 'empresa' = 'personal';
  @Input() empresaId: string | null = null;

  @Output() ubicar = new EventEmitter<VacanteUbicada>();
  @Output() ubicarTodas = new EventEmitter<VacanteUbicada[]>();

  readonly vacantes = signal<Vacante[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly seleccionada = signal<string | null>(null);
  readonly ubicando = signal(false);
  readonly ubicacion = signal<VacanteUbicada | null>(null);

  readonly total = computed(() => this.vacantes().length);

  readonly visibles = computed<Vacante[]>(() => {
    const texto = this.busqueda().trim().toLowerCase();

    return this.vacantes()
      .filter((vacante) =>
        texto
          ? `${vacante.cargo} ${vacante.empresa} ${vacante.ubicacion} ${vacante.portal}`
              .toLowerCase()
              .includes(texto)
          : true,
      )
      .sort((a, b) => (b.puntaje ?? 0) - (a.puntaje ?? 0));
  });

  ngOnInit(): void {
    this.cargar();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['ambito'] || changes['empresaId']) this.cargar();
  }

  cargar(): void {
    this.error.set(null);
    this.vacantes.set([]);
    this.seleccionada.set(null);
    this.ubicacion.set(null);

    if (this.ambito === 'empresa') {
      if (!this.empresaId) {
        this.cargando.set(false);
        this.error.set('Selecciona una empresa para ver sus vacantes.');
        return;
      }

      this.cargando.set(true);
      const nombreEmpresa = this.empresas.empresaActual()?.nombre ?? '';

      this.empleo.vacantesEmpresa(this.empresaId).subscribe((lista) => {
        this.cargando.set(false);

        if (!lista.length) {
          this.error.set('La empresa aún no ha publicado vacantes.');
          return;
        }

        this.vacantes.set(
          lista.map((vacante) => ({
            id: vacante.id,
            cargo: vacante.cargo,
            empresa: nombreEmpresa,
            ubicacion: vacante.ubicacion ?? '',
            modalidad: vacante.modalidad ?? undefined,
            salario: vacante.salario ?? undefined,
            enlace: vacante.enlace ?? undefined,
            descripcion: vacante.descripcion ?? undefined,
            portal: 'NFSocial',
            puntaje: 0,
            coincidencias: [],
            faltantes: [],
            sugerencias: [],
          })),
        );
      });
      return;
    }

    this.cargando.set(true);

    this.empleo
      .ultima()
      .pipe(catchError(() => of(null)))
      .subscribe((respuesta) => {
        this.cargando.set(false);

        if (!respuesta || !respuesta.resultados?.length) {
          this.error.set('Todavía no hay una búsqueda de empleo guardada.');
          return;
        }

        this.vacantes.set(respuesta.resultados);
      });
  }

  enlaceSeguro(valor: string | null | undefined): string | null {
    const url = (valor ?? '').trim();
    return /^https?:\/\//i.test(url) ? url : null;
  }

  verDiagrama(vacante: Vacante, evento: Event): void {
    evento.stopPropagation();
    if (this.ambito === 'empresa') return;
    this.router.navigate(['/app/empleo'], {
      queryParams: { vacante: vacante.enlace ?? vacante.cargo },
    });
  }

  abrirUbicacion(vacante: Vacante, evento: Event): void {
    evento.stopPropagation();
    this.seleccionada.set(vacante.enlace ?? vacante.cargo);
    this.ubicando.set(true);
    this.ubicacion.set(null);

    const ciudad = vacante.ubicacion ?? '';

    this.mapa
      .ubicacionEmpresa(vacante.empresa ?? '', ciudad)
      .pipe(
        catchError(() =>
          of({
            empresa: vacante.empresa ?? '',
            ciudad,
            lat: 0,
            lng: 0,
            direccion: '',
            fuente: 'sin-datos',
            encontrada: false,
          } as UbicacionEmpresa),
        ),
      )
      .subscribe((ubicacion) => {
        this.ubicando.set(false);

        if (!ubicacion.encontrada) {
          return;
        }

        const lugar: VacanteUbicada = {
          vacante,
          lat: ubicacion.lat,
          lng: ubicacion.lng,
          ciudad: ubicacion.ciudad || ciudad,
          direccion: ubicacion.direccion ?? '',
          fuente: ubicacion.fuente ?? '',
        };

        this.ubicacion.set(lugar);
        this.ubicar.emit(lugar);
      });
  }

  cerrarUbicacion(): void {
    this.ubicacion.set(null);
    this.seleccionada.set(null);
  }

  mostrarTodas(): void {
    this.ubicando.set(true);

    const lista = this.visibles();
    const resultado: VacanteUbicada[] = [];
    let pendientes = lista.length;

    if (!pendientes) {
      this.ubicando.set(false);
      return;
    }

    for (const vacante of lista) {
      this.mapa
        .ubicacionEmpresa(vacante.empresa ?? '', vacante.ubicacion ?? '')
        .pipe(
          switchMap((ubicacion) => of(ubicacion)),
          catchError(() => of(null)),
        )
        .subscribe((ubicacion) => {
          pendientes--;

          if (ubicacion?.encontrada) {
            resultado.push({
              vacante,
              lat: ubicacion.lat,
              lng: ubicacion.lng,
              ciudad: ubicacion.ciudad || (vacante.ubicacion ?? ''),
              direccion: ubicacion.direccion ?? '',
              fuente: ubicacion.fuente ?? '',
            });
          }

          if (pendientes === 0) {
            this.ubicando.set(false);
            this.ubicarTodas.emit(resultado);
          }
        });
    }
  }

  nivel(puntaje: number): 'alta' | 'media' | 'baja' {
    if ((puntaje ?? 0) >= 70) return 'alta';
    if ((puntaje ?? 0) >= 45) return 'media';
    return 'baja';
  }

  limpiar(): void {
    this.busqueda.set('');
    this.seleccionada.set(null);
  }
}
