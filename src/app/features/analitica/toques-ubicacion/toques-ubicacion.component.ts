import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { UbicacionToqueEstadistica } from '../../../core/models/estadisticas.model';
import { cargarLeaflet } from '../../../core/utils/leaflet.util';

type Leaflet = typeof import('leaflet');

@Component({
  selector: 'app-toques-ubicacion',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './toques-ubicacion.component.html',
  styleUrl: './toques-ubicacion.component.scss'
})
export class ToquesUbicacionComponent implements AfterViewInit, OnChanges, OnDestroy {

  @Input() ubicaciones: UbicacionToqueEstadistica[] = [];
  @Input() conUbicacion = 0;
  @Input() totales = 0;
  @Input() desde?: string;
  @Input() hasta?: string;

  @ViewChild('mapa') mapaEl?: ElementRef<HTMLDivElement>;

  private router = inject(Router);

  readonly listo = signal(false);

  readonly maximo = computed(() =>
    (this.ubicaciones ?? []).reduce((max, punto) => Math.max(max, punto.total), 0)
  );

  readonly cantidadPuntos = computed(() => (this.ubicaciones ?? []).length);

  readonly sinUbicacion = computed(() => Math.max(0, (this.totales ?? 0) - (this.conUbicacion ?? 0)));

  readonly destacadas = computed(() => {
    const max = this.maximo();
    return (this.ubicaciones ?? []).slice(0, 7).map((punto, indice) => ({
      indice,
      total: punto.total,
      coords: `${punto.latitud.toFixed(4)}, ${punto.longitud.toFixed(4)}`,
      porcentaje: max > 0 ? Math.max(8, Math.round((punto.total / max) * 100)) : 0
    }));
  });

  readonly restantes = computed(() => Math.max(0, this.cantidadPuntos() - this.destacadas().length));

  private L: Leaflet | null = null;
  private mapa: import('leaflet').Map | null = null;
  private capa: import('leaflet').TileLayer | null = null;
  private marcadores: import('leaflet').Marker[] = [];

  constructor(@Inject(PLATFORM_ID) private plataforma: object) {}

  async ngAfterViewInit(): Promise<void> {
    if (!isPlatformBrowser(this.plataforma) || !this.mapaEl?.nativeElement) return;

    this.L = await cargarLeaflet();
    const L = this.L;

    this.mapa = L.map(this.mapaEl.nativeElement, {
      center: [4.5709, -74.2973],
      zoom: 4,
      minZoom: 2,
      maxZoom: 17,
      zoomControl: true,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      worldCopyJump: true
    });

    this.capa = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(this.mapa);

    this.mapa.on('click', () => this.abrirMapaConexiones());

    this.listo.set(true);
    setTimeout(() => {
      this.mapa?.invalidateSize();
      this.pintar();
    }, 120);
  }

  ngOnChanges(): void {
    if (!this.listo()) return;
    setTimeout(() => {
      this.mapa?.invalidateSize();
      this.pintar();
    }, 60);
  }

  ngOnDestroy(): void {
    this.mapa?.remove();
    this.mapa = null;
    this.capa = null;
    this.marcadores = [];
  }

  abrirMapaConexiones(): void {
    const queryParams: Record<string, string> = {};
    if (this.desde) queryParams['desde'] = this.desde;
    if (this.hasta) queryParams['hasta'] = this.hasta;
    this.router.navigate(['/app/ubicacion'], { queryParams });
  }

  private pintar(): void {
    if (!this.mapa || !this.L) return;

    for (const marcador of this.marcadores) this.mapa.removeLayer(marcador);
    this.marcadores = [];

    const puntos = this.ubicaciones ?? [];
    if (!puntos.length) {
      this.mapa.setView([4.5709, -74.2973], 4);
      return;
    }

    const L = this.L;
    puntos.forEach((punto) => {
      const icono = L.divIcon({
        className: 'toque-marcador',
        html: `<span class="toque-marcador__conteo">${punto.total}</span>`
          + '<span class="toque-marcador__pin"><i class="fa-solid fa-location-dot"></i></span>',
        iconSize: [48, 54],
        iconAnchor: [24, 50],
        tooltipAnchor: [0, -46]
      });
      const marcador = L.marker([punto.latitud, punto.longitud], {
        icon: icono,
        bubblingMouseEvents: false,
        keyboard: false
      }).addTo(this.mapa!);

      marcador.bindTooltip(
        `${punto.total} ${punto.total === 1 ? 'toque' : 'toques'} · ${punto.latitud.toFixed(4)}, ${punto.longitud.toFixed(4)}`,
        { direction: 'top', offset: [0, -6], opacity: 1 }
      );
      marcador.on('click', () => this.abrirMapaConexiones());
      this.marcadores.push(marcador);
    });

    if (puntos.length === 1) {
      this.mapa.setView([puntos[0].latitud, puntos[0].longitud], 13);
    } else {
      const limites = L.latLngBounds(puntos.map((punto) => [punto.latitud, punto.longitud] as [number, number]));
      this.mapa.fitBounds(limites, { padding: [42, 42], maxZoom: 12 });
    }
  }
}
