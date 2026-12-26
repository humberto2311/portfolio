import { Component, OnDestroy, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { PerfilService } from '../../core/services/perfil.service';
import { AuthService } from '../../core/services/auth.service';
import { DisenoService } from '../../core/services/diseno.service';
import { TabId } from '../../core/models/perfil.model';

import { PerfilHeaderComponent } from './components/perfil-header/perfil-header.component';
import { PerfilTabsComponent } from './components/perfil-tabs/perfil-tabs.component';
import { TabPublicacionesComponent } from './components/tab-publicaciones/tab-publicaciones.component';
import { TabInformacionComponent } from './components/tab-informacion/tab-informacion.component';
import { TabFotosComponent } from './components/tab-fotos/tab-fotos.component';
import { TabContactosComponent } from './components/tab-contactos/tab-contactos.component';
import { TabEmpresaComponent } from './components/tab-empresa/tab-empresa.component';
import { TabEnlacesComponent } from './components/tab-enlaces/tab-enlaces.component';
import { NotasUsuarioComponent } from '../../shared/components/notas-usuario/notas-usuario.component';
import { ToastService } from '../../core/services/toast.service';
import { irAElemento, resaltarElemento } from '../../core/utils/deep-link.util';
import { FUNCIONES } from '../../core/config/funciones';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [
    CommonModule,
    PerfilHeaderComponent,
    PerfilTabsComponent,
    TabPublicacionesComponent,
    TabInformacionComponent,
    TabFotosComponent,
    TabContactosComponent,
    TabEmpresaComponent,
    TabEnlacesComponent,
    TabContactosComponent,
    NotasUsuarioComponent
  ],
  templateUrl: './perfil.component.html',
  styleUrls: ['./perfil.component.scss']
})
export class PerfilComponent implements OnInit, OnDestroy {
  private perfilService = inject(PerfilService);
  private authService = inject(AuthService);
  private diseno = inject(DisenoService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  private deepLink: { post: string | null; foto: string | null; estado: string | null; comentario: string | null } = {
    post: null, foto: null, estado: null, comentario: null,
  };
  private deepLinkTimer?: ReturnType<typeof setTimeout>;
  private deepLinkIntentos = 0;


  perfil = this.perfilService.perfil;
  cargando = this.perfilService.cargando;

  seccionActiva: TabId = FUNCIONES.publicaciones ? 'publicaciones' : 'informacion';
  esMiPerfil = false;
  disenoAplicado = signal(false);

  // Mientras haya un diseño a la vista, el tema claro/oscuro de la app no se pinta encima y
  // la hoja del layout ocupa todo el hueco: el diseño llega de borde a borde.
  private marcaDiseno = effect(() => {
    const propio = !!this.diseno.propio()?.activo;
    const ajeno = this.disenoAplicado();
    // La marca no se apaga al entrar al perfil de alguien sin diseno: si el usuario tiene
    // su propio acento activo, ese color debe seguir mandando en el resto de la app.
    // Antes `ponerMarca(false)` la quitaba y la app entera volvia al azul del tema.
    this.diseno.ponerMarca(propio || ajeno, this.esMiPerfil || !ajeno);
  }, { allowSignalWrites: true });

  // La vista de perfil pinta su fondo en <body> (con diseño o con el estilo por defecto):
  // así no queda ningún marco del tema alrededor. Al salir de la ruta se quita.
  private marcaVista = effect(() => {
    this.diseno.ponerVistaPerfil(true);
  }, { allowSignalWrites: true });

  mostrarEmpresa = false;

  errorCarga: string | null = null;

  ngOnInit(): void {
    this.marcarDisenoPropio();
    this.route.queryParamMap.subscribe(qp => {
      // Los enlaces a una publicación, una historia o un comentario abren el perfil sin más si el muro está oculto.
      const conMuro = FUNCIONES.publicaciones;
      this.deepLink = {
        post: conMuro ? qp.get('post') : null,
        foto: qp.get('foto'),
        estado: conMuro ? qp.get('estado') : null,
        comentario: conMuro ? qp.get('comentario') : null,
      };
      if (this.deepLink.foto) this.seccionActiva = 'fotos';
      else if (this.deepLink.post || this.deepLink.estado || this.deepLink.comentario) this.seccionActiva = 'publicaciones';
      this.iniciarDeepLink();
    });

    this.route.paramMap.subscribe(params => {
      const usernameUrl = params.get('username');
      const estaLogueado = this.authService.isAuthenticated();

      
      if (usernameUrl) {
        this.errorCarga = null;
        this.perfilService.cargarPerfil(usernameUrl).subscribe({
          next: () => this.evaluarPropietario(),
          error: (err) => this.manejarError(err, usernameUrl)
        });
        return;
      }

     
      if (!estaLogueado) {
        this.router.navigate(['/']); // o a '/login'
        return;
      }

      this.errorCarga = null;
      this.perfilService.cargarPerfil(null).subscribe({
        next: () => this.evaluarPropietario(),
        error: (err) => this.manejarError(err, null)
      });
    });
  }

  private manejarError(err: any, usernameUrl: string | null): void {
    console.error('❌ [PERFIL COMPONENT] Error al cargar perfil:', err);

    if (err?.status === 401) {
      this.errorCarga = 'No autorizado. Inicia sesión para ver este perfil.';
      if (!usernameUrl) {
        this.router.navigate(['/']); 
      }
      return;
    }

    if (err?.status === 404) {
      this.errorCarga = 'El perfil no existe.';
      return;
    }

    this.errorCarga = 'Hubo un problema de conexión con el servidor.';
  }

  private evaluarPropietario(): void {
    const p = this.perfil();
    const currentUser = this.authService.currentUser();

    if (p && currentUser) {
      this.esMiPerfil = currentUser.email === p.contacto.email;
    } else {
      this.esMiPerfil = false;
    }

    this.mostrarEmpresa = this.esMiPerfil;

    this.aplicarDisenoDelPerfil();
  }

  /**
   * Mi propio diseño se escribe con alcance .diseno-visita. La marca se pone
   * al entrar y se quita al salir: si dependiera solo de la comparación de
   * correos, un perfil cargado sin sesión dejaría mi vista sin mi diseño.
   */
  private marcarDisenoPropio(): void {
    const propio = !!this.diseno.propio()?.activo;

    if (propio) {
      this.disenoAplicado.set(true);
    }
  }

  private aplicarDisenoDelPerfil(): void {
    const p = this.perfil();

    if (!p) {
      this.disenoAplicado.set(false);
      this.diseno.limpiarAjeno();
      return;
    }

    if (this.esMiPerfil) {
      // Mi diseño ya está escrito con alcance .diseno-visita: esta vista solo
      // tiene que llevarlo para que las reglas caigan sobre mi perfil.
      this.disenoAplicado.set(true);
      this.diseno.limpiarAjeno();
      return;
    }

    const visita = !!p.disenoActivo;
    this.disenoAplicado.set(visita);

    if (!visita) {
      this.diseno.limpiarAjeno();
      return;
    }

    this.diseno.aplicarAjeno({
      acento: p.disenoAcento ?? null,
      secundario: p.disenoSecundario ?? null,
      fondoUrl: p.disenoFondoUrl ?? null,
      css: p.disenoCss ?? null,
      activo: true,
    });

    // Si el perfil-completo no trajo el fondo (respuesta antigua o dato vacío),
    // se pide el diseño por su endpoint y se pinta igual.
    if (!p.disenoFondoUrl) {
      this.diseno.cargarDeUsuario(p.id).subscribe({
        next: (diseno) => {
          if (!diseno?.fondoUrl) return;

          this.diseno.aplicarAjeno({
            acento: diseno.acento ?? p.disenoAcento ?? null,
            secundario: diseno.secundario ?? p.disenoSecundario ?? null,
            fondoUrl: diseno.fondoUrl,
            css: diseno.css ?? p.disenoCss ?? null,
            activo: true,
          });
        },
        // El diseño es un adorno: si su endpoint falla, el perfil se ve igual.
        error: () => {},
      });
    }
  }

  private iniciarDeepLink(): void {
    if (this.deepLinkTimer) clearTimeout(this.deepLinkTimer);
    this.deepLinkIntentos = 0;
    const dl = this.deepLink;
    if (!dl.post && !dl.foto && !dl.estado && !dl.comentario) return;
    this.procesarDeepLink();
  }

  private procesarDeepLink(): void {
    const dl = this.deepLink;
    this.deepLinkIntentos++;
    if (!this.perfil() && this.cargando()) {
      this.reintentarDeepLink();
      return;
    }

    if (dl.foto) {
      const selector = `#foto-${dl.foto}`;
      if (irAElemento(selector)) return;
      if (this.reintentarDeepLink()) return;
      this.toast.show('Esta publicación ya no está disponible');
      return;
    }

    if (dl.post) {
      const selector = `[data-post-id="${dl.post}"]`;
      if (irAElemento(selector)) {
        window.dispatchEvent(new CustomEvent('nfs:deep-link', {
          detail: { postId: dl.post, comentarioId: dl.comentario },
        }));
        return;
      }
      if (this.reintentarDeepLink()) return;
      this.toast.show('Esta publicación ya no está disponible');
      return;
    }

    if (dl.estado) {
      const selector = `[data-estado-id="${dl.estado}"]`;
      if (irAElemento(selector)) {
        resaltarElemento(document.querySelector(selector));
        return;
      }
      if (this.reintentarDeepLink()) return;
      this.toast.show('Esta historia ya no está disponible');
      return;
    }

    if (dl.comentario) {
      const selector = `#comentario-${dl.comentario}`;
      if (irAElemento(selector, true)) return;
      if (this.reintentarDeepLink()) return;
      this.toast.show('Esta publicación ya no está disponible');
    }
  }

  private reintentarDeepLink(): boolean {
    if (this.deepLinkIntentos >= 30) return false;
    this.deepLinkTimer = setTimeout(() => this.procesarDeepLink(), 150);
    return true;
  }

  ngOnDestroy(): void {
    if (this.deepLinkTimer) clearTimeout(this.deepLinkTimer);
    this.diseno.ponerVistaPerfil(false);
    this.disenoAplicado.set(false);
    this.diseno.limpiarAjeno();
    // No se retira la marca del diseño: el color del usuario debe seguir viéndose en el
    // logo, el feed, los mensajes y los proyectos. Solo se quita el fondo de la vista.
  }

  cambiarSeccion(tab: TabId): void {
    this.seccionActiva = tab;
  }

  irAHojaDeVida(): void {
    const p = this.perfil();
    if (!p) return;

    if (this.esMiPerfil) {
      this.router.navigate(['/app/informacion-personal']);
    } else {
      this.router.navigate([`/u/${p.id}`]);
    }
  }

  irAProyectos(): void {
    const p = this.perfil();
    if (!p) return;

    if (this.esMiPerfil) {
      this.router.navigate(['/app/proyectos']);
    } else {
      this.router.navigate([`/proyectos/${p.id}`]);
    }
  }
}