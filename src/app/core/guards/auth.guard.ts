import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

/**
 * Las vistas públicas (perfil, proyectos y hoja de vida) existen también bajo `/app`,
 * que es el enlace que se comparte en un CV o en una tarjeta NFC. Un visitante sin
 * sesión NO se manda al inicio: se le lleva a la ruta pública del mismo contenido,
 * que dibuja el navbar público (logo → inicio e Ingresar).
 */
export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  // El refresh token puede dar una sesión viva aunque esta pestaña acabe de abrirse.
  return authService.sesionLista().pipe(
    map((haySesion) => {
      if (haySesion) return true;
      return rutaPublicaEquivalente(route, state.url, router) ?? router.createUrlTree(['/']);
    })
  );
};

/**
 * Traduce una ruta privada a su versión pública cuando existe.
 * Devuelve `null` si la ruta no tiene equivalente público (entonces se va al inicio).
 */
function rutaPublicaEquivalente(
  route: Parameters<CanActivateFn>[0],
  url: string,
  router: Router
) {
  const username = route.paramMap.get('username');

  // Perfil: /app/perfil/:username → /perfil/:username
  if (username && url.startsWith('/app/perfil/')) {
    return router.createUrlTree(['/perfil', username]);
  }

  // Hoja de vida: /app/u/:username → /u/:username
  if (username && url.startsWith('/app/u/')) {
    return router.createUrlTree(['/u', username]);
  }

  // Proyectos: /app/proyectos/:username → /proyectos/:username
  if (url.startsWith('/app/proyectos')) {
    return username
      ? router.createUrlTree(['/proyectos', username])
      : router.createUrlTree(['/proyectos']);
  }

  // El propio perfil (/app/perfil sin username) no tiene versión pública:
  // sin sesión no hay "mi perfil" que mostrar.
  return null;
}
