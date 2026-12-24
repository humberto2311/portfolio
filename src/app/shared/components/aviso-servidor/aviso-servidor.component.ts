import { Component, inject } from '@angular/core';
import { ServidorService } from '../../../core/services/servidor.service';

/** Aviso flotante mientras el backend arranca. No tapa la página ni bloquea clics. */
@Component({
  selector: 'app-aviso-servidor',
  standalone: true,
  template: `
    <div class="aviso" role="status" aria-live="polite" [class.aviso--visible]="servidor.despertando()">
      @if (servidor.despertando()) {
        <span class="aviso__giro" aria-hidden="true"></span>
        <span>Conectando con el servidor. La primera vez puede tardar hasta un minuto.</span>
      }
    </div>
  `,
  styles: [`
    .aviso {
      position: fixed;
      left: 50%;
      bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
      z-index: 6000;
      display: none;
      align-items: center;
      gap: 0.6rem;
      width: max-content;
      max-width: calc(100vw - 2rem);
      padding: 0.65rem 0.95rem;
      border: 1px solid var(--border-soft);
      border-radius: 12px;
      background: var(--bg-elevated);
      color: var(--text-primary);
      font-size: 0.85rem;
      line-height: 1.35;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      transform: translateX(-50%);
      pointer-events: none;
    }
    .aviso--visible { display: flex; }
    .aviso__giro {
      flex: none;
      width: 14px;
      height: 14px;
      border: 2px solid var(--border-soft);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: aviso-giro 0.8s linear infinite;
    }
    @keyframes aviso-giro { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .aviso__giro { animation-duration: 3s; } }
  `]
})
export class AvisoServidorComponent {
  readonly servidor = inject(ServidorService);
}
