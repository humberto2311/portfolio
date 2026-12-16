import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VISIBILIDADES, VisibilidadContenido } from '../../../core/models/privacidad.model';
import {
  SugerenciaUsuario,
  UserDirectoryService,
} from '../../../core/services/user-directory.service';

@Component({
  selector: 'app-audiencia-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './audiencia-modal.component.html',
  styleUrl: './audiencia-modal.component.scss'
})
export class AudienciaModalComponent implements OnInit {

  private directorio = inject(UserDirectoryService);

  @Input() visibilidad: VisibilidadContenido = 'PUBLICO';
  @Input() permitidos: string[] = [];
  @Input() excluidos: string[] = [];

  @Output() cerrar = new EventEmitter<void>();
  @Output() confirmar = new EventEmitter<{
    visibilidad: VisibilidadContenido;
    permitidos: string[];
    excluidos: string[];
  }>();

  readonly opciones = VISIBILIDADES;
  readonly elegida = signal<VisibilidadContenido>('PUBLICO');
  readonly permitidosLocales = signal<string[]>([]);
  readonly excluidosLocales = signal<string[]>([]);
  readonly busqueda = signal('');
  readonly red = signal<SugerenciaUsuario[]>([]);
  readonly error = signal('');

  readonly requiereLista = computed(() => this.elegida() === 'SOLO_LISTA' || this.elegida() === 'PRIVADO');

  readonly personas = computed(() => {
    const consulta = this.busqueda().trim().toLowerCase();
    const ya = new Set([...this.permitidosLocales(), ...this.excluidosLocales()]);
    return this.red()
      .filter((persona) => !!persona.id && !ya.has(persona.id))
      .filter((persona) =>
        !consulta
        || persona.nombre.toLowerCase().includes(consulta)
        || (persona.username ?? '').toLowerCase().includes(consulta)
      )
      .slice(0, 30);
  });

  constructor() {
    queueMicrotask(() => {
      this.elegida.set(this.visibilidad);
      this.permitidosLocales.set([...this.permitidos]);
      this.excluidosLocales.set([...this.excluidos]);
    });
  }

  ngOnInit(): void {
    this.directorio.cargarRed().subscribe((red) => this.red.set(red ?? []));
  }

  elegir(valor: VisibilidadContenido) {
    this.elegida.set(valor);
    this.error.set('');
  }

  agregarPersona(id: string, modo: 'PERMITIDO' | 'EXCLUIDO') {
    if (!id) return;

    if (modo === 'PERMITIDO') {
      this.permitidosLocales.update((lista) => lista.includes(id) ? lista : [...lista, id]);
      this.excluidosLocales.update((lista) => lista.filter((valor) => valor !== id));
    } else {
      this.excluidosLocales.update((lista) => lista.includes(id) ? lista : [...lista, id]);
      this.permitidosLocales.update((lista) => lista.filter((valor) => valor !== id));
    }

    this.error.set('');
  }

  quitar(modo: 'PERMITIDO' | 'EXCLUIDO', id: string) {
    if (modo === 'PERMITIDO') {
      this.permitidosLocales.update((lista) => lista.filter((valor) => valor !== id));
    } else {
      this.excluidosLocales.update((lista) => lista.filter((valor) => valor !== id));
    }
  }

  nombre(id: string): string {
    return this.red().find((persona) => persona.id === id)?.nombre ?? id;
  }

  aplicar() {
    if (this.requiereLista() && this.permitidosLocales().length === 0) {
      this.error.set('Elige al menos una persona para esta visibilidad.');
      return;
    }

    this.confirmar.emit({
      visibilidad: this.elegida(),
      permitidos: this.permitidosLocales(),
      excluidos: this.excluidosLocales()
    });
  }
}