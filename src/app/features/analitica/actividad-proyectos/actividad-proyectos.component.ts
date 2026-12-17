import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NotificacionDto } from '../../../core/models/notificacion.model';
import { NotificacionesService } from '../../../core/services/notificaciones.service';

@Component({
  selector: 'app-actividad-proyectos',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './actividad-proyectos.component.html',
  styleUrl: './actividad-proyectos.component.scss'
})
export class ActividadProyectosComponent implements OnInit {

  private notificaciones = inject(NotificacionesService);

  readonly items = signal<NotificacionDto[]>([]);
  readonly cargando = signal(true);
  readonly error = signal(false);
  readonly hayMas = signal(false);
  readonly cursor = signal<string | null>(null);

  ngOnInit(): void {
    this.recargar();
  }

  recargar(): void {
    this.cargando.set(true);
    this.error.set(false);

    this.notificaciones.listarPorCategoria('PROYECTOS', null, 10).subscribe({
      next: (pagina) => {
        this.items.set(pagina.items ?? []);
        this.hayMas.set(!!pagina.hayMas);
        this.cursor.set(pagina.siguienteCursor ?? null);
        this.cargando.set(false);
      },
      error: () => {
        this.error.set(true);
        this.cargando.set(false);
      }
    });
  }

  cargarMas(): void {
    if (!this.hayMas() || this.cargando()) return;
    this.cargando.set(true);

    this.notificaciones.listarPorCategoria('PROYECTOS', this.cursor(), 10).subscribe({
      next: (pagina) => {
        const actuales = this.items();
        const ids = new Set(actuales.map((n) => n.id));
        const nuevos = (pagina.items ?? []).filter((n) => !ids.has(n.id));
        this.items.set([...actuales, ...nuevos]);
        this.hayMas.set(!!pagina.hayMas);
        this.cursor.set(pagina.siguienteCursor ?? null);
        this.cargando.set(false);
      },
      error: () => {
        this.cargando.set(false);
      }
    });
  }

  icono(tipo: string): string {
    switch (tipo) {
      case 'LIKE':
        return 'fa-solid fa-heart';
      case 'COMENTARIO':
        return 'fa-solid fa-comment';
      case 'VISTA_PROYECTO':
      case 'VISTAS_PROYECTO':
        return 'fa-solid fa-eye';
      case 'ACTIVIDAD_PROYECTO_SEGUIDO':
        return 'fa-solid fa-bell';
      case 'PROYECTO_ACTUALIZADO':
        return 'fa-solid fa-pen';
      default:
        return 'fa-solid fa-circle-info';
    }
  }

  claseIcono(tipo: string): string {
    switch (tipo) {
      case 'LIKE':
        return 'like';
      case 'COMENTARIO':
        return 'comentario';
      case 'VISTA_PROYECTO':
      case 'VISTAS_PROYECTO':
        return 'vista';
      case 'ACTIVIDAD_PROYECTO_SEGUIDO':
        return 'seguido';
      default:
        return 'general';
    }
  }

  tiempoRelativo(iso: string | null | undefined): string {
    if (!iso) return '';
    const fecha = new Date(iso);
    const ms = Date.now() - fecha.getTime();
    if (Number.isNaN(ms)) return '';
    const minutos = Math.floor(ms / 60000);
    if (minutos < 1) return 'ahora';
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias === 1) return 'hace 1 día';
    if (dias < 30) return `hace ${dias} días`;
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }

  enlaceInterno(enlace: string | null | undefined): boolean {
    return !!enlace && enlace.startsWith('/app/');
  }
}
