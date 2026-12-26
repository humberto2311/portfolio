import {
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs';

import { SidePanelService } from '../../../../../core/services/side-panel.service';
import { ChatService } from '../../../../../core/services/chat.service';
import { ConfirmationModalService } from '../../../../../core/services/confirmation-modal.service';
import { ChatMessage } from '../../../../../core/models/chat.model';
import { Contact } from '../../../../../core/models/contact.model';
import { ComandosChatComponent } from '../../../comandos-chat/comandos-chat.component';
import { ComandosService } from '../../../../../core/services/comandos.service';
import {
  MensajesProgramadosService,
  TipoProgramacion,
} from '../../../../../core/services/mensajes-programados.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { SalaYouTubeService } from '../../../../../core/services/sala-youtube.service';
import { RespuestaComando } from '../../../../../core/models/comando.model';
import { FUNCIONES } from '../../../../../core/config/funciones';
import { environment } from '../../../../../../environments/environment';

interface GrupoMensajes {
  clave: string;
  mio: boolean;
  comando: boolean;
  mensajes: ChatMessage[];
}

@Component({
  selector: 'app-chat-view',
  standalone: true,
  imports: [CommonModule, FormsModule, ComandosChatComponent],
  templateUrl: './chat-view.component.html',
  styleUrls: ['./chat-view.component.scss'],
})
export class ChatViewComponent implements OnDestroy {
  readonly funciones = FUNCIONES;
  svc = inject(SidePanelService);
  private chatService = inject(ChatService);
  private confirmationModal = inject(ConfirmationModalService);
  private comandos = inject(ComandosService);
  private programados = inject(MensajesProgramadosService);
  private toasts = inject(ToastService);
  readonly sala = inject(SalaYouTubeService);

  /** El otro puso un video en la sala de este chat y yo todavía no me uní. */
  get invitacionSala(): { titulo: string; quien: string } | null {
    const sala = this.sala.sala();
    const chat = this.svc.activeContact()?.conversationId;
    if (!sala?.video || !chat || sala.conversacionId !== chat || this.sala.unidaA() === chat) return null;
    return { titulo: sala.video.titulo, quien: sala.porNombre || this.svc.activeContact()?.name || 'Alguien' };
  }

  unirseASala(): void {
    const chat = this.svc.activeContact()?.conversationId;
    if (chat) this.sala.unirse(chat);
  }

  message = signal('');
  readonly panelComandos = signal(false);
  readonly sugerencias = signal<{ nombre: string; descripcion: string }[]>([]);
  readonly ejecutandoComando = signal(false);
  readonly comandoPendiente = signal<RespuestaComando | null>(null);
  sending = signal(false);

  /** Mantener pulsado el botón de enviar abre la programación del mensaje. */
  private temporizadorPulsacion: ReturnType<typeof setTimeout> | null = null;
  private pulsacionLarga = false;
  readonly programarAbierto = signal(false);
  readonly tipoProgramacion = signal<TipoProgramacion>('UNA_VEZ');
  readonly modoUnaVez = signal<'TIEMPO' | 'FECHA'>('TIEMPO');
  readonly minutosProgramados = signal<number | null>(60);
  readonly diaProgramado = signal<number | null>(null);
  readonly mesProgramado = signal<number | null>(null);
  readonly anioProgramado = signal<number | null>(null);
  readonly horaProgramada = signal<number | null>(null);
  readonly minutoProgramado = signal<number | null>(0);
  readonly guardandoProgramacion = signal(false);
  readonly errorProgramar = signal<string | null>(null);
  cargando = signal(false);
  editingId = signal<string | null>(null);
  error = signal<string | null>(null);

  @ViewChild('messagesContainer') messagesContainer?: ElementRef<HTMLDivElement>;

  readonly abiertoId = signal<string | null>(null);
  readonly traducciones = signal<Record<string, string>>({});
  readonly fijados = signal<Record<string, string>>({});

  readonly reacciones = signal<Record<string, string>>({});

  readonly grabando = signal(false);
  readonly segundosGrabacion = signal(0);
  readonly enviandoAudio = signal(false);
  readonly reproduciendoId = signal<string | null>(null);
  readonly progresoAudio = signal<Record<string, number>>({});
  readonly tiempoAudio = signal<Record<string, string>>({});
  readonly duracionAudioMap = signal<Record<string, string>>({});
  readonly velocidades = signal<Record<string, number>>({});
  readonly transcripciones = signal<Record<string, string>>({});
  readonly transcripcionAbierta = signal<Record<string, boolean>>({});
  readonly transcribiendoId = signal<string | null>(null);

  private audioActual: HTMLAudioElement | null = null;
  private audioClave: string | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunksAudio: Blob[] = [];
  private streamGrabacion: MediaStream | null = null;
  private cronometroGrabacion: ReturnType<typeof setInterval> | null = null;
  private inicioGrabacion = 0;
  private cancelarGrabacionFlag = false;
  private contactoGrabacion: Contact | null = null;

  empezarPulsacion(evento: PointerEvent): void {
    this.pulsacionLarga = false;
    this.cancelarPulsacion();

    this.temporizadorPulsacion = setTimeout(() => {
      this.pulsacionLarga = true;
      this.abrirProgramacion();
    }, 550);
  }

  terminarPulsacion(): void {
    // Si ya se abrió el panel de programar, este clic no debe enviar el mensaje.
    if (this.pulsacionLarga) {
      this.pulsacionLarga = false;
      setTimeout(() => this.cancelarPulsacion(), 0);
    } else {
      this.cancelarPulsacion();
    }
  }

  cancelarPulsacion(): void {
    if (this.temporizadorPulsacion) {
      clearTimeout(this.temporizadorPulsacion);
      this.temporizadorPulsacion = null;
    }
  }

  readonly previsualizacion = computed(() => {
    if (this.modoUnaVez() === 'TIEMPO') {
      const minutos = this.minutosProgramados() ?? 60;
      const cuando = new Date(Date.now() + minutos * 60000);
      return `${this.distancia(minutos)} · ${this.formato(cuando)}`;
    }

    const fecha = this.fechaElegida();
    if (!fecha) return 'Elige día, mes, año y hora';
    return this.formato(fecha);
  });

  private isoFecha(fecha: Date): string {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
  }

  private isoHora(fecha: Date): string {
    const hora = String(fecha.getHours()).padStart(2, '0');
    const minuto = String(fecha.getMinutes()).padStart(2, '0');
    return `${hora}:${minuto}`;
  }

  private distancia(minutos: number): string {
    if (minutos < 60) return `en ${minutos} min`;
    if (minutos === 60) return 'en 1 hora';
    if (minutos < 1440) return `en ${minutos / 60} horas`;
    return 'en 24 horas';
  }

  private formato(fecha: Date): string {
    return fecha.toLocaleString('es-CO', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private fechaElegida(): Date | null {
    const dia = this.diaProgramado();
    const mes = this.mesProgramado();
    const anio = this.anioProgramado();
    const hora = this.horaProgramada() ?? 0;
    const minuto = this.minutoProgramado() ?? 0;

    if (!dia || !mes || !anio) return null;
    if (hora < 0 || hora > 23 || minuto < 0 || minuto > 59) return null;

    const fecha = new Date(anio, mes - 1, dia, hora, minuto);
    if (fecha.getDate() !== dia || fecha.getMonth() !== mes - 1) return null;
    return fecha;
  }

  cambiarTipoProgramacion(tipo: TipoProgramacion): void {
    this.tipoProgramacion.set(tipo);
    if (tipo !== 'UNA_VEZ') {
      this.modoUnaVez.set('FECHA');
    }
    this.llenarFechaDeHoy();
  }

  private llenarFechaDeHoy(): void {
    const ahora = new Date();
    if (!this.diaProgramado()) this.diaProgramado.set(ahora.getDate());
    if (!this.mesProgramado()) this.mesProgramado.set(ahora.getMonth() + 1);
    if (!this.anioProgramado()) this.anioProgramado.set(ahora.getFullYear());
    if (this.horaProgramada() === null) this.horaProgramada.set(ahora.getHours() + 1);
  }

  cambiarModoUnaVez(modo: 'TIEMPO' | 'FECHA'): void {
    this.modoUnaVez.set(modo);
    if (modo === 'FECHA') this.llenarFechaDeHoy();
  }

  abrirProgramacion(): void {
    this.errorProgramar.set(null);
    this.programarAbierto.set(true);
  }

  guardarProgramacion(): void {
    const contacto = this.svc.activeContact();

    if (!contacto) {
      this.errorProgramar.set('Abre un chat para programar el mensaje.');
      return;
    }
    if (!this.message().trim()) {
      this.errorProgramar.set('Escribe el mensaje antes de programarlo.');
      return;
    }

    const tipo = this.tipoProgramacion();
    const porTiempo = this.modoUnaVez() === 'TIEMPO';
    const minutos = porTiempo ? this.minutosProgramados() : null;
    const fecha = porTiempo ? null : this.fechaElegida();

    if (!porTiempo && !fecha) {
      this.errorProgramar.set('Revisa el día, el mes y la hora: esa fecha no existe.');
      return;
    }
    if (fecha && fecha.getTime() <= Date.now()) {
      this.errorProgramar.set('Esa fecha ya pasó. Elige una hora futura.');
      return;
    }

    this.guardandoProgramacion.set(true);
    this.errorProgramar.set(null);

    this.programados.programar({
      destinatarioId: contacto.id,
      contenido: this.message().trim(),
      tipo,
      minutos: minutos ?? undefined,
      fecha: fecha ? this.isoFecha(fecha) : undefined,
      hora: fecha ? this.isoHora(fecha) : undefined,
      diaSemana: tipo === 'SEMANAL' ? new Date().getDay() || 7 : undefined,
      diaMes: tipo === 'MENSUAL' ? new Date().getDate() : undefined,
    }).subscribe({
      next: (guardado) => {
        this.guardandoProgramacion.set(false);
        this.programarAbierto.set(false);
        this.message.set('');
        this.toasts.show(`Mensaje programado: ${guardado.etiqueta}`);
      },
      error: (respuesta) => {
        this.guardandoProgramacion.set(false);
        this.errorProgramar.set(
          respuesta?.error?.message ?? 'No se pudo programar el mensaje.'
        );
      }
    });
  }

  get textoListo(): boolean {
    return this.message().trim().length > 0;
  }

  conversacionActual(): string | null {
    return this.svc.activeContact()?.conversationId ?? null;
  }

  alternarPanelComandos(): void {
    this.panelComandos.set(!this.panelComandos());
  }

  cerrarPanelComandos(): void {
    this.panelComandos.set(false);
  }

  escribirComando(comando: string): void {
    this.message.set(comando);
    this.panelComandos.set(false);
    this.sugerencias.set([]);

    const campo = document.querySelector<HTMLTextAreaElement>('.composer__campo');
    if (campo) {
      campo.focus();
      campo.style.height = 'auto';
    }
  }

  probarComando(texto: string): void {
    this.panelComandos.set(false);
    this.message.set(texto);
    this.send();
  }

  claveDe(msg: ChatMessage): string {
    return String(msg.id ?? `${msg.time}-${msg.text}`);
  }

  readonly menuId = signal<string | null>(null);

  readonly menuArriba = signal(false);

  /**
   * Abre el menú de un mensaje. Si no hay sitio debajo de la burbuja se abre
   * hacia arriba, para que nunca quede cortado por el borde del panel.
   */
  abrirMenu(msg: ChatMessage, evento: Event): void {
    evento.stopPropagation();
    const clave = this.claveDe(msg);
    const abrir = this.menuId() !== clave;

    this.menuId.set(abrir ? clave : null);
    if (!abrir) return;

    const boton = evento.currentTarget as HTMLElement | null;
    const caja = boton?.closest('.messages')?.getBoundingClientRect();
    const ancla = boton?.getBoundingClientRect();
    if (!caja || !ancla) {
      this.menuArriba.set(false);
      return;
    }

    const altoMenu = 7 * 40 + 12;
    this.menuArriba.set(ancla.bottom + altoMenu > caja.bottom);
  }

  cerrarMenu(): void {
    this.menuId.set(null);
  }

  /** «Reenviar»: deja el texto en el campo para elegir a quién. */
  reenviar(msg: ChatMessage): void {
    this.message.set(msg.text);
    this.cerrarMenu();
    const campo = document.querySelector<HTMLTextAreaElement>('.composer__campo');
    campo?.focus();
  }

  /** «Copiar»: al portapapeles, con el texto quieto si el navegador lo niega. */
  copiar(msg: ChatMessage): void {
    this.cerrarMenu();
    navigator.clipboard?.writeText(msg.text).catch(() => undefined);
  }

  /** «Translate»: alterna la traducción del mensaje en el sitio. */
  traducir(msg: ChatMessage): void {
    this.cerrarMenu();
    const clave = this.claveDe(msg);
    this.traducciones.update((mapa) => {
      const copia = { ...mapa };
      if (copia[clave]) {
        delete copia[clave];
        return copia;
      }
      copia[clave] = this.traducirTexto(msg.text);
      return copia;
    });
  }

  /** «Fijar»: un solo mensaje fijado por conversación. */
  fijar(msg: ChatMessage): void {
    this.cerrarMenu();
    const clave = this.claveDe(msg);
    const contact = this.svc.activeContact();
    if (!contact) return;
    this.fijados.update((mapa) => {
      const copia = { ...mapa };
      if (copia[contact.id] === clave) delete copia[contact.id];
      else copia[contact.id] = clave;
      return copia;
    });
  }

  /** «Anular envío»: solo lo propio y solo si ya existe en el servidor. */
  anularEnvio(msg: ChatMessage): void {
    this.cerrarMenu();
    void this.remove(msg);
  }

  editarDesdeMenu(msg: ChatMessage): void {
    this.cerrarMenu();
    this.startEdit(msg);
  }

  eliminarDesdeMenu(msg: ChatMessage): void {
    this.cerrarMenu();
    void this.remove(msg);
  }

  esMio(msg: ChatMessage): boolean {
    return msg.sender === 'me';
  }

  fijadoDe(msg: ChatMessage): boolean {
    const contact = this.svc.activeContact();
    if (!contact) return false;
    return this.fijados()[contact.id] === this.claveDe(msg);
  }

  fijadoActual(): ChatMessage | null {
    const contact = this.svc.activeContact();
    const clave = contact ? this.fijados()[contact.id] : null;
    if (!clave) return null;
    return this.messages.find((m) => this.claveDe(m) === clave) ?? null;
  }

  translationDe(msg: ChatMessage): string | null {
    return this.traducciones()[this.claveDe(msg)] ?? null;
  }

  /** Traducción mínima para el botón del menú, sin salir del navegador. */
  private traducirTexto(texto: string): string {
    const saludos: Record<string, string> = {
      hola: 'Hello',
      'como estas': 'How are you',
      'como estas como te ha ido': 'How are you, how has it been',
      'bien bien gracias a dios': 'Good, thank God',
      'como vas': 'How is it going',
      'bien y tu': 'Good, and you',
      hi: 'Hola',
    };

    const limpio = texto.trim().toLowerCase();
    return saludos[limpio] ?? `(sin traducir) ${texto}`;
  }

  reaccionDe(msg: ChatMessage): string | null {
    return this.reacciones()[this.claveDe(msg)] ?? null;
  }

  alternarReaccion(msg: ChatMessage, evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    const clave = this.claveDe(msg);
    this.reacciones.update((mapa) => {
      const copia = { ...mapa };
      if (copia[clave]) delete copia[clave];
      else copia[clave] = '❤️';
      return copia;
    });
  }

  iniciales(nombre: string | undefined): string {
    if (!nombre) return '?';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
    return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
  }

  abrirCamara(campo?: HTMLTextAreaElement): void {
    campo?.focus();
  }

  enviarLike(): void {
    this.message.set('❤️');
    this.send();
  }

  ajustarAlto(evento: Event): void {
    const campo = evento.target as HTMLTextAreaElement;
    // Se mide con el ancho real del campo ya pintado: sin esto, al primer
    // carácter el navegador mide antes de que el texto se acomode y el campo
    // salta de alto con cada tecla.
    const ancho = campo.clientWidth;

    if (ancho <= 0) return;

    campo.style.height = 'auto';
    campo.style.width = `${ancho}px`;

    const alto = Math.ceil(campo.scrollHeight);
    const maximo = 3 * 20 + 12;

    campo.style.width = '';
    campo.style.height = `${Math.min(alto, maximo)}px`;
  }

  get grupos(): Array<{ clave: string; etiqueta: string; grupos: GrupoMensajes[] }> {
    const lista = [...this.messages].sort((a, b) => this.momentoDe(a) - this.momentoDe(b));
    const porDia: Array<{ clave: string; etiqueta: string; grupos: GrupoMensajes[] }> = [];

    for (const msg of lista) {
      const fecha = this.fechaDe(msg);
      const claveDia = fecha ? fecha.toDateString() : 'sin-fecha';
      let dia = porDia[porDia.length - 1];
      if (!dia || dia.clave !== claveDia) {
        dia = { clave: claveDia, etiqueta: this.etiquetaDia(fecha), grupos: [] };
        porDia.push(dia);
      }

      const mio = msg.sender === 'me';
      let grupo = dia.grupos[dia.grupos.length - 1];
      if (!grupo || grupo.mio !== mio) {
        grupo = { clave: `${claveDia}-${dia.grupos.length}`, mio, comando: !!msg.comando, mensajes: [] };
        dia.grupos.push(grupo);
      }
      grupo.mensajes.push(msg);
    }

    return porDia;
  }

  ultimoDelHistorial(grupo: GrupoMensajes): boolean {
    const dias = this.grupos;
    const ultimoDia = dias[dias.length - 1];
    const ultimoGrupo = ultimoDia?.grupos[ultimoDia.grupos.length - 1];
    return ultimoGrupo?.clave === grupo.clave;
  }

  private fechaDe(msg: ChatMessage): Date | null {
    const valor = (msg as any).createdAt as string | undefined;
    if (!valor) return null;
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }

  /**
   * Marca de tiempo para ordenar. Los mensajes optimistas todavía no tienen
   * `createdAt`, y si se ordenaran como 0 se irían al principio del hilo:
   * el del servidor manda, el local usa `createdAt` o la hora que muestra.
   */
  private momentoDe(msg: ChatMessage): number {
    const fecha = this.fechaDe(msg);
    if (fecha) return fecha.getTime();

    if (msg.time) {
      const [hora, minuto] = msg.time.split(':').map((parte) => Number(parte));
      if (!Number.isNaN(hora) && !Number.isNaN(minuto)) {
        const hoy = new Date();
        hoy.setHours(hora, minuto, 0, 0);
        return hoy.getTime();
      }
    }

    return Number.MAX_SAFE_INTEGER;
  }

  /** «24 oct. 2026, 17:25» sobre cada mensaje, como en la referencia. */
  fechaLarga(msg: ChatMessage): string {
    const fecha = this.fechaDe(msg);
    if (!fecha) return msg.time ?? '';

    const dia = fecha.toLocaleDateString('es-CO', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    return `${dia}, ${msg.time}`;
  }

  private etiquetaDia(fecha: Date | null): string {
    if (!fecha) return '';
    const hoy = new Date();
    const ayer = new Date();
    ayer.setDate(hoy.getDate() - 1);

    const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (mismoDia(fecha, hoy)) return 'HOY';
    if (mismoDia(fecha, ayer)) return 'AYER';

    return fecha
      .toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
      .toUpperCase();
  }

  private ultimaCarga = '';

  constructor() {
    this.cargarCatalogo();

    effect(() => {
      this.svc.chatHistories();
      this.svc.typing();
      queueMicrotask(() => this.scrollToBottom());
    });

    effect(() => {
      this.svc.scrollAlFinal();
      untracked(() => queueMicrotask(() => this.scrollToBottom()));
    });

    effect(() => {
      const contact = this.svc.activeContact();
      const clave = contact ? `${contact.id}|${contact.conversationId ?? 'nueva'}` : '';
      if (!clave || clave === this.ultimaCarga) return;

      this.ultimaCarga = clave;
      untracked(() => this.cargarHistorial(contact!));
    });
  }

  get messages(): ChatMessage[] {
    const id = this.svc.activeContact()?.id;
    return id ? this.svc.chatHistories()[id] ?? [] : [];
  }

  trackMsg(msg: ChatMessage, index: number): string | number {
    return msg.id ?? `tmp-${index}-${msg.time}`;
  }

  get puedeEscribir(): boolean {
    const contact = this.svc.activeContact();
    if (!contact) return false;
    if (!contact.estado || contact.estado === 'ACEPTADA') return true;
    return contact.estado === 'PENDIENTE' && contact.soySolicitante === true;
  }

  get esSolicitudPendiente(): boolean {
    const contact = this.svc.activeContact();
    return contact?.estado === 'PENDIENTE' && contact?.esSolicitud === true;
  }

  get conversacionCerrada(): boolean {
    const estado = this.svc.activeContact()?.estado;
    return estado === 'RECHAZADA' || estado === 'REPORTADA';
  }

  /** Con los bots en pausa, "/algo" y "@algo" son mensajes normales. */
  get textoEsComando(): boolean {
    if (!FUNCIONES.bots) return false;
    return this.message().trim().startsWith('/') || this.message().trim().startsWith('@');
  }

  get puedeGrabar(): boolean {
    const contact = this.svc.activeContact();
    if (!contact || !this.puedeEscribir || contact.isAi) return false;
    if (contact.tipo && contact.tipo !== 'PERSONAL') return false;
    return true;
  }

  esAudio(msg: ChatMessage): boolean {
    return msg.tipo === 'AUDIO' && !!msg.audioUrl && !msg.deleted;
  }

  urlAudio(url: string | null | undefined): string {
    if (!url) return '';
    return url.startsWith('http') ? url : `${environment.apiUrl}${url}`;
  }

  velocidadDe(msg: ChatMessage): number {
    return this.velocidades()[this.claveDe(msg)] ?? 1;
  }

  formatoSegundos(segundos: number): string {
    const total = Number.isFinite(segundos) && segundos > 0 ? Math.floor(segundos) : 0;
    const minutos = Math.floor(total / 60);
    const seg = total % 60;
    return `${minutos}:${String(seg).padStart(2, '0')}`;
  }

  tiempoAudioActual(msg: ChatMessage): string {
    return this.tiempoAudio()[this.claveDe(msg)] ?? '0:00';
  }

  duracionAudio(msg: ChatMessage): string {
    return this.duracionAudioMap()[this.claveDe(msg)] ?? this.formatoSegundos(msg.duracion ?? 0);
  }

  progresoDe(msg: ChatMessage): number {
    return this.progresoAudio()[this.claveDe(msg)] ?? 0;
  }

  reproduciendo(msg: ChatMessage): boolean {
    return this.reproduciendoId() === this.claveDe(msg);
  }

  alternarAudio(msg: ChatMessage, evento?: Event): void {
    evento?.stopPropagation();
    if (!msg.audioUrl) return;
    const clave = this.claveDe(msg);

    if (this.reproduciendoId() === clave && this.audioActual) {
      this.audioActual.pause();
      this.reproduciendoId.set(null);
      return;
    }

    this.detenerAudio();
    const audio = new Audio(this.urlAudio(msg.audioUrl));
    audio.preload = 'metadata';
    audio.playbackRate = this.velocidadDe(msg);
    this.audioActual = audio;
    this.audioClave = clave;

    audio.onloadedmetadata = () => {
      if (this.audioClave !== clave) return;
      const total = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : (msg.duracion ?? 0);
      this.duracionAudioMap.update((mapa) => ({ ...mapa, [clave]: this.formatoSegundos(total) }));
    };

    audio.ontimeupdate = () => {
      if (this.audioClave !== clave) return;
      const total = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : (msg.duracion ?? 0);
      const pct = total > 0 ? Math.min(100, (audio.currentTime / total) * 100) : 0;
      this.progresoAudio.update((mapa) => ({ ...mapa, [clave]: pct }));
      this.tiempoAudio.update((mapa) => ({ ...mapa, [clave]: this.formatoSegundos(audio.currentTime) }));
    };

    audio.onended = () => {
      if (this.audioClave !== clave) return;
      this.reproduciendoId.set(null);
      this.progresoAudio.update((mapa) => ({ ...mapa, [clave]: 0 }));
      this.tiempoAudio.update((mapa) => ({ ...mapa, [clave]: '0:00' }));
    };

    audio.onerror = () => {
      if (this.audioClave !== clave) return;
      this.reproduciendoId.set(null);
      this.error.set('No se pudo reproducir el audio');
    };

    this.progresoAudio.update((mapa) => ({ ...mapa, [clave]: 0 }));
    this.tiempoAudio.update((mapa) => ({ ...mapa, [clave]: '0:00' }));
    this.reproduciendoId.set(clave);
    void audio.play().catch(() => {
      if (this.audioClave !== clave) return;
      this.reproduciendoId.set(null);
      this.error.set('No se pudo reproducir el audio');
    });
  }

  cambiarVelocidad(msg: ChatMessage, evento?: Event): void {
    evento?.stopPropagation();
    const clave = this.claveDe(msg);
    const actual = this.velocidadDe(msg);
    const opciones = [1, 1.5, 2, 0.5];
    const indice = opciones.indexOf(actual);
    const siguiente = opciones[(indice + 1) % opciones.length];
    this.velocidades.update((mapa) => ({ ...mapa, [clave]: siguiente }));
    if (this.audioClave === clave && this.audioActual) {
      this.audioActual.playbackRate = siguiente;
    }
  }

  buscarAudio(msg: ChatMessage, evento: MouseEvent): void {
    evento.stopPropagation();
    const clave = this.claveDe(msg);
    if (this.audioClave !== clave || !this.audioActual) return;
    const barra = evento.currentTarget as HTMLElement | null;
    if (!barra) return;
    const rect = barra.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (evento.clientX - rect.left) / rect.width));
    const total = Number.isFinite(this.audioActual.duration) && this.audioActual.duration > 0
      ? this.audioActual.duration
      : (msg.duracion ?? 0);
    if (total > 0) this.audioActual.currentTime = ratio * total;
  }

  transcripcionDe(msg: ChatMessage): string | null {
    return this.transcripciones()[this.claveDe(msg)] ?? msg.transcripcion ?? null;
  }

  mostrarTranscripcion(msg: ChatMessage): boolean {
    return !!this.transcripcionAbierta()[this.claveDe(msg)];
  }

  transcribiendo(msg: ChatMessage): boolean {
    return this.transcribiendoId() === this.claveDe(msg);
  }

  alternarTranscripcion(msg: ChatMessage, evento?: Event): void {
    evento?.stopPropagation();
    const clave = this.claveDe(msg);

    if (this.transcripcionAbierta()[clave]) {
      this.transcripcionAbierta.update((mapa) => ({ ...mapa, [clave]: false }));
      return;
    }

    this.transcripcionAbierta.update((mapa) => ({ ...mapa, [clave]: true }));
    if (this.transcripcionDe(msg) || !msg.id) return;

    this.transcribiendoId.set(clave);
    this.chatService.transcribirMensaje(msg.id).pipe(take(1)).subscribe({
      next: (texto) => {
        this.transcribiendoId.set(null);
        this.transcripciones.update((mapa) => ({ ...mapa, [clave]: texto }));
        const contact = this.svc.activeContact();
        if (contact && msg.id) {
          const lista = (this.svc.chatHistories()[contact.id] ?? []).map((m) =>
            m.id === msg.id ? { ...m, transcripcion: texto } : m
          );
          this.svc.setHistorial(contact.id, lista);
        }
      },
      error: (err) => {
        this.transcribiendoId.set(null);
        this.transcripcionAbierta.update((mapa) => ({ ...mapa, [clave]: false }));
        this.error.set(this.mensajeError(err, 'No se pudo convertir el audio a texto'));
      },
    });
  }

  private detenerAudio(): void {
    if (this.audioActual) {
      const audio = this.audioActual;
      this.audioActual = null;
      audio.onloadedmetadata = null;
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
      } catch {
        // sin audio activo
      }
    }
    this.audioClave = null;
    this.reproduciendoId.set(null);
  }

  async empezarGrabacion(): Promise<void> {
    if (!this.puedeGrabar || this.grabando() || this.enviandoAudio()) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      this.error.set('Tu navegador no permite grabar audio');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidatos = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mime = candidatos.find((tipo) => MediaRecorder.isTypeSupported(tipo));
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);

      this.streamGrabacion = stream;
      this.mediaRecorder = recorder;
      this.chunksAudio = [];
      this.cancelarGrabacionFlag = false;
      this.contactoGrabacion = this.svc.activeContact();
      this.inicioGrabacion = Date.now();

      recorder.ondataavailable = (evento) => {
        if (evento.data && evento.data.size > 0) this.chunksAudio.push(evento.data);
      };
      recorder.onstop = () => void this.finalizarGrabacion();
      recorder.onerror = () => {
        this.error.set('No se pudo grabar el audio');
        this.limpiarGrabacion();
      };

      recorder.start();
      this.segundosGrabacion.set(0);
      this.grabando.set(true);
      this.error.set(null);
      this.pararCronometro();
      this.cronometroGrabacion = setInterval(() => {
        const seg = Math.floor((Date.now() - this.inicioGrabacion) / 1000);
        this.segundosGrabacion.set(seg);
        if (seg >= 300) this.detenerYEnviarAudio();
      }, 250);
    } catch (err) {
      const nombre = (err as { name?: string } | null)?.name;
      this.error.set(
        nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError'
          ? 'Permiso de micrófono denegado'
          : 'No se pudo acceder al micrófono'
      );
      this.limpiarGrabacion();
    }
  }

  cancelarGrabacion(): void {
    this.cancelarGrabacionFlag = true;
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ya detenido
      }
    }
    this.pararCronometro();
    this.detenerStreamGrabacion();
    this.grabando.set(false);
    this.segundosGrabacion.set(0);
    this.contactoGrabacion = null;
  }

  detenerYEnviarAudio(): void {
    const recorder = this.mediaRecorder;
    if (!recorder || recorder.state === 'inactive') return;
    this.cancelarGrabacionFlag = false;
    this.pararCronometro();
    this.grabando.set(false);
    try {
      recorder.stop();
    } catch {
      this.limpiarGrabacion();
    }
  }

  private async finalizarGrabacion(): Promise<void> {
    const cancelada = this.cancelarGrabacionFlag;
    const duracion = Math.max(1, Math.round((Date.now() - this.inicioGrabacion) / 1000));
    const tipoMime = (this.mediaRecorder?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const chunks = [...this.chunksAudio];
    const contact = this.contactoGrabacion;
    const recorder = this.mediaRecorder;

    this.mediaRecorder = null;
    this.chunksAudio = [];
    this.contactoGrabacion = null;
    this.cancelarGrabacionFlag = false;
    this.detenerStreamGrabacion();
    this.segundosGrabacion.set(0);

    if (cancelada || !recorder) return;

    const blob = new Blob(chunks, { type: tipoMime });
    if (!blob.size) {
      this.error.set('No se pudo grabar el audio');
      return;
    }
    if (!contact) return;

    this.enviandoAudio.set(true);
    this.error.set(null);

    const extension = tipoMime.includes('mp4')
      ? 'm4a'
      : tipoMime.includes('ogg')
        ? 'ogg'
        : tipoMime.includes('wav')
          ? 'wav'
          : 'weba';
    const nombre = `audio-${Date.now()}.${extension}`;

    this.chatService.subirAudio(blob, nombre).pipe(take(1)).subscribe({
      next: (url) => {
        this.chatService.enviarAudio(contact.id, contact.conversationId ?? null, url, duracion).pipe(take(1)).subscribe({
          next: (conversacion) => {
            this.enviandoAudio.set(false);
            this.svc.aplicarConversacion(conversacion);
            this.ultimaCarga = `${contact.id}|${conversacion.id}`;
          },
          error: (err) => {
            this.enviandoAudio.set(false);
            this.error.set(this.mensajeError(err, 'No se pudo enviar el audio'));
          },
        });
      },
      error: (err) => {
        this.enviandoAudio.set(false);
        this.error.set(this.mensajeError(err, 'No se pudo subir el audio'));
      },
    });
  }

  private pararCronometro(): void {
    if (this.cronometroGrabacion) {
      clearInterval(this.cronometroGrabacion);
      this.cronometroGrabacion = null;
    }
  }

  private detenerStreamGrabacion(): void {
    if (this.streamGrabacion) {
      this.streamGrabacion.getTracks().forEach((track) => track.stop());
      this.streamGrabacion = null;
    }
  }

  private limpiarGrabacion(): void {
    this.pararCronometro();
    this.detenerStreamGrabacion();
    this.mediaRecorder = null;
    this.chunksAudio = [];
    this.contactoGrabacion = null;
    this.grabando.set(false);
    this.segundosGrabacion.set(0);
  }

  ngOnDestroy(): void {
    this.detenerAudio();
    this.cancelarGrabacionFlag = true;
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ya detenido
      }
    }
    this.limpiarGrabacion();
  }

  send(): void {
    if (this.editingId()) {
      this.confirmEdit();
      return;
    }

    const text = this.message().trim();
    const contact = this.svc.activeContact();
    if (!text || !contact || !this.puedeEscribir) return;

    if (this.textoEsComando) {
      this.ejecutarComando(text);
      return;
    }

    this.svc.sendMessage(text);
    this.message.set('');

    const campo = document.querySelector<HTMLTextAreaElement>('.composer__campo');
    if (campo) campo.style.height = 'auto';
    this.error.set(null);
    this.sending.set(true);

    if (contact.tipo && contact.tipo !== 'PERSONAL' && contact.empresaId && contact.conversationId) {
      this.chatService.enviarEmpresa(contact.empresaId, contact.conversationId, text).pipe(take(1)).subscribe({
        next: () => {
          this.sending.set(false);
          this.ultimaCarga = '';
          this.cargarHistorial(contact);
        },
        error: (err) => {
          this.sending.set(false);
          this.svc.setHistorial(
            contact.id,
            this.messages.filter(m => !(m.sender === 'me' && m.text === text && !m.id))
          );
          this.error.set(this.mensajeError(err, 'No se pudo enviar el mensaje'));
        },
      });
      return;
    }

    const peticion = contact.conversationId
      ? this.chatService.responder(contact.conversationId, text)
      : this.chatService.enviar(contact.id, text);

    peticion.pipe(take(1)).subscribe({
      next: (conversacion) => {
        this.sending.set(false);
        this.svc.aplicarConversacion(conversacion);
        this.ultimaCarga = `${contact.id}|${conversacion.id}`;
      },
      error: (err) => {
        this.sending.set(false);
        this.svc.setHistorial(
          contact.id,
          this.messages.filter(m => !(m.sender === 'me' && m.text === text && !m.id))
        );
        this.error.set(this.mensajeError(err, 'No se pudo enviar el mensaje'));
      },
    });
  }

  private ejecutarComando(texto: string): void {
    const contact = this.svc.activeContact();
    if (!contact || this.ejecutandoComando()) return;

    this.svc.agregarMensaje(contact.id, {
      sender: 'me',
      text: texto,
      time: this.hora(new Date().toISOString()),
      createdAt: new Date().toISOString(),
      comandoChat: true,
    } as any);

    this.message.set('');
    this.sugerencias.set([]);
    this.ejecutandoComando.set(true);

    const campo = document.querySelector<HTMLTextAreaElement>('.composer__campo');
    if (campo) campo.style.height = 'auto';

    this.comandos.enviarMensaje(texto, contact.conversationId ?? null)
      .pipe(take(1))
      .subscribe({
        next: (respuesta) => this.recibirComando(respuesta),
        error: () => {
          this.ejecutandoComando.set(false);
          this.svc.agregarMensaje(contact.id, {
            sender: 'them',
            text: 'No pude ejecutar ese comando. Inténtalo otra vez.',
            time: this.hora(new Date().toISOString()),
            createdAt: new Date().toISOString(),
            comando: true,
          } as any);
        },
      });
  }

  private recibirComando(respuesta: RespuestaComando): void {
    const contact = this.svc.activeContact();
    this.ejecutandoComando.set(false);
    if (!contact) return;

    this.comandoPendiente.set(respuesta.requiereConfirmacion ? respuesta : null);

    this.svc.agregarMensaje(contact.id, {
      sender: 'them',
      text: respuesta.mensaje,
      time: this.hora(new Date().toISOString()),
      createdAt: new Date().toISOString(),
      comando: true,
      comandoNombre: respuesta.comando,
      confirmacion: respuesta.requiereConfirmacion,
      parametros: respuesta.parametros,
      exito: respuesta.tipo === 'ejecutado',
      estadoComando: respuesta.tipo,
    } as any);
  }

  confirmarComando(): void {
    const contact = this.svc.activeContact();
    if (!contact) return;

    this.ejecutandoComando.set(true);
    this.comandos.confirmar(contact.conversationId ?? null)
      .pipe(take(1))
      .subscribe({
        next: (respuesta) => {
          this.comandoPendiente.set(null);
          this.recibirComando(respuesta);
        },
        error: () => this.ejecutandoComando.set(false),
      });
  }

  cancelarComando(): void {
    const contact = this.svc.activeContact();
    if (!contact) return;

    this.comandos.cancelar(contact.conversationId ?? null)
      .pipe(take(1))
      .subscribe({
        next: (respuesta) => {
          this.comandoPendiente.set(null);
          this.recibirComando(respuesta);
        },
        error: () => {},
      });
  }

  private readonly atajosIa = [
    { nombre: '@ia', descripcion: 'pídelo con tus palabras' },
    { nombre: '@listar', descripcion: 'ver todos los comandos' },
    { nombre: '@lista:google', descripcion: 'comandos de Google' },
    { nombre: '@lista:github', descripcion: 'comandos de GitHub' },
  ];

  sugerenciasComando(): { nombre: string; descripcion: string }[] {
    if (!FUNCIONES.bots) return [];

    const escrito = this.message().trim();
    if (!escrito.includes(' ')) {
      const prefijo = escrito.toLowerCase();
      if (escrito.startsWith('@')) {
        return this.atajosIa.filter((atajo) => atajo.nombre.startsWith(prefijo)).slice(0, 5);
      }
      if (!escrito.startsWith('/')) return [];
      return this.sugerencias()
        .filter((comando) => comando.nombre.toLowerCase().startsWith(prefijo))
        .slice(0, 6);
    }

    return [];
  }

  elegirSugerencia(nombre: string): void {
    this.message.set(nombre + ' ');
    const campo = document.querySelector<HTMLTextAreaElement>('.composer__campo');
    if (campo) campo.focus();
  }

  private cargarCatalogo(): void {
    if (!FUNCIONES.bots) return;

    this.comandos.getGuia().pipe(take(1)).subscribe({
      next: (catalogo) => this.sugerencias.set(catalogo.comandos),
      error: () => this.sugerencias.set([]),
    });
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
    if (event.key === 'Escape' && this.editingId()) {
      this.cancelEdit();
    }
  }

  startEdit(msg: ChatMessage): void {
    if (!msg.id || !msg.canEdit) return;
    this.editingId.set(msg.id);
    this.message.set(msg.text);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.message.set('');
  }

  confirmEdit(): void {
    const id = this.editingId();
    const text = this.message().trim();
    const contact = this.svc.activeContact();
    if (!id || !text || !contact) return;

    this.error.set(null);
    this.chatService.editarMensaje(id, { content: text })
      .pipe(take(1))
      .subscribe({
        next: (updated) => {
          this.svc.actualizarMensaje(contact.id, this.svc.mensajeAUi(updated, contact.id));
          this.cancelEdit();
        },
        error: (err) =>
          this.error.set(this.mensajeError(err, 'No se pudo editar el mensaje')),
      });
  }

  async remove(msg: ChatMessage): Promise<void> {
    const contact = this.svc.activeContact();
    if (!msg.id || !contact) return;

    const confirmed = await this.confirmationModal.confirmDelete('este mensaje');
    if (!confirmed) return;

    this.error.set(null);
    this.chatService.borrarMensaje(msg.id)
      .pipe(take(1))
      .subscribe({
        next: (deleted) =>
          this.svc.actualizarMensaje(contact.id, this.svc.mensajeAUi(deleted, contact.id)),
        error: (err) =>
          this.error.set(this.mensajeError(err, 'No se pudo eliminar el mensaje')),
      });
  }

  aceptarSolicitud(): void {
    this.resolverSolicitud('aceptar');
  }

  rechazarSolicitud(): void {
    this.resolverSolicitud('rechazar');
  }

  reintentar(): void {
    const contact = this.svc.activeContact();
    if (!contact) return;
    this.ultimaCarga = '';
    this.cargarHistorial(contact);
  }

  private cargarHistorial(contact: Contact): void {
    if (!contact.conversationId) {

      if (!this.messages.length) this.svc.setHistorial(contact.id, []);
      return;
    }

    if (contact.tipo && contact.tipo !== 'PERSONAL' && contact.empresaId) {
      this.cargando.set(true);
      this.error.set(null);

      this.chatService.mensajesEmpresa(contact.empresaId, contact.conversationId).pipe(take(1)).subscribe({
        next: (mensajes) => {
          this.cargando.set(false);
          this.svc.setHistorial(
            contact.id,
            mensajes.map((mensaje) => ({
              id: mensaje.id,
              sessionId: mensaje.conversacionId,
              senderId: mensaje.autorId ?? '',
              senderName: mensaje.autorNombre ?? '',
              content: mensaje.contenido,
              createdAt: mensaje.creadoEn,
              sender: mensaje.propio ? 'me' : 'them',
              text: mensaje.contenido,
              time: this.hora(mensaje.creadoEn),
            })) as any,
          );
        },
        error: (err) => {
          this.cargando.set(false);
          this.error.set(this.mensajeError(err, 'No se pudo cargar la conversación'));
        },
      });
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    this.chatService.abrir(contact.conversationId)
      .pipe(take(1))
      .subscribe({
        next: (conversacion) => {
          this.cargando.set(false);
          this.svc.aplicarConversacion(conversacion);
          this.cargarComandos(contact);
        },
        error: (err) => {
          this.cargando.set(false);
          this.error.set(this.mensajeError(err, 'No se pudo cargar la conversación'));
        },
      });
  }

  private cargarComandos(contact: Contact): void {
    if (!FUNCIONES.bots || !contact.conversationId) return;

    this.comandos.historial(contact.conversationId)
      .pipe(take(1))
      .subscribe({
        next: (historial) => {
          if (!historial.length) return;

          const mensajes: ChatMessage[] = historial.map((fila) => {
            const fecha = new Date(fila.creadoEn);
            return {
              id: fila.id,
              sender: fila.autor === 'yo' ? 'me' : 'them',
              text: fila.texto,
              time: this.hora(fecha.toISOString()),
              createdAt: fecha.toISOString(),
              comando: fila.autor !== 'yo',
              comandoChat: fila.autor === 'yo',
              comandoNombre: fila.comando,
              exito: fila.autor !== 'yo' && fila.estado === 'ejecutado' ? true : undefined,
              estadoComando: fila.autor === 'yo' ? null : fila.estado,
            };
          });

          this.svc.fusionarComandos(contact.id, mensajes);
        },
        error: () => {}
      });
  }

  private hora(valor: string): string {
    if (!valor) return '';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }

  private resolverSolicitud(accion: 'aceptar' | 'rechazar'): void {
    const contact = this.svc.activeContact();
    const conversacionId = contact?.conversationId;
    if (!contact || !conversacionId) return;

    this.error.set(null);
    const peticion = accion === 'aceptar'
      ? this.chatService.aceptar(conversacionId)
      : this.chatService.rechazar(conversacionId);

    peticion.pipe(take(1)).subscribe({
      next: (conversacion) => this.svc.aplicarConversacion(conversacion),
      error: (err) =>
        this.error.set(this.mensajeError(err, 'No se pudo responder la solicitud')),
    });
  }

  private mensajeError(err: any, porDefecto: string): string {
    const detalle = err?.error?.message ?? err?.error?.error;
    return typeof detalle === 'string' && detalle ? detalle : porDefecto;
  }

  private scrollToBottom(): void {
    const el = this.messagesContainer?.nativeElement;
    if (el) el.scrollTop = el.scrollHeight;
  }
}
