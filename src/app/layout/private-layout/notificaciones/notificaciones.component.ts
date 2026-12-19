import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { NotificacionesService } from '../../../core/services/notificaciones.service';
import { NotificacionItemComponent } from '../../../shared/components/notificacion-item/notificacion-item.component';

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [CommonModule, NotificacionItemComponent],
  templateUrl: './notificaciones.component.html',
  styleUrls: ['./notificaciones.component.scss'],
})
export class NotificacionesComponent implements OnInit, OnDestroy {
  readonly modo = input<'barra' | 'riel'>('barra');

  private router = inject(Router);
  private elRef = inject(ElementRef);
  readonly svc = inject(NotificacionesService);

  abierto = signal(false);
  soloNoLeidas = signal(false);

  readonly total = this.svc.noLeidas;
  readonly lista = computed(() =>
    this.svc.generales().filter((n) => n.tipo !== 'RESUMEN_30_DIAS' && this.svc.esVisibleEnContexto(n))
  );

  private intervalo?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.svc.iniciarEnVivo();
    this.svc.cargarContador();
    this.svc.cargarResumen30();
    this.svc.cargarGenerales(true);
    this.intervalo = setInterval(() => this.svc.cargarContador(), 60_000);
  }

  ngOnDestroy(): void {
    if (this.intervalo) clearInterval(this.intervalo);
  }

  toggle(): void {
    const abrir = !this.abierto();
    this.abierto.set(abrir);
    if (abrir) {
      this.svc.cargarGenerales(true, this.soloNoLeidas());
      this.svc.cargarResumen30();
      this.svc.cargarContador();
    }
  }

  cambiarFiltro(): void {
    this.soloNoLeidas.update((v) => !v);
    this.svc.cargarGenerales(true, this.soloNoLeidas());
  }

  marcarTodas(): void {
    this.svc.marcarTodasLeidas();
  }

  cargarMas(): void {
    this.svc.cargarGenerales(false, this.soloNoLeidas());
  }

  verTodas(): void {
    this.abierto.set(false);
    this.router.navigateByUrl('/app/notificaciones');
  }

  abrirPreferencias(): void {
    this.abierto.set(false);
    this.router.navigateByUrl('/app/notificaciones?tab=preferencias');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elRef.nativeElement.contains(event.target)) {
      this.abierto.set(false);
    }
  }
}
