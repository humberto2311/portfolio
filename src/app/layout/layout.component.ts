import { Component, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../core/services/auth.service';
import { TemaService } from '../core/services/tema.service';
import { DisenoService } from '../core/services/diseno.service';
import { NavbarComponent } from '../shared/components/navbar/navbar.component';
import { PrivateNavbarComponent } from './private-layout/navbar/navbar.component';
import { FooterComponent } from '../shared/components/footer/footer.component';
import { LoginModalComponent } from '../shared/components/login-modal/login-modal.component';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, CommonModule, NavbarComponent, PrivateNavbarComponent, FooterComponent, LoginModalComponent],
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss'
})
export class LayoutComponent {

  public authService = inject(AuthService);
  private readonly tema = inject(TemaService);
  private readonly diseno = inject(DisenoService);
  private readonly router = inject(Router);

  /**
   * A dónde vuelve el botón "Volver" del navbar público. En las vistas de una persona
   * (su perfil, sus proyectos, su hoja de vida) debe regresar a ESE perfil, no al inicio
   * de la red social: quien llega desde una tarjeta NFC o un CV quiere seguir viendo a
   * esa persona, no la portada.
   */
  readonly volverA = signal<{ ruta: unknown[]; etiqueta: string }>({ ruta: ['/'], etiqueta: 'Volver al inicio' });

  constructor() {
    effect(() => {
      this.tema.pintar(this.tema.claro());
    });

    // El acento que el usuario eligio en Ajustes -> Diseno tambien manda en las vistas
    // publicas (navbar, inicio, perfiles ajenos, proyectos). Antes solo se cargaba en el
    // layout privado, asi que aqui todo seguia con el azul del tema.
    if (this.authService.isAuthenticated()) {
      this.diseno.cargarPropio().subscribe();
    }

    this.actualizarVolver();
    this.router.events
      .pipe(
        filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.actualizarVolver());
  }

  /**
   * Calcula el destino del botón "Volver". Solo se ofrecen destinos que no exigen sesión:
   * el perfil público (`/perfil/:username`), que es al que apuntan los enlaces compartidos.
   */
  private actualizarVolver(): void {
    const url = this.router.url.split('?')[0].split('#')[0];
    const trozos = url.split('/').filter(Boolean);

    const aPerfil = (username: string) => ({
      ruta: ['/perfil', username],
      etiqueta: 'Volver al perfil',
    });

    // /perfil/:username  ·  /u/:username
    if ((trozos[0] === 'perfil' || trozos[0] === 'u') && trozos[1]) {
      const username = trozos[1];

      // En /u/:username el segundo trozo puede ser un UUID (la hoja de vida se comparte
      // por id). En ese caso no hay perfil público equivalente, así que se ofrece el inicio.
      const esUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(username);
      if (trozos[0] === 'u' && esUuid) {
        this.volverA.set({ ruta: ['/'], etiqueta: 'Volver al inicio' });
        return;
      }

      this.volverA.set(aPerfil(username));
      return;
    }

    // /proyectos/:username  ->  vuelve al perfil de esa persona
    if (trozos[0] === 'proyectos' && trozos[1]) {
      this.volverA.set(aPerfil(trozos[1]));
      return;
    }

    this.volverA.set({ ruta: ['/'], etiqueta: 'Volver al inicio' });
  }
}
