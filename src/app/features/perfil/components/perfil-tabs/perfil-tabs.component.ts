import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TabId } from '../../../../core/models/perfil.model';
import { FUNCIONES } from '../../../../core/config/funciones';

interface Pestana {
  id: TabId;
  label: string;
  icon: string;
  soloPc?: boolean;
}

@Component({
  selector: 'app-perfil-tabs',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './perfil-tabs.component.html',
  styleUrls: ['./perfil-tabs.component.scss']
})
export class PerfilTabsComponent {
  @Input({ required: true }) tabActiva!: TabId;
  @Input() mostrarEmpresa = false;
  @Output() tabChanged = new EventEmitter<TabId>();

  tabs: Pestana[] = ([
    { id: 'publicaciones', label: 'Publicaciones', icon: 'fa-newspaper' },
    { id: 'informacion',   label: 'Información',   icon: 'fa-circle-info' },
    { id: 'fotos',         label: 'Fotos',         icon: 'fa-images' },
    { id: 'amigos',        label: 'Contactos',     icon: 'fa-users', soloPc: true },
    { id: 'enlaces',       label: 'Enlaces',       icon: 'fa-link' }
  ] as Pestana[]).filter((tab) => FUNCIONES.publicaciones || tab.id !== 'publicaciones');

  get listaTabs(): Pestana[] {
    return this.mostrarEmpresa
      ? [...this.tabs, { id: 'empresa', label: 'Mi empresa', icon: 'fa-building' }]
      : this.tabs;
  }

  seleccionar(id: TabId): void {
    if (id !== this.tabActiva) this.tabChanged.emit(id);
  }
}