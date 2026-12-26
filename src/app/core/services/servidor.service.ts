import { Injectable, computed, signal } from '@angular/core';

/** Una respuesta más reciente que esto quiere decir que el servidor está despierto. */
const VENTANA_DESPIERTO_MS = 10 * 60 * 1000;

/** Pasado este tiempo ya no es un arranque normal: se avisa que el servidor no responde. */
const LIMITE_ARRANQUE_MS = 90 * 1000;

export type EstadoServidor = 'listo' | 'despertando' | 'sin-respuesta';

/**
 * Estado del backend visto desde el navegador.
 *
 * En el plan gratuito, el servidor se duerme tras un rato sin visitas y la primera petición
 * puede tardar cerca de un minuto. Sin avisar, la web parece rota. Y si de verdad está caído,
 * tampoco se puede decir para siempre que "está conectando".
 */
@Injectable({ providedIn: 'root' })
export class ServidorService {
  private readonly lentas = signal(0);
  private readonly agotado = signal(false);
  private ultimaRespuesta = 0;
  private limite: ReturnType<typeof setTimeout> | null = null;

  readonly estado = computed<EstadoServidor>(() => {
    if (this.agotado()) return 'sin-respuesta';
    return this.lentas() > 0 ? 'despertando' : 'listo';
  });

  despierto(): boolean {
    return Date.now() - this.ultimaRespuesta < VENTANA_DESPIERTO_MS;
  }

  respondio(): void {
    this.ultimaRespuesta = Date.now();
    this.agotado.set(false);
    this.quitarLimite();
  }

  /** Se acabaron los reintentos sin respuesta. Si otra petición sí contestó, el problema es de esa sola. */
  noRespondio(): void {
    if (!this.despierto()) this.agotado.set(true);
  }

  empiezaEspera(): void {
    this.lentas.update((n) => n + 1);
    this.limite ??= setTimeout(() => this.agotado.set(true), LIMITE_ARRANQUE_MS);
  }

  terminaEspera(): void {
    this.lentas.update((n) => Math.max(0, n - 1));
    if (this.lentas() === 0) this.quitarLimite();
  }

  private quitarLimite(): void {
    if (this.limite === null) return;
    clearTimeout(this.limite);
    this.limite = null;
  }
}
