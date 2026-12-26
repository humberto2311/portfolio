import { Component, ElementRef, HostListener, effect, inject, signal } from '@angular/core';
import { NotasPersonasService } from '../../../core/services/notas-personas.service';
import { take } from 'rxjs/operators';
import { SidePanelService } from '../../../core/services/side-panel.service';
import { ZumbidoService } from '../../../core/services/zumbido.service';
import { ChatService } from '../../../core/services/chat.service';
import { SalaYouTubeService } from '../../../core/services/sala-youtube.service';
import { LlamadaService } from '../../../core/services/llamada.service';
import { FloatingButtonsComponent } from './components/floating-buttons/floating-buttons.component';
import { ContactsListComponent } from './components/contacts-list/contacts-list.component';
import { ChatViewComponent } from './components/chat-view/chat-view.component';
import { ChatAvisosPanelComponent } from '../chat-avisos-panel/chat-avisos-panel.component';
import { FUNCIONES } from '../../../core/config/funciones';

@Component({
  selector: 'app-side-panel',
  standalone: true,
  imports: [FloatingButtonsComponent, ContactsListComponent, ChatViewComponent, ChatAvisosPanelComponent], 
  templateUrl: './side-panel.component.html',
  styleUrls: ['./side-panel.component.scss'],
})
export class SidePanelComponent {

  readonly funciones = FUNCIONES;
  readonly sala = inject(SalaYouTubeService);

  constructor() {
    if (!FUNCIONES.youtube) return;

    // Con un chat aceptado abierto se sigue su sala, para avisar si el otro puso un video.
    effect(() => {
      const contacto = this.svc.activeContact();
      const enChat = this.svc.activeView() === 'chat';
      this.sala.observar(enChat && contacto?.estado === 'ACEPTADA' ? contacto.conversationId : null);
    }, { allowSignalWrites: true });
  }

  // ---------- Botón único de llamada ----------
  // Toque = llamada de voz. Mantener presionado (o clic derecho / tecla de menú) = elegir voz o video.

  /** Menú "Llamada de voz / Videollamada" abierto. */
  readonly menuLlamada = signal(false);
  private readonly host = inject(ElementRef<HTMLElement>);
  private temporizadorPulsacion: ReturnType<typeof setTimeout> | null = null;
  /** Hubo pulsación larga: el "click" que llega al soltar no debe llamar. */
  private abrioPorPulsacion = false;
  private static readonly PULSACION_LARGA_MS = 450;

  pulsarLlamada(evento: PointerEvent): void {
    if (evento.button !== 0 || !this.puedeLlamar() || this.llamada.ocupado()) return;
    this.abrioPorPulsacion = false;
    this.cancelarPulsacion();
    this.temporizadorPulsacion = setTimeout(() => {
      this.temporizadorPulsacion = null;
      this.abrioPorPulsacion = true;
      this.menuLlamada.set(true);
      navigator.vibrate?.(15);
    }, SidePanelComponent.PULSACION_LARGA_MS);
  }

  cancelarPulsacion(): void {
    if (this.temporizadorPulsacion) {
      clearTimeout(this.temporizadorPulsacion);
      this.temporizadorPulsacion = null;
    }
  }

  /** Clic o Enter: llamada de voz, salvo que el clic venga de soltar una pulsación larga. */
  tocarLlamada(): void {
    this.cancelarPulsacion();
    if (this.abrioPorPulsacion) {
      this.abrioPorPulsacion = false;
      return;
    }
    if (this.menuLlamada()) {
      this.menuLlamada.set(false);
      return;
    }
    this.llamar('AUDIO');
  }

  /** Clic derecho, tecla de menú o Shift+F10: el mismo menú, para quien no puede mantener presionado. */
  abrirMenuLlamada(evento?: Event): void {
    evento?.preventDefault();
    this.cancelarPulsacion();
    if (!this.puedeLlamar() || this.llamada.ocupado()) return;
    this.menuLlamada.set(true);
  }

  elegirLlamada(tipo: 'AUDIO' | 'VIDEO'): void {
    this.menuLlamada.set(false);
    this.llamar(tipo);
  }

  @HostListener('document:pointerdown', ['$event'])
  cerrarMenuFuera(evento: PointerEvent): void {
    if (!this.menuLlamada()) return;
    const dentro = (evento.target as HTMLElement | null)?.closest('.llamada-combo');
    if (!dentro || !this.host.nativeElement.contains(dentro)) this.menuLlamada.set(false);
  }

  @HostListener('document:keydown.escape')
  cerrarMenuConEscape(): void {
    this.menuLlamada.set(false);
  }

  puedeLlamar(): boolean {
    const contacto = this.svc.activeContact();
    if (!contacto || contacto.isAi || !contacto.conversationId) return false;
    if (contacto.tipo && contacto.tipo !== 'PERSONAL') return false;
    return contacto.estado === 'ACEPTADA';
  }

  llamar(tipo: 'AUDIO' | 'VIDEO'): void {
    const contacto = this.svc.activeContact();
    if (!contacto?.conversationId || !this.puedeLlamar() || this.llamada.ocupado()) return;
    void this.llamada.iniciar(contacto.conversationId, tipo, {
      id: contacto.id,
      name: contacto.name,
      avatar: contacto.avatar || '',
    });
  }

  enviarZumbido(): void {
    const contacto = this.svc.activeContact();
    const conversacionId = contacto?.conversationId;

    if (!conversacionId || this.zumbido.enEspera) return;

    this.zumbido.enviar(contacto?.name ?? '');
    this.svc.agregarZumbido(true);

    this.chat
      .zumbido(conversacionId)
      .pipe(take(1))
      .subscribe({
        error: () => this.zumbido.espera.set(0),
      });
  }


  private readonly notas = inject(NotasPersonasService);

  notaDe(contact: { id: string } | null): string {
    if (!contact) return '';

    this.notas.pedir(contact.id);

    return this.notas.nota(contact.id);
  }
  svc = inject(SidePanelService);
  readonly zumbido = inject(ZumbidoService);
  readonly llamada = inject(LlamadaService);
  private readonly chat = inject(ChatService);

  /**
   * Dos estados: la ventana (420 px, con el fondo a la vista), o pantalla
   * completa. La X de la cabecera solo actúa dentro de un chat/PDF, así que
   * nunca deja el panel sin salida.
   */
  /** Sin leer, para el contador rojo del título (como Instagram). */
  get sinLeer(): number {
    return this.svc.sinLeer();
  }

  get ampliado(): boolean {
    return !this.svc.modoVentana();
  }

  alternarAmpliado(): void {
    this.svc.alternarModoVentana();
  }

  volverAMensajes(): void {
    this.svc.volverAMensajes();
  }
}