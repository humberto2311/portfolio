import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AudienciaService } from '../../../core/services/audiencia.service';
import { ToastService } from '../../../core/services/toast.service';
import { SugerenciaUsuario, UserDirectoryService } from '../../../core/services/user-directory.service';

@Component({
  selector: 'app-mejores-amigos-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './mejores-amigos-modal.component.html',
  styleUrl: './mejores-amigos-modal.component.scss'
})
export class MejoresAmigosModalComponent implements OnInit {

  private audiencia = inject(AudienciaService);
  private directorio = inject(UserDirectoryService);
  private toast = inject(ToastService);

  readonly cerrar = output<void>();

  readonly red = signal<SugerenciaUsuario[]>([]);
  readonly busqueda = signal('');
  readonly cargando = signal(true);
  readonly ocupado = signal<string | null>(null);
  readonly amigos = this.audiencia.mejoresAmigos;

  readonly ids = computed(() => new Set(this.amigos().map((persona) => persona.usuarioId)));

  readonly candidatos = computed(() => {
    const consulta = this.busqueda().trim().toLowerCase();
    return this.red()
      .filter((persona) =>
        !consulta
        || persona.nombre.toLowerCase().includes(consulta)
        || (persona.username ?? '').toLowerCase().includes(consulta))
      .slice(0, 80);
  });

  ngOnInit(): void {
    this.directorio.cargarRed().subscribe((red) => this.red.set(red ?? []));
    this.audiencia.cargarMejoresAmigos().subscribe({
      next: () => this.cargando.set(false),
      error: () => this.cargando.set(false)
    });
  }

  esAmigo(usuarioId: string): boolean {
    return this.ids().has(usuarioId);
  }

  alternar(persona: SugerenciaUsuario): void {
    if (!persona.id || this.ocupado()) return;

    this.ocupado.set(persona.id);

    if (this.esAmigo(persona.id)) {
      this.audiencia.quitarMejorAmigo(persona.id).subscribe({
        next: () => {
          this.ocupado.set(null);
          this.toast.show(`${persona.nombre} ya no es mejor amigo`);
        },
        error: () => {
          this.ocupado.set(null);
          this.toast.show('No se pudo quitar de mejores amigos');
        }
      });
      return;
    }

    this.audiencia.agregarMejorAmigo(persona.id).subscribe({
      next: () => {
        this.ocupado.set(null);
        this.toast.show(`${persona.nombre} es mejor amigo`);
      },
      error: () => {
        this.ocupado.set(null);
        this.toast.show('No se pudo agregar a mejores amigos');
      }
    });
  }

  inicialesDe(nombre: string): string {
    const partes = (nombre || '?').replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }
}