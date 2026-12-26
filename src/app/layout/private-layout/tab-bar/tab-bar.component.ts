import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { AuthService } from '../../../core/services/auth.service';
import { UserProfileService } from '../../../core/services/user-profile.service';
import { SidePanelService } from '../../../core/services/side-panel.service';
import { EmpresaService } from '../../../core/services/empresa.service';
import { ConfirmationModalService } from '../../../core/services/confirmation-modal.service';
import { PrivacidadService } from '../../../core/services/privacidad.service';
import { PRESENCIAS, Presencia } from '../../../core/models/privacidad.model';
import { ToastService } from '../../../core/services/toast.service';
import { FUNCIONES } from '../../../core/config/funciones';

interface Destino {
  label: string;
  icon: string;
  ruta?: string;
  exacto?: boolean;
  accion?: 'salir';
}

@Component({
  selector: 'app-tab-bar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './tab-bar.component.html',
  styleUrls: ['./tab-bar.component.scss'],
})
export class TabBarComponent implements OnInit {
  readonly funciones = FUNCIONES;
  private router = inject(Router);
  private auth = inject(AuthService);
  private perfiles = inject(UserProfileService);
  private mensajes = inject(SidePanelService);
  private confirmationModal = inject(ConfirmationModalService);
  private privacidad = inject(PrivacidadService);
  private toast = inject(ToastService);
  readonly empresa = inject(EmpresaService);

  readonly presencias = PRESENCIAS;
  readonly presencia = signal<Presencia>('EN_LINEA');

  readonly user = this.auth.currentUser;
  readonly avatar = this.perfiles.avatar;
  readonly hoja = signal(false);

  get extras(): Destino[] {
    if (this.empresa.enModoEmpresa()) {
      const actual = this.empresa.empresaActual();
      return [
        { label: 'Perfil en la red (lo que ven los demás)', icon: 'fa-solid fa-building', ruta: '/app/empresa' },
        { label: 'Mi espacio (tu landing)', icon: 'fa-solid fa-globe', ruta: '/app/empresa/espacio' },
        { label: 'Diseño (armar secciones)', icon: 'fa-solid fa-pen-ruler', ruta: '/app/empresa/lienzo' },
        { label: 'Mis diseños (componentes)', icon: 'fa-solid fa-folder-open', ruta: '/app/empresa/disenos' },
        { label: 'Panel de la empresa', icon: 'fa-solid fa-chart-pie', ruta: '/app/panel' },
        { label: 'Punto de venta', icon: 'fa-solid fa-cash-register', ruta: '/app/empresa/pos' },
        ...(FUNCIONES.empleo ? [{ label: 'Vacantes', icon: 'fa-solid fa-briefcase', ruta: '/app/empresa/empleo' }] : []),
        { label: 'Equipo de la empresa', icon: 'fa-solid fa-users', ruta: '/app/empresa/ajustes?tab=equipo' },
        { label: 'Ajustes de la empresa', icon: 'fa-solid fa-gear', ruta: '/app/empresa/ajustes' },
        ...(actual
          ? [{ label: 'Ver página pública', icon: 'fa-solid fa-globe', ruta: `/empresa/${actual.slug}` }]
          : []),
        { label: 'Volver a mi perfil personal', icon: 'fa-solid fa-user', accion: 'salir' },
      ];
    }

    return [
      // Mi panel y Mi tarjeta van en la barra cuando el muro y el empleo están ocultos.
      ...(FUNCIONES.publicaciones ? [{ label: 'Mi panel', icon: 'fa-solid fa-chart-pie', ruta: '/app/panel' }] : []),
      ...(FUNCIONES.empleo ? [{ label: 'Mi tarjeta', icon: 'fa-solid fa-id-card', ruta: '/app/portafolio' }] : []),
      { label: 'Mapa de conexiones', icon: 'fa-solid fa-map-location-dot', ruta: '/app/ubicacion' },
      { label: 'Proyectos', icon: 'fa-solid fa-diagram-project', ruta: '/app/proyectos' },
      { label: 'Mis enlaces', icon: 'fa-solid fa-link', ruta: '/app/hub' },
      { label: 'Hoja de vida', icon: 'fa-solid fa-file-lines', ruta: '/app/informacion-personal' },
      ...(Capacitor.isNativePlatform()
        ? [{ label: 'Emitir por NFC', icon: 'fa-solid fa-tower-broadcast', ruta: '/app/emisora' }]
        : []),
      { label: 'Ajustes de cuenta', icon: 'fa-solid fa-gear', ruta: '/app/ajustes/cuenta' },
      { label: 'Seguridad', icon: 'fa-solid fa-shield-halved', ruta: '/app/ajustes/seguridad' },
      { label: 'Privacidad', icon: 'fa-solid fa-user-lock', ruta: '/app/ajustes/privacidad' },
    ];
  }

  iniciales(): string {
    const nombre = this.user()?.fullName ?? '';
    return nombre.split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'U';
  }

  alternarHoja(): void {
    this.hoja.update((v) => !v);
  }

  cerrarHoja(): void {
    this.hoja.set(false);
  }

  ir(ruta: string): void {
    this.cerrarHoja();
    // Por URL, porque algunas llevan parámetros (?tab=equipo).
    void this.router.navigateByUrl(ruta);
  }

  ngOnInit(): void {
    this.privacidad.cargar().subscribe({
      next: (datos) => this.presencia.set(datos.presencia),
      error: () => this.presencia.set('EN_LINEA'),
    });
  }

  elegirPresencia(valor: Presencia): void {
    this.presencia.set(valor);

    this.privacidad.guardar({ presencia: valor }).subscribe({
      next: () => this.toast.show(`Ahora apareces como ${this.etiquetaPresencia(valor).toLowerCase()}.`),
      error: () => this.toast.show('No se pudo cambiar tu presencia.'),
    });
  }

  etiquetaPresencia(valor: Presencia): string {
    return PRESENCIAS.find((p) => p.valor === valor)?.etiqueta ?? 'En línea';
  }

  abrirMensajes(): void {
    this.cerrarHoja();
    this.mensajes.openContacts();
  }

  salirEmpresa(): void {
    this.cerrarHoja();
    this.empresa.salir();
    this.router.navigate(['/app']);
  }

  async logout(): Promise<void> {
    const confirmed = await this.confirmationModal.confirmLogout();
    if (!confirmed) return;

    this.cerrarHoja();
    this.auth.logout();
    this.router.navigate(['/']);
  }
}
