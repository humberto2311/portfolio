import { Component, HostListener, inject, signal, PLATFORM_ID } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { ModalService } from '../../../core/services/modal.service';
import { TemaService } from '../../../core/services/tema.service';
import { LogoComponent } from '../logo/logo.component';

interface SeccionLanding {
  id: string;
  etiqueta: string;
  detalle: string;
  icono: string;
}

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, LogoComponent],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss']
})
export class NavbarComponent {
  private readonly modalSvc = inject(ModalService);
  private readonly router = inject(Router);
  private readonly plataforma = inject(PLATFORM_ID);
  readonly tema = inject(TemaService);

 
  readonly urlLanding = '/empresa/n-soft/espacio/mi-espacio';

  readonly secciones: SeccionLanding[] = [
    { id: 'capacidades', etiqueta: 'Qué hay dentro', detalle: 'Seis piezas que trabajan juntas', icono: 'fa-solid fa-circle-info' },
    { id: 'como-funciona', etiqueta: 'Cómo funciona', detalle: 'Tres pasos, cero fricción', icono: 'fa-solid fa-list-check' },
    { id: 'empresas', etiqueta: 'Para equipos', detalle: 'Tu marca y tu equipo', icono: 'fa-solid fa-building' },
    { id: 'ia', etiqueta: 'Chat + IA', detalle: 'Tu red se controla con IA', icono: 'fa-solid fa-wand-magic-sparkles' }
  ];

  readonly esInicio = signal(this.router.url === '/');
  readonly isScrolled = signal(false);
  readonly isMobileMenuOpen = signal(false);
  readonly seccionActiva = signal<string | null>(null);
  readonly progreso = signal(0);

  /**
   * Destino del botón "Volver". En las vistas de una persona (su perfil, sus proyectos, su
   * hoja de vida) regresa a ESE perfil: quien llega desde una tarjeta NFC o un CV quiere
   * seguir viendo a esa persona, no la portada de la red social.
   */
  readonly volverA = signal<{ ruta: unknown[]; etiqueta: string }>({
    ruta: ['/'],
    etiqueta: 'Volver al inicio',
  });

  private midiendo = false;

  constructor() {
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      takeUntilDestroyed()
    ).subscribe(() => {
      this.esInicio.set(this.router.url === '/');
      this.isMobileMenuOpen.set(false);
      this.actualizarVolver();
      this.medir();
    });
  }

  @HostListener('window:scroll')
  onScroll(): void {
    if (!this.hayNavegador()) {
      return;
    }
    this.isScrolled.set(window.scrollY > 16);
    if (this.midiendo) {
      return;
    }
    this.midiendo = true;
    requestAnimationFrame(() => {
      this.midiendo = false;
      this.medir();
    });
  }

  alternarTema(): void {
    this.tema.alternar();
    this.cerrarMenu();
  }

  alternarMenu(): void {
    this.isMobileMenuOpen.update((abierto) => !abierto);
  }

  cerrarMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  /**
   * Solo se ofrecen destinos que no exigen sesión: el perfil público (`/perfil/:username`),
   * que es al que apuntan los enlaces compartidos.
   */
  private actualizarVolver(): void {
    const trozos = this.router.url.split('?')[0].split('#')[0].split('/').filter(Boolean);

    const aPerfil = (username: string) => ({
      ruta: ['/perfil', username],
      etiqueta: 'Volver al perfil',
    });

    // /perfil/:username  ·  /u/:username
    if ((trozos[0] === 'perfil' || trozos[0] === 'u') && trozos[1]) {
      const username = trozos[1];
      const esUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(username);

      // La hoja de vida se comparte a veces por id: ahí no hay perfil público equivalente.
      if (trozos[0] === 'u' && esUuid) {
        this.volverA.set({ ruta: ['/'], etiqueta: 'Volver al inicio' });
        return;
      }

      this.volverA.set(aPerfil(username));
      return;
    }

    // /proyectos/:username -> vuelve al perfil de esa persona
    if (trozos[0] === 'proyectos' && trozos[1]) {
      this.volverA.set(aPerfil(trozos[1]));
      return;
    }

    this.volverA.set({ ruta: ['/'], etiqueta: 'Volver al inicio' });
  }

  abrirLogin(tab: 'login' | 'register' = 'login'): void {
    this.cerrarMenu();
    this.modalSvc.openLogin(tab);
  }

  irA(seccion: SeccionLanding): void {
    this.cerrarMenu();
    if (this.esInicio()) {
      this.desplazar(seccion.id);
      return;
    }
    this.router.navigate(['/']).then(() => this.desplazar(seccion.id));
  }

  private desplazar(id: string): void {
    if (!this.hayNavegador()) {
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private medir(): void {
    if (!this.hayNavegador()) {
      return;
    }
    const documento = document.documentElement;
    const restante = documento.scrollHeight - window.innerHeight;
    this.progreso.set(restante > 40 ? Math.min(100, Math.max(0, (window.scrollY / restante) * 100)) : 0);

    if (!this.esInicio()) {
      this.seccionActiva.set(null);
      return;
    }

    let activa: string | null = null;
    for (const seccion of this.secciones) {
      const elemento = document.getElementById(seccion.id);
      if (elemento && elemento.getBoundingClientRect().top <= 160) {
        activa = seccion.id;
      }
    }
    this.seccionActiva.set(activa);
  }

  private hayNavegador(): boolean {
    return isPlatformBrowser(this.plataforma);
  }
}
