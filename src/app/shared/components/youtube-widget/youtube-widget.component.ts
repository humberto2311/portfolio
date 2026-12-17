import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { YouTubeService, VideoYouTube } from '../../../core/services/youtube.service';
import { SalaYouTubeService } from '../../../core/services/sala-youtube.service';
import { LlamadaService } from '../../../core/services/llamada.service';

declare const YT: any;

interface Posicion {
  x: number;
  y: number;
}

@Component({
  selector: 'app-youtube-widget',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './youtube-widget.component.html',
  styleUrls: ['./youtube-widget.component.scss'],
  // Durante una llamada el reproductor flota encima de la pantalla de la llamada (ver juntos llamando).
  host: { '[class.sobre-llamada]': 'enLlamada()' }
})
export class YouTubeWidgetComponent implements OnInit {

  @ViewChild('marco') marco?: ElementRef<HTMLIFrameElement>;
  @ViewChild('hueco') hueco?: ElementRef<HTMLElement>;

  private youtube = inject(YouTubeService);
  private destroyRef = inject(DestroyRef);
  private sanitizer = inject(DomSanitizer);
  /** Sala del chat: con ella activa, el reproductor sigue lo que se ve juntos y no el video propio. */
  readonly sala = inject(SalaYouTubeService);
  private readonly llamadas = inject(LlamadaService);
  readonly enLlamada = computed(() => this.llamadas.estado() !== 'idle');

  readonly estado = this.youtube.estado;
  readonly minimizado = signal(false);
  readonly cerrado = signal(false);
  readonly ocupado = signal(false);
  readonly consulta = signal('');
  readonly resultados = signal<VideoYouTube[]>([]);
  readonly buscando = signal(false);

  readonly posicion = signal<Posicion | null>(null);
  readonly marcoCaja = signal<{ x: number; y: number; ancho: number } | null>(null);

  readonly enSala = this.sala.activa;
  readonly video = computed(() => this.enSala() ? this.sala.sala()?.video ?? null : this.estado().video);
  readonly sonando = computed(() =>
    (this.enSala() ? !!this.sala.sala()?.sonando : this.estado().sonando) && !!this.video());
  readonly cola = computed(() => this.enSala() ? this.sala.sala()?.cola ?? [] : this.estado().cola);
  readonly hayAlgo = computed(() => !!this.video());
  /** En la sala se muestra aunque no haya video todavía, para poder buscar uno. */
  readonly visible = computed(() => (!!this.video() || this.enSala()) && !this.cerrado());

  readonly origen = `${window.location.origin}`;
  /**
   * Angular bloquea un texto plano en el [src] de un iframe (NG0904) y el video no cargaba.
   * Solo se marca como seguro después de comprobar que el id tiene el formato de YouTube,
   * así nadie puede colar otra URL en el reproductor.
   */
  readonly fuente = computed<SafeResourceUrl | null>(() => {
    const actual = this.video();
    if (!actual || !/^[A-Za-z0-9_-]{11}$/.test(actual.id)) return null;

    const url = `https://www.youtube.com/embed/${actual.id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1`
      + `&origin=${encodeURIComponent(this.origen)}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  private reproductor: any = null;
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private apiLista: Promise<void> | null = null;
  private arrastrando = false;
  private desde = { x: 0, y: 0 };
  private origenArrastre = { x: 0, y: 0 };
  /** Hora del último cambio que hice yo al reproductor siguiendo a la sala (para no rebotarlo). */
  private aplicandoSala = 0;
  private relojSala: ReturnType<typeof setInterval> | null = null;

  /**
   * Un iframe por video (y por modo): al cambiar la clave, Angular crea un iframe nuevo.
   * La API de YouTube no se puede volver a enganchar a un iframe al que se le cambió el src
   * (nunca llega onReady y pausar/mover dejan de responder), así que se empieza siempre de cero.
   */
  readonly claveMarco = computed(() => `${this.enSala() ? 'sala' : 'propio'}:${this.video()?.id ?? ''}`);
  /** Clave del iframe que ya está montado y listo para engancharle la API. */
  private marcoListoPara: string | null = null;
  private reproductorListo = false;
  private pendiente: ((reproductor: any) => void) | null = null;

  constructor() {
    let estabaEnSala = false;

    // Iframe nuevo: se suelta el reproductor viejo y, cuando Angular lo monta, se aplica el estado.
    effect(() => {
      const clave = this.claveMarco();
      this.soltarReproductor();
      if (clave.endsWith(':')) return; // sin video

      setTimeout(() => {
        if (this.claveMarco() !== clave) return;
        this.marcoListoPara = clave;
        if (this.enSala()) {
          this.sincronizarConSala();
        } else {
          this.aplicarEstado(this.sonando());
        }
      }, 700);
    });

    // Cada cambio de la sala (llegue por WebSocket o por mi propia acción) se aplica al reproductor.
    effect(() => {
      const sala = this.sala.sala();
      const enSala = this.enSala();

      if (!enSala) {
        // Al salir de la sala se cierra la ventana: así no arranca solo el video propio.
        if (estabaEnSala) {
          this.cerrado.set(true);
          this.minimizado.set(false);
        }
        estabaEnSala = false;
        return;
      }

      if (!estabaEnSala) {
        this.cerrado.set(false);
        this.minimizado.set(false);
      }
      estabaEnSala = true;
      if (!sala) return;

      // Si cambió el video, el iframe nuevo se sincroniza solo al quedar montado (efecto de arriba).
      this.sincronizarConSala();
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.seguirHueco();
    window.addEventListener('resize', this.seguirHueco);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', this.seguirHueco);
      if (this.temporizador) clearInterval(this.temporizador);
      if (this.relojSala) clearInterval(this.relojSala);
    });

    // Corrige la deriva: si alguien se atrasa (buffering, pestaña en segundo plano) vuelve al segundo de todos.
    this.relojSala = setInterval(() => {
      if (this.enSala() && this.sonando()) this.sincronizarConSala();
    }, 4000);

    this.temporizador = setInterval(this.seguirHueco, 250);

    this.youtube.actual().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (estado) => {
        if (!estado.video) return;
        this.cerrado.set(false);
      },
      error: () => {}
    });

  }

  alternar(): void {
    // Minimizar NO toca el reproductor: el marco solo se encoge y el audio sigue.
    this.minimizado.update((v) => !v);
    setTimeout(this.seguirHueco, 30);
  }

  buscar(): void {
    const texto = this.consulta().trim();
    if (!texto || this.buscando()) return;

    this.buscando.set(true);
    this.youtube.buscar(texto, 6)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.resultados.set(lista);
          this.buscando.set(false);
        },
        error: () => {
          this.resultados.set([]);
          this.buscando.set(false);
        }
      });
  }

  poner(video: VideoYouTube): void {
    this.resultados.set([]);
    this.minimizado.set(false);
    if (this.enSala()) {
      this.sala.poner(video.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      return;
    }
    this.youtube.play(video.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /** En la sala: añadir a la cola en vez de cambiar lo que todos están viendo. */
  encolar(video: VideoYouTube): void {
    this.resultados.set([]);
    this.sala.encolar(video.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  alternarSonido(): void {
    if (this.sonando()) {
      this.pausar();
    } else {
      this.reanudar();
    }
  }

  pausar(): void {
    if (this.enSala()) {
      this.sala.pausar(this.segundoActual()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      return;
    }
    this.aplicarEstado(false);
    this.youtube.pausar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  reanudar(): void {
    if (this.enSala()) {
      this.sala.reanudar(this.segundoActual()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      return;
    }
    this.aplicarEstado(true);
    this.youtube.reanudar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  saltar(): void {
    if (this.enSala()) {
      this.sala.siguiente(this.video()?.id ?? null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      return;
    }
    this.youtube.saltar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /** En la sala, detener lo apaga para todos (cualquiera del chat puede); cerrar solo me saca a mí. */
  detener(): void {
    if (this.enSala()) {
      this.sala.terminar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      return;
    }
    this.aplicarEstado(false);
    this.youtube.detener().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.cerrar()
    });
  }

  cerrar(): void {
    if (this.enSala()) {
      // Salgo de la sala: el marco se desmonta, así el video propio no arranca solo.
      this.sala.salir();
    }
    this.cerrado.set(true);
    this.minimizado.set(false);
  }

  reabrir(): void {
    this.cerrado.set(false);
    setTimeout(this.seguirHueco, 30);
  }

  /**
   * El marco del video es fijo y siempre está montado; su posición se copia del
   * hueco que deja la ventana. Así minimizar solo lo encoge: el audio no se corta.
   */
  private seguirHueco = (): void => {
    const hueco = this.hueco?.nativeElement;
    if (!hueco) return;

    const caja = hueco.getBoundingClientRect();
    if (!caja.width) return;

    const actual = this.marcoCaja();
    if (actual && Math.abs(actual.x - caja.left) < 1 && Math.abs(actual.y - caja.top) < 1
      && Math.abs(actual.ancho - caja.width) < 1) {
      return;
    }

    this.marcoCaja.set({ x: caja.left, y: caja.top, ancho: caja.width });
  };

  // ---------- Arrastre de la ventana flotante ----------

  empezarArrastre(evento: PointerEvent): void {
    const objetivo = evento.target as HTMLElement;
    if (objetivo.closest('button, input, a, iframe')) return;

    const caja = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    this.origenArrastre = { x: caja.left, y: caja.top };
    this.desde = { x: evento.clientX, y: evento.clientY };
    this.arrastrando = true;

    (evento.currentTarget as HTMLElement).setPointerCapture?.(evento.pointerId);
    evento.preventDefault();
  }

  moverArrastre(evento: PointerEvent): void {
    if (!this.arrastrando) return;

    const ancho = window.innerWidth;
    const alto = window.innerHeight;

    const x = Math.min(Math.max(8, this.origenArrastre.x + (evento.clientX - this.desde.x)), ancho - 120);
    const y = Math.min(Math.max(8, this.origenArrastre.y + (evento.clientY - this.desde.y)), alto - 80);

    this.posicion.set({ x, y });
    this.seguirHueco();
  }

  soltarArrastre(): void {
    this.arrastrando = false;
  }

  // ---------- Control real del reproductor incrustado ----------

  private soltarReproductor(): void {
    this.reproductor = null;
    this.reproductorListo = false;
    this.pendiente = null;
    this.marcoListoPara = null;
  }

  private aplicarEstado(sonando: boolean): void {
    if (!this.marco?.nativeElement || this.marcoListoPara !== this.claveMarco()) return;

    this.conReproductor((reproductor) => {
      if (sonando) {
        reproductor.playVideo();
      } else {
        reproductor.pauseVideo();
      }
    });
  }

  /**
   * Ejecuta la acción cuando el reproductor está listo. Antes de onReady la API no tiene
   * métodos (pauseVideo no existe todavía): la última acción pedida espera y se aplica al estar listo.
   */
  private conReproductor(accion: (reproductor: any) => void): void {
    this.prepararApi().then(() => {
      if (this.reproductor && this.reproductorListo) {
        accion(this.reproductor);
        return;
      }

      this.pendiente = accion;
      if (this.reproductor) return; // ya se está enganchando: espera onReady

      const marco = this.marco?.nativeElement;
      if (!marco) return;

      const propio = new YT.Player(marco, {
        events: {
          onReady: () => {
            if (this.reproductor !== propio) return; // ese iframe ya se reemplazó
            this.reproductorListo = true;
            const espera = this.pendiente;
            this.pendiente = null;
            espera?.(propio);
          },
          onStateChange: (evento: { data: number }) => {
            if (this.reproductor === propio) this.alCambiarReproductor(evento.data);
          }
        }
      });
      this.reproductor = propio;
    }).catch(() => {});
  }

  // ---------- Sala sincronizada ----------

  private segundoActual(): number {
    try {
      const segundo = this.reproductor?.getCurrentTime?.();
      if (typeof segundo === 'number' && !Number.isNaN(segundo)) return segundo;
    } catch {
      // El reproductor todavía no está listo.
    }
    return this.sala.posicionAhora();
  }

  /** Lleva el reproductor al segundo y al estado (sonando/pausado) de la sala. */
  private sincronizarConSala(): void {
    const sala = this.sala.sala();
    if (!this.enSala() || !sala?.video || !this.marco?.nativeElement) return;
    if (this.marcoListoPara !== this.claveMarco()) return; // el iframe del video nuevo aún no está montado

    this.conReproductor((reproductor) => {
      const objetivo = this.sala.posicionAhora();
      const actual = Number(reproductor.getCurrentTime?.() ?? 0);
      const estado = reproductor.getPlayerState?.();

      // Solo se marca cuando de verdad toco el reproductor: así no se ignora una pausa real de la persona.
      if (Math.abs(actual - objetivo) > 1.5) {
        this.aplicandoSala = Date.now();
        reproductor.seekTo(objetivo, true);
      }
      if (sala.sonando && estado !== 1 && estado !== 3) {
        this.aplicandoSala = Date.now();
        reproductor.playVideo();
      } else if (!sala.sonando && estado !== 2 && estado !== 0) {
        // No solo si está en 1: cargando (3) o recién arrancado también hay que pausarlo.
        this.aplicandoSala = Date.now();
        reproductor.pauseVideo();
      }
    });
  }

  /**
   * Lo que alguien hace con los controles propios de YouTube (pausa, mueve la barra)
   * también se manda a la sala. Los cambios que yo mismo aplico al seguir la sala se ignoran.
   */
  private alCambiarReproductor(estado: number): void {
    const sala = this.sala.sala();
    if (!this.enSala() || !sala?.video) return;

    if (estado === 0) {
      // Terminó: con `desde` el servidor salta una sola vez aunque todos avisen a la vez.
      this.sala.siguiente(sala.video.id).subscribe({ error: () => {} });
      return;
    }
    if (Date.now() - this.aplicandoSala < 1500) return;

    const segundo = this.segundoActual();
    if (estado === 2 && sala.sonando) {
      this.sala.pausar(segundo).subscribe({ error: () => {} });
    } else if (estado === 1 && !sala.sonando) {
      this.sala.reanudar(segundo).subscribe({ error: () => {} });
    } else if (estado === 1 && Math.abs(segundo - this.sala.posicionAhora()) > 3) {
      this.sala.mover(segundo).subscribe({ error: () => {} });
    }
  }

  private prepararApi(): Promise<void> {
    if (this.apiLista) return this.apiLista;

    this.apiLista = new Promise<void>((resolver) => {
      if (typeof YT !== 'undefined' && YT.Player) {
        resolver();
        return;
      }

      const anterior = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        if (typeof anterior === 'function') anterior();
        resolver();
      };

      if (!document.getElementById('yt-iframe-api')) {
        const script = document.createElement('script');
        script.id = 'yt-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
      }
    });

    return this.apiLista;
  }
}
