import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, of, shareReplay, timeout } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** Cuánto se espera a saber si hay sesión antes de mostrar la portada. */
const ESPERA_MS = 2500;

export const publicGuard: CanActivateFn = (_ruta, estado) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const sesion$ = authService.sesionLista().pipe(shareReplay(1));

  return sesion$.pipe(
    timeout({
      first: ESPERA_MS,
      // Con el servidor arrancando, el visitante vería la pantalla vacía hasta un minuto. Se le
      // muestra la portada y, si al final sí tenía sesión, entra solo.
      with: () => {
        sesion$.subscribe((haySesion) => {
          if (haySesion && router.url === estado.url) void router.navigateByUrl('/app');
        });
        return of(false);
      }
    }),
    map((haySesion) => (haySesion ? router.createUrlTree(['/app']) : true))
  );
};
