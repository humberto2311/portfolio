import { Component, HostListener, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CATEGORIAS_OCULTAS, NotificacionesService } from '../../core/services/notificaciones.service';
import { FUNCIONES } from '../../core/config/funciones';
import { NotificacionItemComponent } from '../../shared/components/notificacion-item/notificacion-item.component';
import { PreferenciaCategoriaDto } from '../../core/models/notificacion.model';

interface CategoriaVm {
  categoria: string;
  etiqueta: string;
  descripcion: string;
  inApp: boolean;
  push: boolean;
}

const CATEGORIAS: Array<{ categoria: string; etiqueta: string; descripcion: string }> = [
  { categoria: 'SOCIAL', etiqueta: 'Social', descripcion: 'Reacciones, comentarios, seguimientos y compartidos' },
  { categoria: 'RED', etiqueta: 'Red y NFC', descripcion: 'Nuevos seguidores y toques de tu tarjeta NFC' },
  { categoria: 'PROYECTOS', etiqueta: 'Proyectos', descripcion: 'Actualizaciones de proyectos que sigues' },
  { categoria: 'EMPLEO', etiqueta: 'Empleo', descripcion: 'Vacantes nuevas compatibles con tu hoja de vida' },
  { categoria: 'RESUMEN', etiqueta: 'Resumen de 30 días', descripcion: 'Estadísticas periódicas de tu actividad' },
  { categoria: 'SEGURIDAD', etiqueta: 'Seguridad', descripcion: 'Inicios de sesión y cambios sensibles' },
  { categoria: 'SISTEMA', etiqueta: 'Sistema', descripcion: 'Avisos del funcionamiento de tu cuenta' },
];

@Component({
  selector: 'app-notificaciones-page',
  standalone: true,
  imports: [CommonModule, FormsModule, NotificacionItemComponent],
  templateUrl: './notificaciones-page.component.html',
  styleUrls: ['./notificaciones-page.component.scss'],
})
export class NotificacionesPageComponent implements OnInit, OnDestroy {
  readonly svc = inject(NotificacionesService);
  readonly funciones = FUNCIONES;
  private route = inject(ActivatedRoute);

  readonly pestana = signal<'todas' | 'no-leidas' | 'preferencias'>('todas');
  readonly categoriaFiltro = signal('TODAS');
  readonly enLinea = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly filtrosCategoria = [
    { clave: 'TODAS', etiqueta: 'Todas' },
    { clave: 'SOCIAL', etiqueta: 'Social' },
    { clave: 'RED', etiqueta: 'Red y NFC' },
    { clave: 'PROYECTOS', etiqueta: 'Proyectos' },
    { clave: 'EMPLEO', etiqueta: 'Empleo' },
    { clave: 'RESUMEN', etiqueta: 'Resumen' },
    { clave: 'SEGURIDAD', etiqueta: 'Seguridad' },
    { clave: 'SISTEMA', etiqueta: 'Sistema' },
  ].filter((f) => !CATEGORIAS_OCULTAS.has(f.clave));
  readonly categorias = signal<CategoriaVm[]>([]);
  readonly categoriasVisibles = computed(() => this.categorias().filter((c) => !CATEGORIAS_OCULTAS.has(c.categoria)));
  readonly guardandoPrefs = signal(false);
  readonly prefsGuardadas = signal(false);

  inAppActivo = true;
  pushActivo = true;
  emailActivo = false;
  resumen30DiasActivo = true;
  resumenEmailActivo = false;
  vistaPreviaPush = false;
  quietInicio = '21:00';
  quietFin = '08:00';

  readonly lista = computed(() => {
    const filtro = this.categoriaFiltro();
    return this.svc.generales().filter(
      (n) => n.tipo !== 'RESUMEN_30_DIAS' && this.svc.esVisibleEnContexto(n) && (filtro === 'TODAS' || n.categoria === filtro)
    );
  });

  @HostListener('window:online')
  onOnline(): void {
    this.enLinea.set(true);
    this.svc.cargarGenerales(true, this.pestana() === 'no-leidas');
  }

  @HostListener('window:offline')
  onOffline(): void {
    this.enLinea.set(false);
  }

  private intervalo?: ReturnType<typeof setInterval>;

  constructor() {
    effect(() => {
      const p = this.svc.preferencias();
      if (p) this.aplicarPreferencias(p);
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    const tab = this.route.snapshot.queryParamMap.get('tab');
    if (tab === 'preferencias' || tab === 'no-leidas' || tab === 'todas') this.pestana.set(tab);
    this.svc.iniciarEnVivo();
    this.svc.cargarGenerales(true, false);
    this.svc.cargarResumen30();
    this.svc.cargarContador();
    this.cargarPreferencias();
    this.intervalo = setInterval(() => this.svc.cargarContador(), 60_000);
  }

  ngOnDestroy(): void {
    if (this.intervalo) clearInterval(this.intervalo);
  }

  cambiarPestana(p: 'todas' | 'no-leidas' | 'preferencias'): void {
    this.pestana.set(p);
    if (p === 'todas') this.svc.cargarGenerales(true, false);
    if (p === 'no-leidas') this.svc.cargarGenerales(true, true);
  }

  cargarMas(): void {
    this.svc.cargarGenerales(false, this.pestana() === 'no-leidas');
  }

  marcarTodas(): void {
    this.svc.marcarTodasLeidas();
  }

  cargarPreferencias(): void {
    this.svc.cargarPreferencias();
  }

  private aplicarPreferencias(p: any): void {
    this.inAppActivo = p.inAppActivo ?? true;
    this.pushActivo = p.pushActivo ?? true;
    this.emailActivo = p.emailActivo ?? false;
    this.resumen30DiasActivo = p.resumen30DiasActivo ?? true;
    this.resumenEmailActivo = p.resumenEmailActivo ?? false;
    this.vistaPreviaPush = p.vistaPreviaPush ?? false;
    this.quietInicio = p.quietInicio ?? '21:00';
    this.quietFin = p.quietFin ?? '08:00';
    const existentes: PreferenciaCategoriaDto[] = Array.isArray(p.categorias) ? p.categorias : [];
    this.categorias.set(
      CATEGORIAS.map((c) => {
        const fila = existentes.find((e) => e.categoria === c.categoria);
        return {
          ...c,
          inApp: fila?.inApp ?? true,
          push: fila?.push ?? c.categoria !== 'DESCUBRIMIENTO',
        };
      })
    );
  }

  guardarPreferencias(): void {
    this.guardandoPrefs.set(true);
    this.prefsGuardadas.set(false);
    const categorias: PreferenciaCategoriaDto[] = this.categorias().map((c) => ({
      categoria: c.categoria,
      inApp: c.inApp,
      push: c.push,
    }));
    this.svc.guardarPreferencias({
      inAppActivo: this.inAppActivo,
      pushActivo: this.pushActivo,
      emailActivo: this.emailActivo,
      resumen30DiasActivo: this.resumen30DiasActivo,
      resumenEmailActivo: this.resumenEmailActivo,
      vistaPreviaPush: this.vistaPreviaPush,
      quietInicio: this.quietInicio,
      quietFin: this.quietFin,
      categorias,
    });
    setTimeout(() => {
      this.guardandoPrefs.set(false);
      this.prefsGuardadas.set(true);
    }, 400);
  }
}
