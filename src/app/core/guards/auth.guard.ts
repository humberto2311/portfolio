import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

/**
 * Las vistas públicas (perfil, proyectos y hoja de vida) existen también bajo `/app`,
 * que es el enlace que se comparte en un CV o en una tarjeta NFC. Un visitante sin
 * sesión NO se manda al inicio: se le lleva a la ruta pública del mismo contenido,
 * que dibuja el navbar público (logo → inicio e Ingresar).
 *
 * `RUTAS_PUBLICAS` es la única fuente de verdad de qué se puede ver sin sesión. La
 * usan también los componentes de esas vistas para saber que un 401 es lo esperado y
 * no el síntoma de una sesión caducada.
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

/** Vistas que un visitante anónimo puede abrir, con sesión o sin ella. */
export const RUTAS_PUBLICAS = [
  '/perfil',
  '/u/',
  '/proyectos',
  '/tarjeta/',
  '/politicas',
  '/empresa',
  '/diseno/',
];

/**
 * ¿La ruta actual es una de las que se ven sin sesión? Se mira la ruta en el navegador
 * (`/perfil/x`, `/u/x`, `/proyectos/x`, `/tarjeta/...`), que es la misma para el
 * visitante anónimo y para el dueño de la sesión.
 */
export function esRutaPublica(url: string): boolean {
  const limpia = url.split('?')[0].split('#')[0];
  const trozos = limpia.split('/').filter(Boolean);

  if (!trozos.length) return false;

  // /perfil/:username, /u/:username, /proyectos[/:username]
  if (trozos[0] === 'perfil' && trozos[1]) return true;
  if (trozos[0] === 'u' && trozos[1]) return true;
  if (trozos[0] === 'proyectos') return true;

  // Tarjeta de contacto, páginas legales, empresa y diseños públicos.
  if (trozos[0] === 'tarjeta') return true;
  if (trozos[0] === 'politicas') return true;
  if (trozos[0] === 'empresa') return true;
  if (trozos[0] === 'diseno') return true;

  return false;
}

/**
 * Traduce una ruta privada a su versión pública cuando existe.
 * Devuelve `null` si la ruta no tiene equivalente público (entonces se va al inicio).
 */
function rutaPublicaEquivalente(
  route: Parameters<CanActivateFn>[0],
  url: string,
  router: Router
) {
  // `route` es la ruta del PADRE (`app`, la que lleva el guard): su `paramMap` no trae el
  // `:username`, que vive en la ruta hija. Antes se leía de ahí, salía `null` y la función
  // acababa en `null` → el visitante anónimo rebotaba al inicio en vez de ver el perfil.
  // El username se saca de la URL, que sí lo tiene.
  const limpia = url.split('?')[0].split('#')[0];
  const trozos = limpia.split('/').filter(Boolean);
  const username =
    route.paramMap.get('username') ?? (trozos[0] === 'app' ? trozos[2] : undefined);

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
