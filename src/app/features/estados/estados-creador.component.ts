import { Component, HostListener, OnInit, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EstadosService, FONDOS_ESTADO, STICKERS_ESTADO } from '../../core/services/estados.service';
import {
  CapaEstado,
  EstiloTextoEstado,
  PistaMusica,
  TrazoEstado
} from '../../core/models/estado.model';
import { firstValueFrom } from 'rxjs';
import { PerfilService } from '../../core/services/perfil.service';
import { UserProfileService } from '../../core/services/user-profile.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AudienciaService } from '../../core/services/audiencia.service';
import {
  SugerenciaUsuario,
  UserDirectoryService
} from '../../core/services/user-directory.service';
import { AudienciaModalComponent } from '../../shared/components/audiencia-modal/audiencia-modal.component';
import { MejoresAmigosModalComponent } from '../../shared/components/mejores-amigos-modal/mejores-amigos-modal.component';
import { VisibilidadContenido, VISIBILIDADES } from '../../core/models/privacidad.model';

type HerramientaEditor = 'texto' | 'stickers' | 'musica' | 'efectos' | 'menciones' | 'dibujo' | null;

@Component({
  selector: 'app-estados-creador',
  standalone: true,
  imports: [CommonModule, FormsModule, AudienciaModalComponent, MejoresAmigosModalComponent],
  templateUrl: './estados-creador.component.html',
  styleUrls: ['./estados-creador.component.scss']
})
export class EstadosCreadorComponent implements OnInit {

  private estados = inject(EstadosService);
  private perfiles = inject(UserProfileService);
  private perfilSvc = inject(PerfilService);
  private auth = inject(AuthService);
  private audiencia = inject(AudienciaService);
  private directorio = inject(UserDirectoryService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly avatarRoto = signal(false);
  readonly visibilidad = signal<VisibilidadContenido>('PUBLICO');
  readonly permitidos = signal<string[]>([]);
  readonly excluidos = signal<string[]>([]);
  readonly modalAudiencia = signal(false);

  readonly cerrar = output<void>();
  readonly publicado = output<void>();

  readonly stickers = STICKERS_ESTADO;
  readonly fondos = FONDOS_ESTADO;
  readonly amigos = this.audiencia.mejoresAmigos;

  readonly coloresTexto = ['#ffffff', '#000000', '#4a9eff', '#f472b6', '#f59e0b', '#22c55e', '#a855f7', '#ef4444'];
  readonly estilosTexto: Array<{ valor: EstiloTextoEstado; etiqueta: string }> = [
    { valor: 'modern', etiqueta: 'Modern' },
    { valor: 'classic', etiqueta: 'Classic' },
    { valor: 'signature', etiqueta: 'Signature' }
  ];
  readonly filtros = [
    { valor: 'none', etiqueta: 'Normal' },
    { valor: 'grayscale(0.85)', etiqueta: 'B/N' },
    { valor: 'sepia(0.65)', etiqueta: 'Sepia' },
    { valor: 'saturate(1.7)', etiqueta: 'Vivo' },
    { valor: 'contrast(1.25) brightness(1.05)', etiqueta: 'Contraste' },
    { valor: 'brightness(0.7)', etiqueta: 'Oscuro' }
  ];

  readonly herramienta = signal<HerramientaEditor>(null);
  readonly verMas = signal(false);
  readonly fondo = signal(FONDOS_ESTADO[0]);

  readonly audio = signal<string | null>(null);
  readonly video = signal<string | null>(null);
  readonly imagen = signal<string | null>(null);
  readonly musica = signal<PistaMusica | null>(null);
  readonly capas = signal<CapaEstado[]>([]);
  readonly seleccionada = signal<string | null>(null);
  readonly filtro = signal('none');
  readonly silenciado = signal(false);
  readonly dibujando = signal(false);
  readonly colorTrazo = signal('#ffffff');
  readonly trazoActual = signal<TrazoEstado | null>(null);

  readonly compartirAbierto = signal(false);
  readonly amigosAbierto = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);

  readonly consultaMusica = signal('');
  readonly resultados = signal<PistaMusica[]>([]);
  readonly busquedaMencion = signal('');
  readonly mencionResultados = signal<SugerenciaUsuario[]>([]);

  readonly hayMedia = computed(() => !!(this.audio() || this.video() || this.imagen()));
  readonly fondoPrevia = computed(() => (this.hayMedia() ? '#05070a' : this.fondo()));

  readonly tipoMedia = computed<'AUDIO' | 'VIDEO' | 'FOTO' | 'TEXTO'>(() => {
    if (this.audio()) return 'AUDIO';
    if (this.video()) return 'VIDEO';
    if (this.imagen()) return 'FOTO';

    return 'TEXTO';
  });

  readonly capaActiva = computed(() =>
    this.capas().find((capa) => capa.id === this.seleccionada()) ?? null);

  readonly hayTexto = computed(() =>
    this.capas().some((capa) => capa.tipo === 'TEXTO' && !!capa.texto?.trim()));

  readonly puedePublicar = computed(() =>
    this.hayMedia() || this.hayTexto() || !!this.musica() || this.capas().length > 0);

  readonly tituloHerramienta = computed(() => {
    switch (this.herramienta()) {
      case 'texto':
        return 'Texto';
      case 'stickers':
        return 'Stickers';
      case 'musica':
        return 'Música';
      case 'efectos':
        return 'Efectos';
      case 'menciones':
        return 'Mencionar';
      case 'dibujo':
        return 'Dibujar';
      default:
        return '';
    }
  });

  readonly etiquetaVisibilidad = computed(() => {
    if (this.visibilidad() === 'MEJORES_AMIGOS') {
      const total = this.amigos().length;
      return total ? `Mejores amigos · ${total}` : 'Mejores amigos';
    }
    const encontrada = VISIBILIDADES.find((opcion) => opcion.valor === this.visibilidad());

    return encontrada ? encontrada.etiqueta : 'Público';
  });

  readonly avatarPropio = computed(() =>
    this.perfiles.avatar() ?? this.perfilSvc.miPerfil()?.avatarUrl ?? null);

  readonly iniciales = computed(() => {
    const nombre = this.auth.currentUser()?.fullName ?? 'Yo';

    return nombre.split(' ').filter(Boolean).slice(0, 2).map((parte) => parte[0]).join('').toUpperCase();
  });

  ngOnInit(): void {
    this.buscar('');
    this.perfiles.cargarMiAvatar();
    this.audiencia.cargarMejoresAmigos().subscribe({ error: () => undefined });
    this.directorio.cargarRed().subscribe({ error: () => undefined });
  }

  async elegirArchivo(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];

    if (!archivo) return;

    try {
      const datos = await firstValueFrom(this.estados.subirArchivo(archivo));

      if (archivo.type.startsWith('audio/')) {
        this.audio.set(datos);
        this.video.set(null);
        this.imagen.set(null);
      } else if (archivo.type.startsWith('video/')) {
        this.video.set(datos);
        this.audio.set(null);
        this.imagen.set(null);
      } else {
        this.imagen.set(datos);
        this.video.set(null);
        this.audio.set(null);
      }

      this.error.set(null);
    } catch {
      this.error.set('No se pudo leer el archivo.');
    }

    entrada.value = '';
  }

  elegirFondo(color: string): void {
    this.fondo.set(color);
  }

  @HostListener('document:keydown.escape')
  alPulsarEscape(): void {
    if (this.modalAudiencia()) {
      this.modalAudiencia.set(false);
      return;
    }
    if (this.amigosAbierto()) {
      this.amigosAbierto.set(false);
      return;
    }
    if (this.compartirAbierto()) {
      this.compartirAbierto.set(false);
      return;
    }
    if (this.herramienta()) {
      this.herramienta.set(null);
      return;
    }
    if (!this.guardando()) this.cerrar.emit();
  }

  quitarMedia(): void {
    this.video.set(null);
    this.imagen.set(null);
    this.audio.set(null);
  }

  // ====== CAPAS ======

  private nuevoId(): string {
    return Math.random().toString(36).slice(2, 10);
  }

  cambiarHerramienta(herramienta: Exclude<HerramientaEditor, null>): void {
    const yaActiva = this.herramienta() === herramienta;

    if (herramienta === 'texto' && !this.capaActiva()) {
      this.nuevaCapaTexto();
    }

    this.herramienta.set(yaActiva ? null : herramienta);

    if (herramienta === 'musica') this.buscar(this.consultaMusica());

    if (herramienta === 'menciones') this.buscarMencion(this.busquedaMencion());
  }

  nuevaCapaTexto(): void {
    const capa: CapaEstado = {
      id: this.nuevoId(),
      tipo: 'TEXTO',
      x: 50,
      y: 42,
      escala: 1,
      texto: '',
      estilo: 'classic',
      color: '#ffffff',
      alineacion: 'center'
    };

    this.capas.set([...this.capas(), capa]);
    this.seleccionada.set(capa.id);
    this.herramienta.set('texto');
  }

  anadirSticker(sticker: string): void {
    const capa: CapaEstado = {
      id: this.nuevoId(),
      tipo: 'STICKER',
      x: 50,
      y: 55,
      escala: 1,
      emoji: sticker
    };

    this.capas.set([...this.capas(), capa]);
    this.seleccionada.set(capa.id);
  }

  seleccionar(id: string): void {
    if (this.dibujando()) return;

    this.seleccionada.set(id);
    const capa = this.capas().find((item) => item.id === id);

    if (capa?.tipo === 'TEXTO') this.herramienta.set('texto');
    if (capa?.tipo === 'STICKER') this.herramienta.set('stickers');
    if (capa?.tipo === 'MUSICA') this.herramienta.set('musica');
  }

  eliminarCapa(id: string): void {
    this.capas.set(this.capas().filter((capa) => capa.id !== id));
    if (this.seleccionada() === id) this.seleccionada.set(null);
  }

  cambiarEscala(escala: number): void {
    const id = this.seleccionada();
    if (!id) return;

    this.capas.update((lista) =>
      lista.map((capa) => (capa.id === id ? { ...capa, escala } : capa)));
  }

  cambiarTexto(texto: string): void {
    const id = this.seleccionada();
    if (!id) return;

    this.capas.update((lista) =>
      lista.map((capa) => (capa.id === id ? { ...capa, texto } : capa)));
  }

  cambiarEstilo(estilo: EstiloTextoEstado): void {
    this.actualizarCapa({ estilo });
  }

  cambiarColor(color: string): void {
    this.actualizarCapa({ color });
  }

  cambiarAlineacion(alineacion: 'left' | 'center' | 'right'): void {
    this.actualizarCapa({ alineacion });
  }

  private actualizarCapa(cambios: Partial<CapaEstado>): void {
    const id = this.seleccionada();
    if (!id) return;

    this.capas.update((lista) =>
      lista.map((capa) => (capa.id === id ? { ...capa, ...cambios } : capa)));
  }

  arrastrar(evento: PointerEvent, capa: CapaEstado): void {
    if (this.dibujando()) return;

    evento.preventDefault();
    evento.stopPropagation();
    this.seleccionada.set(capa.id);

    const contenedor = (evento.currentTarget as HTMLElement).closest('.historia__lienzo') as HTMLElement | null;
    if (!contenedor) return;

    const rect = contenedor.getBoundingClientRect();

    const mover = (movimiento: PointerEvent) => {
      const x = Math.min(97, Math.max(3, ((movimiento.clientX - rect.left) / rect.width) * 100));
      const y = Math.min(97, Math.max(3, ((movimiento.clientY - rect.top) / rect.height) * 100));

      this.capas.update((lista) =>
        lista.map((item) => (item.id === capa.id ? { ...item, x, y } : item)));
    };

    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
    };

    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  }

  puntosDe(trazo: TrazoEstado): string {
    return trazo.puntos.map((punto) => `${punto.x},${punto.y}`).join(' ');
  }

  iniciarTrazo(evento: PointerEvent): void {
    if (!this.dibujando()) return;

    const objetivo = evento.target as HTMLElement;
    if (objetivo.closest('.capa, .lienzo__herramientas, .lienzo__acciones, .lienzo__vacio')) return;

    const lienzo = (evento.currentTarget as HTMLElement);
    const rect = lienzo.getBoundingClientRect();

    const punto = (movimiento: PointerEvent) => ({
      x: ((movimiento.clientX - rect.left) / rect.width) * 100,
      y: ((movimiento.clientY - rect.top) / rect.height) * 100
    });

    const inicial: TrazoEstado = { color: this.colorTrazo(), ancho: 3, puntos: [punto(evento)] };
    this.trazoActual.set(inicial);

    const mover = (movimiento: PointerEvent) => {
      const actual = this.trazoActual();
      if (!actual) return;

      this.trazoActual.set({ ...actual, puntos: [...actual.puntos, punto(movimiento)] });
    };

    const soltar = () => {
      const actual = this.trazoActual();

      if (actual && actual.puntos.length > 1) {
        const capa: CapaEstado = {
          id: this.nuevoId(),
          tipo: 'DIBUJO',
          x: 50,
          y: 50,
          escala: 1,
          trazos: [actual]
        };

        this.capas.set([...this.capas(), capa]);
      }

      this.trazoActual.set(null);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
    };

    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  }

  alternarDibujo(): void {
    const activo = !this.dibujando();

    this.dibujando.set(activo);
    this.herramienta.set(activo ? 'dibujo' : null);
    this.seleccionada.set(null);
  }

  borrarDibujos(): void {
    this.capas.set(this.capas().filter((capa) => capa.tipo !== 'DIBUJO'));
  }

  // ====== MÚSICA ======

  buscar(texto: string): void {
    this.consultaMusica.set(texto);
    this.estados.buscarMusica(texto).subscribe((pistas) => this.resultados.set(pistas));
  }

  elegirMusica(pista: PistaMusica): void {
    this.musica.set(pista);

    const existente = this.capas().find((capa) => capa.tipo === 'MUSICA');

    if (existente) {
      this.seleccionada.set(existente.id);
      return;
    }

    const capa: CapaEstado = {
      id: this.nuevoId(),
      tipo: 'MUSICA',
      x: 50,
      y: 85,
      escala: 1
    };

    this.capas.set([...this.capas(), capa]);
    this.seleccionada.set(capa.id);
  }

  quitarMusica(): void {
    this.musica.set(null);
    this.capas.set(this.capas().filter((capa) => capa.tipo !== 'MUSICA'));
  }

  // ====== MENCIONES ======

  buscarMencion(texto: string): void {
    this.busquedaMencion.set(texto);
    this.directorio.buscar(texto, 12).subscribe((lista) =>
      this.mencionResultados.set(lista.filter((persona) => !!persona.username)));
  }

  mencionar(persona: SugerenciaUsuario): void {
    const mencion = `@${persona.username}`;
    const capa = this.capaActiva();

    if (capa?.tipo === 'TEXTO') {
      const texto = capa.texto?.trim();
      this.cambiarTexto(texto ? `${texto} ${mencion}` : mencion);
      this.herramienta.set('texto');
      return;
    }

    const nueva: CapaEstado = {
      id: this.nuevoId(),
      tipo: 'TEXTO',
      x: 50,
      y: 60,
      escala: 1,
      texto: mencion,
      estilo: 'classic',
      color: '#ffffff',
      alineacion: 'center'
    };

    this.capas.set([...this.capas(), nueva]);
    this.seleccionada.set(nueva.id);
    this.herramienta.set('texto');
  }

  // ====== AUDIENCIA ======

  abrirAudiencia(): void {
    this.compartirAbierto.set(false);
    this.modalAudiencia.set(true);
  }

  abrirListaPersonalizada(): void {
    this.visibilidad.set('SOLO_LISTA');
    this.abrirAudiencia();
  }

  aplicarAudiencia(eleccion: { visibilidad: VisibilidadContenido; permitidos: string[]; excluidos: string[] }): void {
    this.visibilidad.set(eleccion.visibilidad);
    this.permitidos.set(eleccion.permitidos);
    this.excluidos.set(eleccion.excluidos);
    this.modalAudiencia.set(false);
  }

  elegirMejoresAmigos(): void {
    this.visibilidad.set('MEJORES_AMIGOS');
    this.permitidos.set([]);
    this.excluidos.set([]);
    this.compartirAbierto.set(false);
    this.amigosAbierto.set(true);
  }

  abrirAjustes(): void {
    this.cerrar.emit();
    this.router.navigateByUrl('/app/ajustes/privacidad');
  }

  irAMensajes(): void {
    this.cerrar.emit();
    this.router.navigateByUrl('/app/mensajes');
  }

  // ====== GUARDAR ======

  guardarHistoria(): void {
    const archivo = this.imagen() ?? this.video() ?? this.audio();

    if (!archivo) {
      this.toast.show('Esta historia no tiene un archivo para guardar');
      return;
    }

    const enlace = document.createElement('a');
    enlace.href = archivo;
    enlace.download = 'historia';
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    enlace.click();
    this.toast.show('Descargando archivo');
  }

  // ====== PUBLICAR ======

  publicar(): void {
    if (!this.puedePublicar() || this.guardando()) return;

    this.guardando.set(true);
    this.error.set(null);

    const textos = this.capas().filter((capa) => capa.tipo === 'TEXTO' && !!capa.texto?.trim());
    const stickers = this.capas()
      .filter((capa) => capa.tipo === 'STICKER' && !!capa.emoji)
      .map((capa) => capa.emoji as string);
    const diseno = JSON.stringify({ capas: this.capas(), filtro: this.filtro() });

    this.estados.publicarBorrador({
      texto: textos[0]?.texto?.trim() ?? '',
      imagen: this.imagen(),
      video: this.video(),
      audio: this.audio(),
      stickers,
      musica: this.musica(),
      fondo: this.fondo(),
      diseno,
      silenciado: this.silenciado(),
      visibilidad: this.visibilidad(),
      permitidos: this.permitidos(),
      excluidos: this.excluidos()
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        this.estados.notificarCambio();
        this.publicado.emit();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(err?.error?.error || 'No se pudo publicar. Intenta de nuevo.');
      }
    });
  }
}