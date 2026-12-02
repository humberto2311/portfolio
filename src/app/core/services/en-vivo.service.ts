import { Injectable, NgZone, PLATFORM_ID, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenService } from './token.service';

/**
 * Conexión en vivo con el servidor (WebSocket + STOMP).
 *
 * <p>Se conecta sola cuando hay sesión y se desconecta al cerrarla. Las suscripciones
 * sobreviven a las reconexiones: si Render se duerme o se cae la red, al volver se
 * suscriben de nuevo sin que el componente tenga que hacer nada.</p>
 *
 * <p>El token va en la cabecera del CONNECT de STOMP (no en la URL), así no queda en
 * los logs del servidor ni del proxy.</p>
 */
@Injectable({ providedIn: 'root' })
export class EnVivoService {
  private readonly tokens = inject(TokenService);
  private readonly zona = inject(NgZone);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));

  /** true mientras el socket está abierto y autenticado. */
  readonly conectado = signal(false);

  private cliente: Client | null = null;
  private readonly oyentes = new Map<string, Set<(cuerpo: unknown) => void>>();
  private readonly suscripciones = new Map<string, StompSubscription>();

  constructor() {
    if (!this.navegador) return;

    effect(() => {
      if (this.tokens.autenticado()) {
        this.encender();
      } else {
        this.apagar();
      }
    }, { allowSignalWrites: true });
  }

  /**
   * Escucha un destino (por ejemplo `/topic/sala.<id>` o `/user/queue/zumbidos`).
   * Al desuscribirse del Observable se libera la suscripción en el servidor
   * cuando ya nadie más la usa.
   */
  escuchar<T>(destino: string): Observable<T> {
    return new Observable<T>((suscriptor) => {
      const oyente = (cuerpo: unknown) => this.zona.run(() => suscriptor.next(cuerpo as T));

      let lista = this.oyentes.get(destino);
      if (!lista) {
        lista = new Set();
        this.oyentes.set(destino, lista);
      }
      lista.add(oyente);
      this.suscribirEnServidor(destino);

      return () => {
        const actual = this.oyentes.get(destino);
        actual?.delete(oyente);
        if (actual && actual.size === 0) {
          this.oyentes.delete(destino);
          this.suscripciones.get(destino)?.unsubscribe();
          this.suscripciones.delete(destino);
        }
      };
    });
  }

  private encender(): void {
    if (this.cliente) return;

    const base = environment.apiUrl.replace(/\/+$/, '').replace(/^http/, 'ws');

    this.cliente = new Client({
      brokerURL: `${base}/ws`,
      reconnectDelay: 5000,
      heartbeatIncoming: 20000,
      heartbeatOutgoing: 20000,
      // Antes de cada (re)conexión se usa un token vigente: el de 15 min puede haber vencido.
      beforeConnect: async () => {
        if (this.tokens.porVencer(30)) {
          try {
            await firstValueFrom(this.tokens.renovar());
          } catch {
            // Sin sesión: el effect apaga el cliente al quedar autenticado = false.
          }
        }
        const token = this.tokens.token();
        if (this.cliente) {
          this.cliente.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
        }
      },
      onConnect: () => {
        this.zona.run(() => this.conectado.set(true));
        this.suscripciones.clear();
        for (const destino of this.oyentes.keys()) {
          this.suscribirEnServidor(destino);
        }
      },
      onWebSocketClose: () => this.zona.run(() => this.conectado.set(false)),
      onStompError: () => this.zona.run(() => this.conectado.set(false)),
      debug: () => {}
    });

    // Fuera de la zona de Angular: los latidos del socket no deben disparar detección de cambios.
    this.zona.runOutsideAngular(() => this.cliente?.activate());
  }

  private apagar(): void {
    const cliente = this.cliente;
    this.cliente = null;
    this.suscripciones.clear();
    this.conectado.set(false);
    void cliente?.deactivate();
  }

  private suscribirEnServidor(destino: string): void {
    const cliente = this.cliente;
    if (!cliente?.connected || this.suscripciones.has(destino)) return;

    const suscripcion = cliente.subscribe(destino, (mensaje: IMessage) => {
      let cuerpo: unknown;
      try {
        cuerpo = JSON.parse(mensaje.body);
      } catch {
        return;
      }
      for (const oyente of this.oyentes.get(destino) ?? []) {
        oyente(cuerpo);
      }
    });
    this.suscripciones.set(destino, suscripcion);
  }
}
