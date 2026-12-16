import { Component, effect, inject, signal } from '@angular/core';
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

@Component({
  selector: 'app-side-panel',
  standalone: true,
  imports: [FloatingButtonsComponent, ContactsListComponent, ChatViewComponent, ChatAvisosPanelComponent], 
  templateUrl: './side-panel.component.html',
  styleUrls: ['./side-panel.component.scss'],
})
export class SidePanelComponent {

  readonly sala = inject(SalaYouTubeService);

  constructor() {
    // Con un chat aceptado abierto se sigue su sala, para avisar si el otro puso un video.
    effect(() => {
      const contacto = this.svc.activeContact();
      const enChat = this.svc.activeView() === 'chat';
      this.sala.observar(enChat && contacto?.estado === 'ACEPTADA' ? contacto.conversationId : null);
    }, { allowSignalWrites: true });
  }

  /** Abre el reproductor en modo sala: lo que se ponga ahí lo ve también la otra persona. */
  verJuntos(): void {
    const conversacionId = this.svc.activeContact()?.conversationId;
    if (!conversacionId) return;

    if (this.sala.unidaA() === conversacionId) {
      this.sala.salir();
      return;
    }
    this.sala.unirse(conversacionId);
  }

  puedeVerJuntos(): boolean {
    const contacto = this.svc.activeContact();
    return !!contacto?.conversationId && contacto.estado === 'ACEPTADA';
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