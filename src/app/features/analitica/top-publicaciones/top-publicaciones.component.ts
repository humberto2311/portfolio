import { Component, Input, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FilaTopEstadistica } from '../../../core/models/estadisticas.model';

type ColumnaOrden = 'titulo' | 'tipo' | 'likes' | 'comentarios' | 'vistas' | 'interaccion';

interface ColumnaTabla {
  clave: ColumnaOrden;
  etiqueta: string;
  numerica: boolean;
}

@Component({
  selector: 'app-top-publicaciones',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './top-publicaciones.component.html',
  styleUrl: './top-publicaciones.component.scss'
})
export class TopPublicacionesComponent {

  private readonly filasInternas = signal<FilaTopEstadistica[]>([]);

  @Input() set filas(valor: FilaTopEstadistica[]) {
    this.filasInternas.set(valor ?? []);
  }

  get filas(): FilaTopEstadistica[] {
    return this.filasInternas();
  }

  readonly columnas: ColumnaTabla[] = [
    { clave: 'titulo', etiqueta: 'Título', numerica: false },
    { clave: 'tipo', etiqueta: 'Tipo', numerica: false },
    { clave: 'likes', etiqueta: 'Likes', numerica: true },
    { clave: 'comentarios', etiqueta: 'Comentarios', numerica: true },
    { clave: 'vistas', etiqueta: 'Vistas', numerica: true },
    { clave: 'interaccion', etiqueta: 'Interacción', numerica: true }
  ];

  readonly orden = signal<{ columna: ColumnaOrden; direccion: 'asc' | 'desc' }>({
    columna: 'interaccion',
    direccion: 'desc'
  });

  readonly ordenadas = computed<FilaTopEstadistica[]>(() => {
    const { columna, direccion } = this.orden();
    const factor = direccion === 'asc' ? 1 : -1;

    const valor = (fila: FilaTopEstadistica): number | string => {
      switch (columna) {
        case 'titulo':
          return fila.titulo.toLowerCase();
        case 'tipo':
          return fila.tipo;
        case 'likes':
          return fila.likes;
        case 'comentarios':
          return fila.comentarios;
        case 'vistas':
          return fila.vistas;
        default:
          return fila.likes + fila.comentarios;
      }
    };

    return [...this.filasInternas()].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      if (typeof va === 'string' || typeof vb === 'string') {
        return String(va).localeCompare(String(vb), 'es') * factor;
      }
      return (va - vb) * factor;
    });
  });

  ordenar(columna: ColumnaOrden): void {
    const actual = this.orden();
    if (actual.columna === columna) {
      this.orden.set({ columna, direccion: actual.direccion === 'asc' ? 'desc' : 'asc' });
      return;
    }
    this.orden.set({ columna, direccion: columna === 'titulo' || columna === 'tipo' ? 'asc' : 'desc' });
  }

  ariaSort(columna: ColumnaOrden): 'ascending' | 'descending' | 'none' {
    const actual = this.orden();
    if (actual.columna !== columna) return 'none';
    return actual.direccion === 'asc' ? 'ascending' : 'descending';
  }

  iconoOrden(columna: ColumnaOrden): string {
    const actual = this.orden();
    if (actual.columna !== columna) return 'fa-sort';
    return actual.direccion === 'asc' ? 'fa-sort-up' : 'fa-sort-down';
  }

  interaccion(fila: FilaTopEstadistica): number {
    return fila.likes + fila.comentarios;
  }
}
