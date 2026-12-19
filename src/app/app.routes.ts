import { Routes } from '@angular/router';
import { LayoutComponent } from './layout/layout.component';
import { PrivateLayoutComponent } from './layout/private-layout/private-layout.component';
import { NfcProfileComponent } from './shared/components/nfc-profile/nfc-profile.component';
import { OAuthCallbackComponent } from '../app/features/auth/outh-callback/outh-callback.component';
import { PortafolioComponent } from './features/portafolio/portafolio.component'; 
import { LinkHubComponent } from './features/link-hub/link-hub.component';
import { authGuard } from './core/guards/auth.guard';
import { publicGuard } from './core/guards/public.guard';
import { PerfilComponent } from './features/perfil/perfil.component';
import { BotsComponent } from './features/bots/bots.component';
import { FeedComponent } from './features/feed/feed.component';
import { ProyectosComponent } from './features/proyectos/proyectos.component';
import { InformacionPersonalComponent } from './features/informacion-personal/informacion-personal.component';
import { TarjetaPublicaComponent } from './features/tarjeta-publica/tarjeta-publica.component';
import { PoliticasComponent } from './features/politicas/politicas.component';
import { AjustesCuentaComponent } from './features/ajustes/ajustes-cuenta.component';
import { AjustesSeguridadComponent } from './features/ajustes/ajustes-seguridad.component';
import { EmpresaDashboardComponent } from './features/empresa/empresa-dashboard/empresa-dashboard.component';
import { EmpresaAjustesComponent } from './features/empresa/empresa-ajustes/empresa-ajustes.component';
import { EmpresaLienzoComponent } from './features/empresa/empresa-lienzo/empresa-lienzo.component';
import { EmpresaPublicaComponent } from './features/empresa/empresa-publica/empresa-publica.component';
import { EmpresaComponenteComponent } from './features/empresa/empresa-componente/empresa-componente.component';
import { EmpresaComponentesComponent } from './features/empresa/empresa-componentes/empresa-componentes.component';
import { EmpresaEmpleoComponent } from './features/empresa/empresa-empleo/empresa-empleo.component';
import { DisenoPublicoComponent } from './features/empresa/diseno-publico/diseno-publico.component';
import { EspacioPublicoComponent } from './features/empresa/espacio/espacio-publico.component';
import { EmpresaEspacioEditorComponent } from './features/empresa/espacio/empresa-espacio-editor.component';
import { UbicacionComponent } from './features/ubicacion/ubicacion.component';
import { EmpleoComponent } from './features/empleo/empleo.component';
import { AccesoNativoComponent } from './features/auth/acceso-nativo/acceso-nativo.component';
import { accesoNativoGuard } from './core/guards/acceso-nativo.guard';
import { modoEmpresaGuard, modoPersonalGuard } from './core/guards/modo-empleo.guard';

export const routes: Routes = [
  // Tarjeta de contacto pública (destino del QR / NFC)
  { path: 'tarjeta/:userId/:slug', component: TarjetaPublicaComponent },
  { path: 'tarjeta/:userId', component: TarjetaPublicaComponent },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [accesoNativoGuard],

    children: [
      {
        path: '',
        component: NfcProfileComponent,
        canActivate: [publicGuard],
        pathMatch: 'full'
      },
      { path: 'bots', component: BotsComponent },
      { path: 'bots/:botId', component: BotsComponent },
      { path: 'proyectos', component: ProyectosComponent },
      { path: 'proyectos/:username', component: ProyectosComponent }, 
      { path: 'perfil', component: PerfilComponent }, 
      { path: 'perfil/:username', component: PerfilComponent },
      { path: 'u/:username', component: InformacionPersonalComponent }, 
      { path: 'informacion-personal', component: InformacionPersonalComponent },
      { path: 'politicas', component: PoliticasComponent }
    ]
  },
  

  { path: 'oauth2/callback', component: OAuthCallbackComponent },

  { path: 'acceso', component: AccesoNativoComponent, canActivate: [publicGuard] },

  // Página propia de un diseño público (menú, tarjeta, catálogo…)
  { path: 'diseno/:slug', component: DisenoPublicoComponent },
  { path: 'empresa/:slug', component: EmpresaPublicaComponent, canActivate: [authGuard] },
  { path: 'empresa/:slug/espacio/:espacio', component: EspacioPublicoComponent },
  // Carpeta pública de componentes de la empresa (menús, tarjetas, información...)
  { path: 'empresa/:slug/componentes', component: EmpresaComponentesComponent },
  // Enlace propio de cada componente creado en el lienzo
  { path: 'empresa/:slug/c/:componenteId', component: EmpresaComponenteComponent },

  {
    path: 'app',
    component: PrivateLayoutComponent,
    canActivate: [authGuard], 
    children: [
      { path: '', component: FeedComponent },
      { path: 'informacion-personal', component: InformacionPersonalComponent, data: { anchoCompleto: true } },
      { path: 'proyectos', component: ProyectosComponent },
      { path: 'perfil', component: PerfilComponent },
      { path: 'perfil/:username', component: PerfilComponent },
      { path: 'portafolio', component: PortafolioComponent }, 
      { path: 'hub', component: LinkHubComponent },
      {
        path: 'notificaciones',
        loadComponent: () =>
          import('./features/notificaciones/notificaciones-page.component').then(
            (m) => m.NotificacionesPageComponent
          ),
      },
      { path: 'talento', redirectTo: '/app/empresa/empleo', pathMatch: 'full' },
      // Mensajes a página completa (el ⤢ del chat minimizado trae aquí).
      {
        path: 'mensajes',
        loadComponent: () =>
          import('./features/mensajes/mensajes.component').then((m) => m.MensajesComponent),
        data: { anchoCompleto: true },
      },
      { path: 'ajustes/cuenta', component: AjustesCuentaComponent },
      { path: 'ajustes/seguridad', component: AjustesSeguridadComponent },
      {
        path: 'ajustes/privacidad',
        loadComponent: () =>
          import('./features/ajustes/ajustes-privacidad.component').then((m) => m.AjustesPrivacidadComponent),
        data: { anchoCompleto: true },
      },
      {
        path: 'ajustes/comandos',
        loadComponent: () =>
          import('./features/ajustes/ajustes-comandos.component').then((m) => m.AjustesComandosComponent),
        data: { anchoCompleto: true },
      },
      // El panel es UNA sola vista: cambia de ámbito con el selector, no de ruta.
      {
        path: 'panel',
        loadComponent: () =>
          import('./features/analitica/panel-estadisticas/panel-estadisticas.component')
            .then((m) => m.PanelEstadisticasComponent),
        data: { anchoCompleto: true },
      },
      // Las rutas viejas llevan al mismo panel, con su ámbito.
      { path: 'dashboard', redirectTo: 'panel', pathMatch: 'full' },
      { path: 'dashboard/empresa', redirectTo: 'panel', pathMatch: 'full' },
      { path: 'dashboard/empresa/mi-actividad', redirectTo: 'panel', pathMatch: 'full' },
      { path: 'ubicacion', component: UbicacionComponent, data: { anchoCompleto: true, mapaCompleto: true } },
      { path: 'empleo', component: EmpleoComponent, canActivate: [modoPersonalGuard], data: { anchoCompleto: true } },
      { path: 'empresa', component: EmpresaDashboardComponent, data: { anchoCompleto: true } },
      { path: 'empresa/empleo', component: EmpresaEmpleoComponent, canActivate: [modoEmpresaGuard], data: { anchoCompleto: true } },
      { path: 'empresa/ajustes', component: EmpresaAjustesComponent },
      {
        path: 'empresa/pos',
        loadComponent: () =>
          import('./features/pos/pos-panel.component').then((m) => m.PosPanelComponent),
        data: { anchoCompleto: true },
      },
      { path: 'empresa/lienzo', component: EmpresaLienzoComponent, data: { anchoCompleto: true } },
      { path: 'empresa/espacio', component: EmpresaEspacioEditorComponent, data: { anchoCompleto: true } },
      { path: 'empresa/espacio/vista', component: EmpresaEspacioEditorComponent, data: { anchoCompleto: true, modo: 'vista' } },
      { path: 'empresa/enlaces', component: LinkHubComponent },
      { path: 'empresa/tarjetas', component: PortafolioComponent, data: { anchoCompleto: true } },
      { path: 'empresa/componentes', component: EmpresaComponentesComponent, data: { anchoCompleto: true } },
      { path: 'empresa/disenos', component: EmpresaComponentesComponent, data: { anchoCompleto: true } },
      {
        path: 'emisora',
        loadComponent: () => import('./features/emisora/emisora-nfc.component').then((m) => m.EmisoraNfcComponent)
      }
    ]
  },

  { path: '**', redirectTo: '' }
];