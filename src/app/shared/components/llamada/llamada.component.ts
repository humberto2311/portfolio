import { Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LlamadaService } from '../../../core/services/llamada.service';
import { SidePanelService } from '../../../core/services/side-panel.service';
import { SalaYouTubeService } from '../../../core/services/sala-youtube.service';

@Component({
  selector: 'app-llamada',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './llamada.component.html',
  styleUrls: ['./llamada.component.scss'],
})
export class LlamadaComponent {
  readonly svc = inject(LlamadaService);
  private readonly panel = inject(SidePanelService);
  readonly sala = inject(SalaYouTubeService);
  private remotoVideoEl: HTMLVideoElement | null = null;
  private localVideoEl: HTMLVideoElement | null = null;

  @ViewChild('remotoVideo')
  set remotoVideo(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.remotoVideoEl = ref?.nativeElement ?? null;
    if (this.remotoVideoEl) this.remotoVideoEl.srcObject = this.svc.remotoStream();
  }

  @ViewChild('localVideo')
  set localVideo(ref: ElementRef<HTMLVideoElement> | undefined) {
    this.localVideoEl = ref?.nativeElement ?? null;
    if (this.localVideoEl) this.localVideoEl.srcObject = this.svc.localStream();
  }

  constructor() {
    effect(() => {
      const remoto = this.svc.remotoStream();
      if (this.remotoVideoEl) this.remotoVideoEl.srcObject = remoto;
      const local = this.svc.localStream();
      if (this.localVideoEl) this.localVideoEl.srcObject = local;
    });
  }

  avatarUrl(): string {
    const contacto = this.svc.contacto();
    if (!contacto) return '';
    return this.panel.buscarContacto(contacto.id)?.avatar || contacto.avatar || '';
  }

  iniciales(): string {
    const nombre = this.svc.contacto()?.name?.trim();
    if (!nombre) return '?';
    const partes = nombre.split(/\s+/);
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  tiempo(): string {
    const total = this.svc.segundos();
    const minutos = Math.floor(total / 60);
    const segundos = total % 60;
    return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
  }

  estadoTexto(): string {
    const estado = this.svc.estado();
    if (estado === 'llamando') return 'Llamando…';
    if (estado === 'conectada') return this.tiempo();
    return this.svc.esVideo() ? 'Videollamada entrante' : 'Llamada entrante';
  }

  aceptar(): void {
    void this.svc.aceptar();
  }

  rechazar(): void {
    this.svc.rechazar();
  }

  colgar(): void {
    this.svc.colgar();
  }

  /** Ver YouTube juntos desde la llamada: abre la sala del mismo chat (el reproductor queda sobre la llamada). */
  viendoJuntos(): boolean {
    const chat = this.svc.llamada()?.conversacionId;
    return !!chat && this.sala.unidaA() === chat;
  }

  alternarVerJuntos(): void {
    const chat = this.svc.llamada()?.conversacionId;
    if (!chat) return;
    if (this.viendoJuntos()) {
      this.sala.salir();
    } else {
      this.sala.unirse(chat);
    }
  }

  alternarSilencio(): void {
    this.svc.alternarSilencio();
  }

  alternarCamara(): void {
    this.svc.alternarCamara();
  }
}
