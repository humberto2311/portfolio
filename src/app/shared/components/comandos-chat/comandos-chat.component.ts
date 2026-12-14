import { Component, DestroyRef, Input, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { BotComando, CatalogoComandos, ComandoDefinicion } from '../../../core/models/comando.model';
import { ComandosService } from '../../../core/services/comandos.service';

@Component({
  selector: 'app-comandos-chat',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './comandos-chat.component.html',
  styleUrls: ['./comandos-chat.component.scss']
})
export class ComandosChatComponent implements OnInit {
  @Input() conversacionId: string | null = null;
  @Input() compacto = false;

  readonly cerrar = output<void>();
  readonly usar = output<string>();
  readonly probar = output<string>();

  private comandos = inject(ComandosService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly bots = signal<BotComando[]>([]);
  readonly definiciones = signal<Record<string, ComandoDefinicion>>({});
  readonly botAbierto = signal<string | null>(null);

  readonly ejemplosIa = [
    '¿qué tengo esta semana?',
    'agenda una reunión mañana a las 10',
    'busca correos de Juan',
    'crea una hoja con mis equipos'
  ];

  ngOnInit(): void {
    this.cargarBots();
    this.cargarGuia();
  }

  definicion(nombre: string): ComandoDefinicion | undefined {
    return this.definiciones()[nombre];
  }

  alternarDetalle(botId: string): void {
    this.botAbierto.set(this.botAbierto() === botId ? null : botId);
  }

  alternarBot(bot: BotComando): void {
    const activo = !bot.activo;

    this.comandos.cambiarBot(bot.id, activo, this.conversacionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.cargarBots(),
        error: () => this.cargarBots()
      });
  }

  usarComando(comando: string): void {
    this.usar.emit(comando.includes(' ') ? comando : comando + ' ');
  }

  pedirIa(ejemplo: string): void {
    this.probar.emit('@ia ' + ejemplo);
  }

  verComandos(): void {
    void this.router.navigate(['/app/ajustes'], { queryParams: { tab: 'comandos' } });
  }

  private cargarBots(): void {
    this.comandos.getBots(this.conversacionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (bots) => this.bots.set(bots),
        error: () => this.bots.set([])
      });
  }

  private cargarGuia(): void {
    this.comandos.getGuia()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (guia: CatalogoComandos) => {
          const mapa: Record<string, ComandoDefinicion> = {};
          for (const comando of guia.comandos) mapa[comando.nombre] = comando;
          this.definiciones.set(mapa);
        },
        error: () => this.definiciones.set({})
      });
  }
}
