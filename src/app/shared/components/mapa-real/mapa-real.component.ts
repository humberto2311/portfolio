import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Inject,
  Input,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  signal,
} from '@angular/core';

import type { MarkerClusterGroup } from 'leaflet.markercluster';
import { cargarLeaflet } from '../../../core/utils/leaflet.util';

type Leaflet = typeof import('leaflet');

export interface MapaLatLng {
  lat: number;
  lng: number;
  zoom?: number;
}

@Component({
  selector: 'app-mapa-real',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './mapa-real.component.html',
  styleUrls: ['./mapa-real.component.scss'],
})
export class MapaRealComponent implements AfterViewInit, OnDestroy {
  @Input() lat = 4.5709;
  @Input() lng = -74.2973;
  @Input() zoom = 4;
  @Input() minZoom = 1;
  @Input() maxZoom = 19;
  @Input() altura = '420px';
  @Input() compacto = false;

  @ViewChild('contenedor') contenedor?: ElementRef<HTMLDivElement>;

  readonly listo = signal(false);
  readonly zoomActual = signal(4);

  private L: Leaflet | null = null;
  private mapa: import('leaflet').Map | null = null;
  private capa: import('leaflet').TileLayer | null = null;
  private marcador: import('leaflet').Marker | null = null;
  private marcadores: import('leaflet').Marker[] = [];
  private cluster: MarkerClusterGroup | null = null;
  private ClusterGroupCtor: typeof MarkerClusterGroup | null = null;

  constructor(@Inject(PLATFORM_ID) private plataforma: object) {}

  async ngAfterViewInit(): Promise<void> {
    if (!isPlatformBrowser(this.plataforma)) return;
    if (!this.contenedor?.nativeElement) return;

    const [L, { MarkerClusterGroup: ClusterGroup }] = await Promise.all([
      cargarLeaflet(),
      import('leaflet.markercluster'),
    ]);
    this.L = L;
    this.ClusterGroupCtor = ClusterGroup;

    this.mapa = L.map(this.contenedor.nativeElement, {
      center: [this.lat, this.lng],
      zoom: this.zoom,
      minZoom: this.minZoom,
      maxZoom: this.maxZoom,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: !this.compacto,
      doubleClickZoom: !this.compacto,
      dragging: !this.compacto,
      worldCopyJump: true,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
    });

    this.capa = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      minZoom: 1,
      noWrap: false,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.mapa);

    this.mapa.on('zoomend', () => this.zoomActual.set(this.mapa?.getZoom() ?? this.zoom));

    setTimeout(() => {
      this.mapa?.invalidateSize();
      this.zoomActual.set(this.mapa?.getZoom() ?? this.zoom);
    }, 120);

    this.listo.set(true);
  }

  ngOnDestroy(): void {
    this.mapa?.remove();
    this.mapa = null;
    this.capa = null;
    this.marcador = null;
    this.cluster = null;
    this.ClusterGroupCtor = null;
  }

  get mapaActivo(): import('leaflet').Map | null {
    return this.mapa;
  }

  acercar(): void {
    this.mapa?.zoomIn(1);
  }

  alejar(): void {
    this.mapa?.zoomOut(1);
  }

  verTodoElMundo(): void {
    this.mapa?.setView([20, 0], 2, { animate: true });
  }

  centrarPais(): void {
    this.mapa?.flyTo([this.lat, this.lng], this.zoom, { duration: 1 });
    if (this.marcador && this.mapa) {
      this.mapa.removeLayer(this.marcador);
      this.marcador = null;
    }
  }

  /** Vuela a un punto. No marca nada: el marcador lo pone quien llama, con su tono. */
  irA(lat: number, lng: number, zoom = 12): void {
    this.mapa?.flyTo([lat, lng], zoom, { duration: 1.1 });
  }

  marcar(lat: number, lng: number, texto?: string, tono: 'personal' | 'empresarial' | 'local' | 'empleo' | 'amigo' = 'empleo'): void {
    if (!this.mapa) return;

    const icono = this.icono(tono);

    if (!this.marcador) {
      this.marcador = this.L!.marker([lat, lng], {
        icon: icono ?? undefined,
        keyboard: true,
        title: this.textoPlano(texto ?? tono),
      });
      this.marcador.addTo(this.mapa);
    } else {
      this.marcador.setLatLng([lat, lng]);
      if (icono) {
        this.marcador.setIcon(icono);
      }
    }

    const elemento = this.marcador.getElement();
    if (elemento) elemento.setAttribute('title', this.textoPlano(texto ?? tono));

    if (texto) {
      this.marcador.bindTooltip(texto, {
        direction: 'top',
        offset: [0, -12],
        opacity: 1,
        className: 'tooltip-mapa',
        permanent: false,
        sticky: false,
      });
      this.marcador.openTooltip();
    }
  }

  marcarVarios(
    puntos: { lat: number; lng: number; texto: string; tono?: 'personal' | 'empresarial' | 'local' | 'empleo' | 'amigo' }[],
  ): void {
    if (!this.mapa || !this.L) return;

    this.limpiarMarcadores();
    this.prepararCluster();

    for (const punto of puntos) {
      const icono = this.icono(punto.tono ?? 'empleo');

      const marcador = this.L.marker([punto.lat, punto.lng], {
        icon: icono ?? undefined,
        keyboard: true,
        title: this.textoPlano(punto.texto),
      });

      marcador.bindTooltip(punto.texto, {
        direction: 'top',
        offset: [0, -12],
        opacity: 1,
        className: 'tooltip-mapa',
      });

      if (this.cluster) {
        this.cluster.addLayer(marcador);
      } else {
        marcador.addTo(this.mapa);
      }

      this.marcadores.push(marcador);
    }
  }

  limpiarMarcadores(): void {
    if (!this.mapa) return;

    this.cluster?.clearLayers();
    this.marcadores.forEach((marcador) => this.mapa?.removeLayer(marcador));
    this.marcadores = [];

    if (this.marcador) {
      this.mapa.removeLayer(this.marcador);
      this.marcador = null;
    }
  }

  ajustarVista(): void {
    this.mapa?.invalidateSize();
  }

  ajustar(puntos: { lat: number; lng: number }[]): void {
    if (!this.mapa || !this.L || !puntos.length) return;

    if (puntos.length === 1) {
      this.mapa.setView([puntos[0].lat, puntos[0].lng], 15, { animate: true });
      return;
    }

    const limites = this.L.latLngBounds(puntos.map((punto) => [punto.lat, punto.lng] as [number, number]));
    this.mapa.fitBounds(limites, { padding: [40, 40], maxZoom: 14 });
  }

  private prepararCluster(): void {
    if (!this.mapa || !this.L || this.cluster || !this.ClusterGroupCtor) return;

    const ClusterGroup = this.ClusterGroupCtor;

    this.cluster = new ClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 48,
      spiderfyOnMaxZoom: true,
      disableClusteringAtZoom: 15,
      iconCreateFunction: (grupo) => {
        const n = grupo.getChildCount();
        const d = Math.min(56, 28 + Math.round(Math.sqrt(n) * 6));
        return this.L!.divIcon({
          className: 'cluster-mapa-wrap',
          html: `<span class="cluster-mapa" style="--d:${d}px">${n}</span>`,
          iconSize: [d, d],
          iconAnchor: [d / 2, d / 2],
        });
      },
    });

    this.mapa.addLayer(this.cluster as unknown as import('leaflet').Layer);
  }

  private textoPlano(html: string): string {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  private icono(tono: 'personal' | 'empresarial' | 'local' | 'empleo' | 'amigo' = 'empleo'): import('leaflet').DivIcon | null {
    if (!this.L) return null;

    const iconos: Record<string, string> = {
      personal: 'fa-user',
      empresarial: 'fa-building',
      local: 'fa-store',
      empleo: 'fa-briefcase',
      amigo: 'fa-user-group',
    };

    return this.L.divIcon({
      className: `pin-mapa pin-mapa--${tono}`,
      html: `<span class="pin-mapa__punto"><i class="fa-solid ${iconos[tono]}"></i></span>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
  }
}
