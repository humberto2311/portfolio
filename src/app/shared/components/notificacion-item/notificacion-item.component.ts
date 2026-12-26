import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { of, catchError } from 'rxjs';
import { NotificacionDto, ResumenMetrica } from '../../../core/models/notificacion.model';
import { GrupoEstados } from '../../../core/models/estado.model';
import { NotificacionesService } from '../../../core/services/notificaciones.service';
import { ConnectionService } from '../../../core/services/connection.service';
import { EstadosService } from '../../../core/services/estados.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { FUNCIONES } from '../../../core/config/funciones';
import { NotificacionRecursoModalComponent } from '../notificacion-recurso-modal/notificacion-recurso-modal.component';
import { resolverRecursoNotificacion } from '../notificacion-recurso-modal/notificacion-recurso.util';
import { EstadosVisorComponent } from '../../../features/estados/estados-visor.component';

@Component({
  selector: 'app-notificacion-item',
  standalone: true,
  imports: [CommonModule, NotificacionRecursoModalComponent, EstadosVisorComponent],
  templateUrl: './notificacion-item.component.html',
  styleUrls: ['./notificacion-item.component.scss'],
})
export class NotificacionItemComponent implements OnInit {
  @Input({ required: true }) notificacion!: NotificacionDto;
  @Input() compacta = false;
  @Output() cambio = new EventEmitter<void>();
  @Output() cerrar = new EventEmitter<void>();

  private router = inject(Router);
  private service = inject(NotificacionesService);
  private conexiones = inject(ConnectionService);
  private estadosSvc = inject(EstadosService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  readonly modalAbierto = signal(false);
  readonly visorEstadoAbierto = signal(false);
  readonly grupoEstado = signal<GrupoEstados | null>(null);
  readonly siguiendo = signal(false);
  readonly cargandoSeguir = signal(false);
  readonly seguimientoListo = signal(false);

  ngOnInit(): void {
    if (this.notificacion.tipo === 'NUEVO_SEGUIDOR' && this.puedeSeguir) {
      this.cargarSeguimiento();
    }
    this.cargarEstadoActor();
  }

  get esResumen(): boolean {
    return this.notificacion.tipo === 'RESUMEN_30_DIAS';
  }

  get acciones(): Array<{ id?: string; etiqueta: string; estilo?: string; url: string }> {
    const lista = this.notificacion.datos?.['acciones'];
    return Array.isArray(lista) ? lista.filter((a: any) => a && a.url && a.etiqueta) : [];
  }

  get metricas(): ResumenMetrica[] {
    const m = this.notificacion.datos?.['metricas'];
    if (Array.isArray(m)) return m as ResumenMetrica[];
    if (m && typeof m === 'object') {
      const etiquetas: Record<string, { etiqueta: string; icono: string }> = {
        visitas: { etiqueta: 'Visitas al perfil', icono: 'fa-solid fa-eye' },
        toques: { etiqueta: 'Toques NFC', icono: 'fa-solid fa-id-card' },
        vistas: { etiqueta: 'Vistas de proyectos', icono: 'fa-solid fa-diagram-project' },
        seguidores: { etiqueta: 'Nuevos seguidores', icono: 'fa-solid fa-user-plus' },
      };
      return Object.entries(m).map(([clave, valor]) => ({
        clave,
        etiqueta: etiquetas[clave]?.etiqueta ?? clave,
        icono: etiquetas[clave]?.icono ?? 'fa-solid fa-chart-simple',
        valor: Number(valor) || 0,
      }));
    }
    return [];
  }

  get serie(): number[] {
    const s = this.notificacion.datos?.['visitasPorDia'];
    return Array.isArray(s) ? s.map((v) => Number(v) || 0) : [];
  }

  get maxSerie(): number {
    return Math.max(1, ...this.serie);
  }

  get avatarUrl(): string | null {
    return this.notificacion.actorAvatarUrl;
  }

  get nombreActor(): string {
    const n = this.notificacion;
    if (n.actorNombre?.trim()) return n.actorNombre.trim();
    if (n.actorUsername?.trim()) return '@' + n.actorUsername.trim();
    return '';
  }

  get iniciales(): string {
    const nombre = this.nombreActor || this.notificacion.titulo || '?';
    const partes = nombre.replace(/^@/, '').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return '?';
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  get destinoActor(): string | null {
    return this.notificacion.actorUsername || this.notificacion.actorId || null;
  }

  get puedeIrAlPerfil(): boolean {
    return !!this.destinoActor;
  }

  get puedeSeguir(): boolean {
    const actorId = this.notificacion.actorId;
    if (!actorId) return false;
    const yo = this.auth.currentUser()?.id;
    return !yo || String(yo) !== String(actorId);
  }

  get etiquetaSeguir(): string {
    if (this.cargandoSeguir()) return '…';
    if (!this.seguimientoListo()) return 'Seguir';
    return this.siguiendo() ? 'Siguiendo' : 'Seguir de vuelta';
  }

  get tieneHistoria(): boolean {
    return (this.grupoEstado()?.estados.length ?? 0) > 0;
  }

  get mostrarAnillo(): boolean {
    return this.tieneHistoria;
  }

  get miniaturaUrl(): string | null {
    if (this.esResumen) return null;
    const p = this.notificacion.datos?.['previewUrl'];
    return typeof p === 'string' && p.trim() ? p.trim() : null;
  }

  get mostrarThumbIcono(): boolean {
    if (this.esResumen || this.mostrarBotonSeguir || this.miniaturaUrl) return false;
    return this.notificacion.tipo !== 'NUEVO_SEGUIDOR';
  }

  get mostrarBotonSeguir(): boolean {
    return this.notificacion.tipo === 'NUEVO_SEGUIDOR' && this.puedeSeguir;
  }

  get etiquetaRecurso(): string {
    const r = this.notificacion.datos?.['recurso'];
    if (typeof r === 'string' && r.trim()) return r.trim();
    return 'publicación';
  }

  get textoAccion(): string {
    const n = this.notificacion;
    const d = n.datos || {};
    const recurso = this.etiquetaRecurso;
    switch (n.tipo) {
      case 'LIKE': {
        if (recurso === 'comentario') return 'reaccionó a tu comentario.';
        if (n.contador > 1) {
          return `y ${n.contador - 1} persona${n.contador - 1 === 1 ? '' : 's'} más reaccionaron a tu ${recurso}.`;
        }
        return `reaccionó a tu ${recurso}.`;
      }
      case 'COMENTARIO': {
        const extracto = typeof d['extracto'] === 'string' ? d['extracto'].trim() : '';
        return extracto ? `comentó: ${extracto}` : `comentó en tu ${recurso}.`;
      }
      case 'NUEVO_SEGUIDOR':
        return 'empezó a seguirte.';
      case 'SOLICITUD_COMPARTIDO':
        return 'quiere compartir una publicación contigo.';
      case 'PROYECTO_ACTUALIZADO': {
        const accion = d['accion'];
        const nombre = d['proyectoNombre'];
        if (accion && nombre) return `${accion} en ${nombre}.`;
        if (accion) return `${accion}.`;
        return n.cuerpo || n.titulo;
      }
      case 'TOQUE_NFC':
        return 'te envió un toque NFC.';
      case 'SEGURIDAD_SESION':
        return 'nuevo inicio de sesión detectado.';
      case 'MENSAJE':
        return 'te envió un mensaje.';
      case 'LLAMADA_PERDIDA':
        return 'te llamó y no respondiste.';
      case 'MENSAJE_PROGRAMADO_FALLIDO':
        return 'tu mensaje programado no se pudo enviar.';
      default:
        return n.cuerpo || n.titulo;
    }
  }

  get textoSecundario(): string {
    const n = this.notificacion;
    const d = n.datos || {};
    if (n.tipo === 'SOLICITUD_COMPARTIDO' && d['mensaje']) return String(d['mensaje']);
    if (!this.nombreActor) return n.cuerpo || '';
    if (n.tipo === 'COMENTARIO') return '';
    if (n.tipo === 'LIKE') return d['extracto'] ? `“${d['extracto']}”` : '';
    if (n.tipo === 'TOQUE_NFC') return n.cuerpo || '';
    if (n.tipo === 'PROYECTO_ACTUALIZADO') return '';
    if (n.tipo === 'NUEVO_SEGUIDOR') return '';
    if (n.tipo === 'SEGURIDAD_SESION') return n.cuerpo || '';
    if (n.cuerpo && !this.textoAccion.includes(n.cuerpo)) return n.cuerpo;
    return '';
  }

  get esComentario(): boolean {
    return this.notificacion.tipo === 'COMENTARIO';
  }

  icono(): string {
    const mapa: Record<string, string> = {
      LIKE: 'fa-solid fa-heart',
      COMENTARIO: 'fa-solid fa-comment-dots',
      NUEVO_SEGUIDOR: 'fa-solid fa-user-plus',
      SOLICITUD_COMPARTIDO: 'fa-solid fa-share-nodes',
      COMPARTIDO_RESUELTO: 'fa-solid fa-share-nodes',
      PROYECTO_ACTUALIZADO: 'fa-solid fa-diagram-project',
      VACANTE_EXTERNA: 'fa-solid fa-briefcase',
      RESUMEN_VACANTES: 'fa-solid fa-briefcase',
      TOQUE_NFC: 'fa-solid fa-id-card',
      SEGURIDAD_SESION: 'fa-solid fa-shield-halved',
      RESUMEN_30_DIAS: 'fa-solid fa-chart-line',
      MENSAJE: 'fa-solid fa-comment',
      LLAMADA_PERDIDA: 'fa-solid fa-phone-slash',
      MENSAJE_PROGRAMADO_FALLIDO: 'fa-solid fa-clock-rotate-left',
    };
    return mapa[this.notificacion.tipo] ?? 'fa-solid fa-bell';
  }

  tiempo(iso: string): string {
    if (!iso) return '';
    const fecha = new Date(iso);
    const seg = Math.max(0, Math.floor((Date.now() - fecha.getTime()) / 1000));
    if (seg < 60) return 'ahora';
    const min = Math.floor(seg / 60);
    if (min < 60) return `hace ${min} min`;
    const horas = Math.floor(min / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias < 7) return `hace ${dias} d`;
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }

  private abreModal(): boolean {
    if (this.notificacion.tipo !== 'LIKE' && this.notificacion.tipo !== 'COMENTARIO') return false;
    return !!resolverRecursoNotificacion(this.notificacion);
  }

  abrir(): void {
    if (this.esResumen) {
      this.service.marcarLeida(this.notificacion);
      this.irAPanel();
      return;
    }
    this.service.marcarLeida(this.notificacion);
    if (this.abreModal()) {
      this.modalAbierto.set(true);
      this.cambio.emit();
      return;
    }
    if (this.notificacion.tipo === 'NUEVO_SEGUIDOR' && this.destinoActor) {
      this.cerrar.emit();
      this.router.navigateByUrl(`/app/perfil/${this.destinoActor}`);
      this.cambio.emit();
      return;
    }
    const enlace = this.enlaceDestino;
    this.cerrar.emit();
    if (enlace) {
      this.router.navigateByUrl(enlace);
    }
    this.cambio.emit();
  }

  get enlaceDestino(): string | null {
    const dato = this.notificacion.datos?.['enlace'];
    const enlace = typeof dato === 'string' && dato.startsWith('/app/') ? dato : this.notificacion.enlace;
    return enlace && enlace.startsWith('/app/') ? enlace : null;
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
  }

  private cargarSeguimiento(): void {
    const actorId = this.notificacion.actorId;
    if (!actorId) return;
    this.conexiones.checkFollowing(actorId).subscribe({
      next: (sigue) => {
        this.siguiendo.set(!!sigue);
        this.seguimientoListo.set(true);
      },
      error: () => this.seguimientoListo.set(true),
    });
  }

  alternarSeguir(event: Event): void {
    event.stopPropagation();
    const actorId = this.notificacion.actorId;
    if (!actorId || this.cargandoSeguir()) return;
    this.cargandoSeguir.set(true);
    const peticion = this.siguiendo()
      ? this.conexiones.unfollowUser(actorId)
      : this.conexiones.followUser(actorId);
    peticion.subscribe({
      next: () => {
        const ahoraSigue = !this.siguiendo();
        this.siguiendo.set(ahoraSigue);
        this.cargandoSeguir.set(false);
        this.toast.show(
          ahoraSigue
            ? `Ahora sigues a ${this.nombreActor || 'este usuario'}`
            : `Dejaste de seguir a ${this.nombreActor || 'este usuario'}`
        );
        this.cambio.emit();
      },
      error: () => {
        this.cargandoSeguir.set(false);
        this.toast.show('No se pudo actualizar el seguimiento');
      },
    });
  }

  irAPanel(): void {
    const enlace = this.notificacion.datos?.['enlacePanel'] || '/app/panel?ambito=personal';
    this.cerrar.emit();
    this.router.navigateByUrl(enlace);
    this.cambio.emit();
  }

  async ejecutarAccion(accion: { etiqueta: string; url: string }, event: Event): Promise<void> {
    event.stopPropagation();
    const ok = await this.service.ejecutarAccion(accion.url);
    if (!ok) return;
    this.service.marcarLeida(this.notificacion);
    this.service.cargarGenerales(true);
    this.service.cargarContador();
    this.cambio.emit();
  }

  alternarLeida(event: Event): void {
    event.stopPropagation();
    if (this.notificacion.leida) this.service.marcarNoLeida(this.notificacion);
    else this.service.marcarLeida(this.notificacion);
    this.cambio.emit();
  }

  archivar(event: Event): void {
    event.stopPropagation();
    this.service.archivar(this.notificacion);
    this.cambio.emit();
  }

  private cargarEstadoActor(): void {
    const actorId = this.notificacion.actorId;
    if (!FUNCIONES.historias || !actorId || this.esResumen) return;
    this.estadosSvc.deUsuario(String(actorId))
      .pipe(catchError(() => of(null)))
      .subscribe((grupo) => this.grupoEstado.set(grupo && grupo.estados?.length ? grupo : null));
  }

  abrirDesdeAvatar(event: Event): void {
    if (this.tieneHistoria) {
      event.stopPropagation();
      this.service.marcarLeida(this.notificacion);
      this.visorEstadoAbierto.set(true);
      this.cambio.emit();
      return;
    }
    this.irAlPerfil(event);
  }

  cerrarVisorEstado(): void {
    this.visorEstadoAbierto.set(false);
    this.cargarEstadoActor();
  }

  irAlPerfil(event: Event): void {
    if (!this.destinoActor) return;
    event.stopPropagation();
    this.service.marcarLeida(this.notificacion);
    this.cerrar.emit();
    this.router.navigateByUrl(`/app/perfil/${this.destinoActor}`);
    this.cambio.emit();
  }
}
