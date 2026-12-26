import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { publicGuard } from './core/guards/public.guard';
import { accesoNativoGuard } from './core/guards/acceso-nativo.guard';
import { modoEmpresaGuard, modoPersonalGuard } from './core/guards/modo-empleo.guard';
import { funcionActivaGuard } from './core/guards/funcion-activa.guard';

// Cada pantalla se descarga al abrirla. No importar componentes aquí arriba: volverían a la carga inicial.
export const routes: Routes = [
  // Tarjeta de contacto pública (destino del QR / NFC)
  { path: 'tarjeta/:userId/:slug', loadComponent: () => import('./features/tarjeta-publica/tarjeta-publica.component').then((m) => m.TarjetaPublicaComponent) },
  { path: 'tarjeta/:userId', loadComponent: () => import('./features/tarjeta-publica/tarjeta-publica.component').then((m) => m.TarjetaPublicaComponent) },
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then((m) => m.LayoutComponent),
    canActivate: [accesoNativoGuard],

    children: [
      {
        path: '',
        loadComponent: () => import('./shared/components/nfc-profile/nfc-profile.component').then((m) => m.NfcProfileComponent),
        canActivate: [publicGuard],
        pathMatch: 'full'
      },
      { path: 'bots', loadComponent: () => import('./features/bots/bots.component').then((m) => m.BotsComponent), canActivate: [funcionActivaGuard('bots', '/')] },
      { path: 'bots/:botId', loadComponent: () => import('./features/bots/bots.component').then((m) => m.BotsComponent), canActivate: [funcionActivaGuard('bots', '/')] },
      { path: 'proyectos', loadComponent: () => import('./features/proyectos/proyectos.component').then((m) => m.ProyectosComponent) },
      { path: 'proyectos/:username', loadComponent: () => import('./features/proyectos/proyectos.component').then((m) => m.ProyectosComponent) }, 
      { path: 'perfil', loadComponent: () => import('./features/perfil/perfil.component').then((m) => m.PerfilComponent) }, 
      { path: 'perfil/:username', loadComponent: () => import('./features/perfil/perfil.component').then((m) => m.PerfilComponent) },
      { path: 'u/:username', loadComponent: () => import('./features/informacion-personal/informacion-personal.component').then((m) => m.InformacionPersonalComponent) }, 
      { path: 'informacion-personal', loadComponent: () => import('./features/informacion-personal/informacion-personal.component').then((m) => m.InformacionPersonalComponent) },
      { path: 'politicas', loadComponent: () => import('./features/politicas/politicas.component').then((m) => m.PoliticasComponent) }
    ]
  },
  

  { path: 'oauth2/callback', loadComponent: () => import('./features/auth/outh-callback/outh-callback.component').then((m) => m.OAuthCallbackComponent) },

  { path: 'acceso', loadComponent: () => import('./features/auth/acceso-nativo/acceso-nativo.component').then((m) => m.AccesoNativoComponent), canActivate: [publicGuard] },

  // Página propia de un diseño público (menú, tarjeta, catálogo…)
  { path: 'diseno/:slug', loadComponent: () => import('./features/empresa/diseno-publico/diseno-publico.component').then((m) => m.DisenoPublicoComponent) },
  { path: 'empresa/:slug', loadComponent: () => import('./features/empresa/empresa-publica/empresa-publica.component').then((m) => m.EmpresaPublicaComponent), canActivate: [authGuard] },
  { path: 'empresa/:slug/espacio/:espacio', loadComponent: () => import('./features/empresa/espacio/espacio-publico.component').then((m) => m.EspacioPublicoComponent) },
  // Carpeta pública de componentes de la empresa (menús, tarjetas, información...)
  { path: 'empresa/:slug/componentes', loadComponent: () => import('./features/empresa/empresa-componentes/empresa-componentes.component').then((m) => m.EmpresaComponentesComponent) },
  // Enlace propio de cada componente creado en el lienzo
  { path: 'empresa/:slug/c/:componenteId', loadComponent: () => import('./features/empresa/empresa-componente/empresa-componente.component').then((m) => m.EmpresaComponenteComponent) },

  {
    path: 'app',
    loadComponent: () => import('./layout/private-layout/private-layout.component').then((m) => m.PrivateLayoutComponent),
    canActivate: [authGuard], 
    children: [
      // Sin el muro, el inicio es Mi panel.
      { path: '', loadComponent: () => import('./features/feed/feed.component').then((m) => m.FeedComponent), canActivate: [funcionActivaGuard('publicaciones', '/app/panel')] },
      { path: 'informacion-personal', loadComponent: () => import('./features/informacion-personal/informacion-personal.component').then((m) => m.InformacionPersonalComponent), data: { anchoCompleto: true } },
      { path: 'proyectos', loadComponent: () => import('./features/proyectos/proyectos.component').then((m) => m.ProyectosComponent) },
      { path: 'perfil', loadComponent: () => import('./features/perfil/perfil.component').then((m) => m.PerfilComponent) },
      { path: 'perfil/:username', loadComponent: () => import('./features/perfil/perfil.component').then((m) => m.PerfilComponent) },
      { path: 'portafolio', loadComponent: () => import('./features/portafolio/portafolio.component').then((m) => m.PortafolioComponent) }, 
      { path: 'hub', loadComponent: () => import('./features/link-hub/link-hub.component').then((m) => m.LinkHubComponent) },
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
      { path: 'ajustes/cuenta', loadComponent: () => import('./features/ajustes/ajustes-cuenta.component').then((m) => m.AjustesCuentaComponent) },
      { path: 'ajustes/seguridad', loadComponent: () => import('./features/ajustes/ajustes-seguridad.component').then((m) => m.AjustesSeguridadComponent) },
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
        canActivate: [funcionActivaGuard('bots', '/app/ajustes/cuenta')],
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
      { path: 'ubicacion', loadComponent: () => import('./features/ubicacion/ubicacion.component').then((m) => m.UbicacionComponent), data: { anchoCompleto: true, mapaCompleto: true } },
      { path: 'empleo', loadComponent: () => import('./features/empleo/empleo.component').then((m) => m.EmpleoComponent), canActivate: [funcionActivaGuard('empleo', '/app/panel'), modoPersonalGuard], data: { anchoCompleto: true } },
      { path: 'empresa', loadComponent: () => import('./features/empresa/empresa-dashboard/empresa-dashboard.component').then((m) => m.EmpresaDashboardComponent), data: { anchoCompleto: true } },
      { path: 'empresa/empleo', loadComponent: () => import('./features/empresa/empresa-empleo/empresa-empleo.component').then((m) => m.EmpresaEmpleoComponent), canActivate: [funcionActivaGuard('empleo', '/app/empresa'), modoEmpresaGuard], data: { anchoCompleto: true } },
      { path: 'empresa/ajustes', loadComponent: () => import('./features/empresa/empresa-ajustes/empresa-ajustes.component').then((m) => m.EmpresaAjustesComponent) },
      {
        path: 'empresa/pos',
        loadComponent: () =>
          import('./features/pos/pos-panel.component').then((m) => m.PosPanelComponent),
        data: { anchoCompleto: true },
      },
      { path: 'empresa/lienzo', loadComponent: () => import('./features/empresa/empresa-lienzo/empresa-lienzo.component').then((m) => m.EmpresaLienzoComponent), data: { anchoCompleto: true } },
      { path: 'empresa/espacio', loadComponent: () => import('./features/empresa/espacio/empresa-espacio-editor.component').then((m) => m.EmpresaEspacioEditorComponent), data: { anchoCompleto: true } },
      { path: 'empresa/espacio/vista', loadComponent: () => import('./features/empresa/espacio/empresa-espacio-editor.component').then((m) => m.EmpresaEspacioEditorComponent), data: { anchoCompleto: true, modo: 'vista' } },
      { path: 'empresa/enlaces', loadComponent: () => import('./features/link-hub/link-hub.component').then((m) => m.LinkHubComponent) },
      { path: 'empresa/tarjetas', loadComponent: () => import('./features/portafolio/portafolio.component').then((m) => m.PortafolioComponent), data: { anchoCompleto: true } },
      { path: 'empresa/componentes', loadComponent: () => import('./features/empresa/empresa-componentes/empresa-componentes.component').then((m) => m.EmpresaComponentesComponent), data: { anchoCompleto: true } },
      { path: 'empresa/disenos', loadComponent: () => import('./features/empresa/empresa-componentes/empresa-componentes.component').then((m) => m.EmpresaComponentesComponent), data: { anchoCompleto: true } },
      {
        path: 'emisora',
        loadComponent: () => import('./features/emisora/emisora-nfc.component').then((m) => m.EmisoraNfcComponent)
      }
    ]
  },

  { path: '**', redirectTo: '' }
];