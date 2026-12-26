import { Component, ElementRef, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { NotificacionesService } from '../../../core/services/notificaciones.service';
import { ChatBadgeService } from '../../../core/services/chat-badge.service';
import { FUNCIONES } from '../../../core/config/funciones';

@Component({
  selector: 'app-chat-avisos-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './chat-avisos-panel.component.html',
  styleUrls: ['./chat-avisos-panel.component.scss'],
})
export class ChatAvisosPanelComponent implements OnInit {
  private svc = inject(NotificacionesService);
  private badge = inject(ChatBadgeService);
  private router = inject(Router);
  private elRef = inject(ElementRef);

  readonly titulo = FUNCIONES.llamadas ? 'Avisos de chat y llamadas' : 'Avisos de chat';
  readonly nota = FUNCIONES.llamadas ? 'Solo mensajes, zumbidos y llamadas' : 'Solo mensajes y zumbidos';

  readonly abierto = signal(false);
  readonly chat = this.svc.chat;
  readonly noLeidas = this.svc.chatNoLeidas;

  ngOnInit(): void {
    this.badge.cargar();
  }

  toggle(): void {
    const abrir = !this.abierto();
    this.abierto.set(abrir);
    if (abrir) {
      this.svc.cargarChat(false);
      this.svc.cargarContadorChat();
      this.badge.fijar(this.svc.chatNoLeidas());
    } else {
      this.badge.fijar(this.svc.chatNoLeidas());
    }
  }

  abrirAviso(n: any): void {
    this.svc.marcarLeidaChat(n);
    this.badge.fijar(this.svc.chatNoLeidas());
    const enlace = n.enlace || '/app/mensajes';
    this.abierto.set(false);
    this.router.navigateByUrl(enlace);
  }

  tiempo(iso: string): string {
    if (!iso) return '';
    const seg = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (seg < 60) return 'ahora';
    const min = Math.floor(seg / 60);
    if (min < 60) return `hace ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.floor(h / 24);
    return d < 7 ? `hace ${d} d` : new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elRef.nativeElement.contains(event.target)) this.abierto.set(false);
  }
}
