import { NavigationError } from '@angular/router';

const CLAVE = 'nfc_recarga_version';
const ESPERA_MS = 30_000;

/**
 * Cada pantalla se descarga al abrirla. Si alguien dejó la pestaña abierta y mientras tanto se
 * publicó otra versión, el archivo que busca ya no existe: se recarga una vez para traer la nueva.
 */
export function recargarSiCambioLaVersion(fallo: NavigationError): void {
  if (typeof window === 'undefined') return;

  const mensaje = String((fallo.error as Error)?.message ?? fallo.error ?? '');
  const faltaArchivo = /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(mensaje);
  if (!faltaArchivo || navigator.onLine === false) return;

  try {
    // Si ya se recargó hace nada, el problema es otro: no entrar en bucle.
    if (Date.now() - Number(sessionStorage.getItem(CLAVE) ?? 0) < ESPERA_MS) return;
    sessionStorage.setItem(CLAVE, String(Date.now()));
  } catch {
    return;
  }
  window.location.assign(fallo.url);
}
