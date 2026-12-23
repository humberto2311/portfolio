import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { TokenService } from '../services/token.service';
import { esRutaPublica } from '../guards/auth.guard';
import { esFalloTemporal } from './servidor.interceptor';

/** Rutas que nunca deben disparar una renovación (si fallan, fallan). */
const SIN_RENOVAR = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/logout'];

/**
 * Pone el access token en cada petición y, si el servidor responde 401, lo
 * renueva una vez con el refresh y reintenta. Varias peticiones que fallan a la
 * vez comparten la misma renovación (TokenService la deja en curso).
 *
 * Una sesión caída nunca saca al visitante de una vista pública (perfil, hoja de
 * vida, proyectos): ahí se sigue viendo lo que el servidor sí entrega sin sesión.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokens = inject(TokenService);
  const router = inject(Router);

  const esAuth = SIN_RENOVAR.some((ruta) => req.url.includes(ruta));
  const token = tokens.token();

  const peticion = token && !esAuth
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      const puedeRenovar = error.status === 401 && !esAuth;

      // Sin sesión no hay nada que renovar: el 401 se propaga a quien lo pidió.
      // Antes se renovaba igual, el refresh fallaba y el visitante anónimo acababa
      // expulsado al inicio desde /perfil/:username.
      if (!puedeRenovar || !token) {
        return throwError(() => error);
      }

      return tokens.renovar().pipe(
        catchError((fallo) => {
          // El servidor no contestó: la sesión puede seguir viva, no se saca a nadie.
          if (esFalloTemporal(fallo)) return throwError(() => fallo);

          // El refresh tampoco sirve: la sesión terminó.
          tokens.limpiar();
          // Solo se sale de la página si la vista exige sesión. En las públicas se
          // queda donde está y cada componente decide qué hacer con su propio 401.
          if (!esRutaPublica(router.url)) {
            router.navigate(['/']);
          }
          return throwError(() => fallo);
        }),
        // Va después: si la petición repetida falla por otra razón (404, 500), la sesión sigue.
        switchMap((sesion) => next(req.clone({ setHeaders: { Authorization: `Bearer ${sesion.token}` } })))
      );
    })
  );
};

