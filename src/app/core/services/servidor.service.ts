import { Injectable, computed, signal } from '@angular/core';

/** Una respuesta más reciente que esto quiere decir que el servidor está despierto. */
const VENTANA_DESPIERTO_MS = 10 * 60 * 1000;

/**
 * Estado del backend visto desde el navegador.
 *
 * En el plan gratuito, el servidor se duerme tras un rato sin visitas y la primera petición
 * puede tardar cerca de un minuto. Sin avisar, la web parece rota.
 */
@Injectable({ providedIn: 'root' })
export class ServidorService {
  private readonly lentas = signal(0);
  private ultimaRespuesta = 0;

  /** Hay peticiones esperando a que el servidor arranque. */
  readonly despertando = computed(() => this.lentas() > 0);

  despierto(): boolean {
    return Date.now() - this.ultimaRespuesta < VENTANA_DESPIERTO_MS;
  }

  respondio(): void {
    this.ultimaRespuesta = Date.now();
  }

  empiezaEspera(): void {
    this.lentas.update((n) => n + 1);
  }

  terminaEspera(): void {
    this.lentas.update((n) => Math.max(0, n - 1));
  }
}
