import { HttpErrorResponse, HttpEventType, HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { finalize, retry, tap, throwError, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ServidorService } from '../services/servidor.service';

/** Antes de esto una petición lenta es normal y no se avisa nada. */
const AVISAR_A_LOS_MS = 4000;
const ESPERAS_DORMIDO_MS = [2000, 4000, 8000];
const ESPERAS_DESPIERTO_MS = [1000];

/** El servidor no llegó a contestar (red caída, arrancando o redesplegando). */
export function esFalloTemporal(error: unknown): boolean {
  return error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status);
}

/**
 * Aguanta el arranque del servidor: avisa si tarda y reintenta los fallos de conexión.
 *
 * Solo repite lo que se puede repetir sin duplicar nada: los GET y la renovación de sesión.
 * Un POST (publicar, enviar un mensaje) nunca se reintenta solo.
 */
export const servidorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isPlatformBrowser(inject(PLATFORM_ID)) || !req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  const repetible = req.method === 'GET' || req.url.includes('/api/auth/refresh');
  if (!repetible) return next(req);

  const servidor = inject(ServidorService);
  const estabaDespierto = servidor.despierto();
  const esperas = estabaDespierto ? ESPERAS_DESPIERTO_MS : ESPERAS_DORMIDO_MS;

  let esperando = false;
  const aviso = estabaDespierto ? undefined : setTimeout(() => {
    // Otra petición pudo contestar mientras tanto: entonces esta solo es lenta.
    if (servidor.despierto()) return;
    esperando = true;
    servidor.empiezaEspera();
  }, AVISAR_A_LOS_MS);

  const terminar = () => {
    clearTimeout(aviso);
    if (!esperando) return;
    esperando = false;
    servidor.terminaEspera();
  };

  return next(req).pipe(
    tap({
      next: (evento) => {
        if (evento.type === HttpEventType.Response) servidor.respondio();
      },
      error: (error) => {
        // Un 401 o un 404 también son una respuesta: el servidor está arriba.
        if (!esFalloTemporal(error)) servidor.respondio();
      }
    }),
    retry({
      count: esperas.length,
      delay: (error, intento) =>
        esFalloTemporal(error) && navigator.onLine !== false
          ? timer(esperas[intento - 1])
          : throwError(() => error)
    }),
    tap({
      error: (error) => {
        // Llegó aquí después del último reintento. Sin internet el problema no es del servidor.
        if (esFalloTemporal(error) && navigator.onLine !== false) servidor.noRespondio();
      }
    }),
    finalize(terminar)
  );
};
