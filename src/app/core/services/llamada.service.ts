import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { isPlatformBrowser } from '@angular/common';
import { take } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ToastService } from './toast.service';
import {
  ContactoLlamada,
  LlamadaDto,
  LlamadaEnVivo,
  LlamadaTipo,
  SenalDto,
  SenalLlamadaDto,
  SenalesLlamadaDto,
} from '../models/llamada.model';

@Injectable({ providedIn: 'root' })
export class LlamadaService {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  private readonly plataforma = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly api = `${environment.apiUrl}/api/chats/llamadas`;

  readonly estado = signal<'idle' | 'entrante' | 'llamando' | 'conectada'>('idle');
  readonly llamada = signal<LlamadaDto | null>(null);
  readonly contacto = signal<ContactoLlamada | null>(null);
  readonly tipo = signal<LlamadaTipo>('AUDIO');
  readonly esVideo = computed(() => this.tipo() === 'VIDEO');
  readonly silenciado = signal(false);
  readonly camaraApagada = signal(false);
  readonly segundos = signal(0);
  readonly localStream = signal<MediaStream | null>(null);
  readonly remotoStream = signal<MediaStream | null>(null);
  readonly error = signal<string | null>(null);
  readonly ocupado = computed(() => this.estado() !== 'idle');

  private pc: RTCPeerConnection | null = null;
  private ultimoSeq = 0;
  private sondeo: ReturnType<typeof setInterval> | null = null;
  private reloj: ReturnType<typeof setInterval> | null = null;
  private esperaEntrante: ReturnType<typeof setTimeout> | null = null;
  private pendientesIce: RTCIceCandidateInit[] = [];
  private ofertaRemota: RTCSessionDescriptionInit | null = null;

  async iniciar(conversacionId: string, tipo: LlamadaTipo, contacto: ContactoLlamada): Promise<void> {
    if (!this.plataforma || this.estado() !== 'idle') return;

    this.error.set(null);
    this.tipo.set(tipo);
    this.contacto.set(contacto);
    this.llamada.set(null);
    this.silenciado.set(false);
    this.camaraApagada.set(false);
    this.segundos.set(0);
    this.ultimoSeq = 0;
    this.ofertaRemota = null;
    this.pendientesIce = [];
    this.estado.set('llamando');

    try {
      const stream = await this.pedirMedios(tipo);
      if (this.estado() !== 'llamando') {
        this.detenerStream(stream);
        return;
      }
      this.localStream.set(stream);
      this.crearPc(stream);

      const oferta = await this.pc!.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: tipo === 'VIDEO',
      });
      await this.pc!.setLocalDescription(oferta);

      this.http
        .post<LlamadaDto>(`${environment.apiUrl}/api/chats/${conversacionId}/llamadas`, { tipo })
        .pipe(take(1))
        .subscribe({
          next: (dto) => {
            if (this.estado() !== 'llamando') {
              this.colgarRemoto(dto.id);
              return;
            }
            this.llamada.set(dto);
            this.iniciarSondeo();
            this.postSenal(dto.id, { tipo: 'OFFER', sdp: oferta.sdp ?? undefined });
          },
          error: (err) => this.terminarConAviso(this.mensajeError(err, 'No se pudo iniciar la llamada')),
        });
    } catch (err) {
      this.terminarConAviso(this.mensajeMedios(err));
    }
  }

  async aceptar(): Promise<void> {
    if (this.estado() !== 'entrante' || !this.plataforma) return;

    const l = this.llamada();
    if (!l) return;

    this.pararTimbre();
    this.limpiarEsperaEntrante();

    try {
      const stream = await this.pedirMedios(l.tipo);
      if (this.estado() !== 'entrante') {
        this.detenerStream(stream);
        return;
      }
      this.localStream.set(stream);
      this.crearPc(stream);

      this.http.post<LlamadaDto>(`${this.api}/${l.id}/aceptar`, {}).pipe(take(1)).subscribe({
        next: (dto) => {
          this.llamada.set(dto);
          this.estado.set('conectada');
          this.iniciarReloj();
          void this.prepararRespuestaSiToca();
        },
        error: (err) => this.terminarConAviso(this.mensajeError(err, 'No se pudo aceptar la llamada')),
      });
    } catch (err) {
      this.rechazarRemoto(l.id);
      this.terminarConAviso(this.mensajeMedios(err));
    }
  }

  rechazar(): void {
    const id = this.llamada()?.id;
    this.pararTimbre();
    this.limpiarTodo();
    if (id) {
      this.http.post(`${this.api}/${id}/rechazar`, {}).pipe(take(1)).subscribe({ error: () => {} });
    }
  }

  colgar(): void {
    if (this.estado() === 'idle') return;
    if (this.estado() === 'entrante') {
      this.rechazar();
      return;
    }
    const id = this.llamada()?.id;
    this.limpiarTodo();
    if (id) {
      this.http.post(`${this.api}/${id}/colgar`, {}).pipe(take(1)).subscribe({ error: () => {} });
    }
  }

  alternarSilencio(): void {
    const activarSilencio = !this.silenciado();
    this.silenciado.set(activarSilencio);
    this.localStream()?.getAudioTracks().forEach((track) => {
      track.enabled = !activarSilencio;
    });
  }

  alternarCamara(): void {
    if (this.tipo() !== 'VIDEO') return;
    const apagar = !this.camaraApagada();
    this.camaraApagada.set(apagar);
    this.localStream()?.getVideoTracks().forEach((track) => {
      track.enabled = !apagar;
    });
  }

  recibirEvento(ev: LlamadaEnVivo): void {
    if (!ev || !ev.llamadaId) return;

    if (ev.senalTipo) {
      this.recibirSenal(ev);
      return;
    }

    if (ev.estado === 'SONANDO') {
      if (this.estado() !== 'idle' || this.llamada()?.id === ev.llamadaId) return;
      this.prepararEntrante(ev);
      return;
    }

    if (this.llamada()?.id !== ev.llamadaId) return;

    if (ev.estado === 'ACEPTADA') {
      if (this.estado() === 'llamando') {
        this.estado.set('conectada');
        this.iniciarReloj();
      }
      return;
    }

    if (ev.estado === 'RECHAZADA') {
      this.terminarConAviso('Llamada rechazada');
      return;
    }

    if (ev.estado === 'FINALIZADA') {
      const aviso = this.estado() === 'llamando' ? 'Llamada finalizada' : 'Llamada finalizada';
      this.terminarConAviso(aviso);
    }
  }

  private prepararEntrante(ev: LlamadaEnVivo): void {
    this.tipo.set(ev.tipo);
    this.contacto.set({ id: ev.deId, name: ev.deNombre, avatar: '' });
    this.llamada.set({
      id: ev.llamadaId,
      conversacionId: ev.conversacionId,
      deId: ev.deId,
      deNombre: ev.deNombre,
      paraId: ev.paraId,
      paraNombre: ev.paraNombre,
      tipo: ev.tipo,
      estado: 'SONANDO',
      creadoEn: Date.now(),
    });
    this.error.set(null);
    this.silenciado.set(false);
    this.camaraApagada.set(false);
    this.segundos.set(0);
    this.ultimoSeq = 0;
    this.ofertaRemota = null;
    this.pendientesIce = [];
    this.estado.set('entrante');
    this.iniciarSondeo();
    this.sonarTimbre();
    this.esperaEntrante = setTimeout(() => {
      if (this.estado() === 'entrante') this.rechazar();
    }, 40000);
  }

  private recibirSenal(ev: LlamadaEnVivo): void {
    if (this.llamada()?.id !== ev.llamadaId) return;
    if (ev.seq != null) {
      if (ev.seq <= this.ultimoSeq) return;
      this.ultimoSeq = ev.seq;
    }
    if (!ev.senalTipo) return;
    void this.procesarSenal(ev.senalTipo as SenalDto['tipo'], ev.sdp ?? null, ev.candidate ?? null);
  }

  private async procesarSenal(tipo: string, sdp: string | null, candidate: string | null): Promise<void> {
    if (tipo === 'OFFER') {
      if (!sdp) return;
      this.ofertaRemota = { type: 'offer', sdp };
      if (this.estado() === 'conectada') await this.prepararRespuestaSiToca();
      return;
    }

    if (tipo === 'ICE') {
      if (!candidate) return;
      let init: RTCIceCandidateInit;
      try {
        init = JSON.parse(candidate);
      } catch {
        return;
      }
      if (this.pc?.remoteDescription) {
        this.pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => undefined);
      } else {
        this.pendientesIce.push(init);
      }
      return;
    }

    if (tipo === 'ANSWER') {
      if (!this.pc || !sdp) return;
      if (this.estado() !== 'llamando' && this.estado() !== 'conectada') return;
      try {
        await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
        await this.aplicarPendientesIce();
      } catch {
        this.error.set('No se pudo establecer la conexión');
      }
    }
  }

  private async prepararRespuestaSiToca(): Promise<void> {
    const oferta = this.ofertaRemota;
    if (!oferta || !this.pc || this.estado() !== 'conectada') return;
    this.ofertaRemota = null;
    try {
      await this.pc.setRemoteDescription(new RTCSessionDescription(oferta));
      await this.aplicarPendientesIce();
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      const id = this.llamada()?.id;
      if (id) this.postSenal(id, { tipo: 'ANSWER', sdp: answer.sdp ?? undefined });
    } catch {
      this.error.set('No se pudo establecer la conexión');
    }
  }

  private async aplicarPendientesIce(): Promise<void> {
    if (!this.pc?.remoteDescription || !this.pendientesIce.length) return;
    const lista = [...this.pendientesIce];
    this.pendientesIce = [];
    for (const init of lista) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {
        continue;
      }
    }
  }

  private crearPc(stream: MediaStream): void {
    const pc = new RTCPeerConnection({
      iceServers: [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:global.stun.twilio.com:3478',
          ],
        },
      ],
    });
    this.pc = pc;

    for (const track of stream.getTracks()) {
      pc.addTrack(track, stream);
    }

    pc.onicecandidate = (evento) => {
      const id = this.llamada()?.id;
      if (!id || !evento.candidate) return;
      this.postSenal(id, { tipo: 'ICE', candidate: JSON.stringify(evento.candidate.toJSON()) });
    };

    pc.ontrack = (evento) => {
      const remoto = evento.streams[0] ?? new MediaStream([evento.track]);
      this.remotoStream.set(remoto);
    };

    pc.onconnectionstatechange = () => {
      if (!this.pc) return;
      if (pc.connectionState === 'failed') {
        this.error.set('Se perdió la conexión de la llamada');
      }
    };
  }

  private iniciarSondeo(): void {
    this.detenerSondeo();
    void this.sondear();
    this.sondeo = setInterval(() => void this.sondear(), 1200);
  }

  private detenerSondeo(): void {
    if (this.sondeo) {
      clearInterval(this.sondeo);
      this.sondeo = null;
    }
  }

  private sondear(): void {
    const l = this.llamada();
    if (!l) return;
    const id = l.id;
    const params = new HttpParams().set('desde', String(this.ultimoSeq));

    this.http.get<SenalesLlamadaDto>(`${this.api}/${id}/senales`, { params }).pipe(take(1)).subscribe({
      next: (res) => {
        if (this.llamada()?.id !== id) return;

        for (const s of res.senales ?? []) {
          if (s.seq <= this.ultimoSeq) continue;
          this.ultimoSeq = s.seq;
          void this.procesarSenal(s.tipo, s.sdp ?? null, s.candidate ?? null);
        }

        if (res.estado === 'RECHAZADA') {
          this.terminarConAviso('Llamada rechazada');
        } else if (res.estado === 'FINALIZADA') {
          const aviso = this.estado() === 'entrante' ? 'Llamada perdida' : 'Llamada finalizada';
          this.terminarConAviso(aviso);
        }
      },
      error: () => {},
    });
  }

  private iniciarReloj(): void {
    if (this.reloj) clearInterval(this.reloj);
    this.segundos.set(0);
    this.reloj = setInterval(() => this.segundos.update((s) => s + 1), 1000);
  }

  private postSenal(id: string, senal: SenalLlamadaDto): void {
    this.http.post(`${this.api}/${id}/senal`, senal).pipe(take(1)).subscribe({ error: () => {} });
  }

  private colgarRemoto(id: string): void {
    this.http.post(`${this.api}/${id}/colgar`, {}).pipe(take(1)).subscribe({ error: () => {} });
  }

  private rechazarRemoto(id: string): void {
    this.http.post(`${this.api}/${id}/rechazar`, {}).pipe(take(1)).subscribe({ error: () => {} });
  }

  private terminarConAviso(aviso: string): void {
    this.pararTimbre();
    this.limpiarTodo();
    if (aviso) this.toasts.show(aviso);
  }

  private limpiarTodo(): void {
    this.detenerSondeo();
    this.limpiarEsperaEntrante();
    if (this.reloj) {
      clearInterval(this.reloj);
      this.reloj = null;
    }

    if (this.pc) {
      const pc = this.pc;
      this.pc = null;
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // sin conexión abierta
      }
    }

    const stream = this.localStream();
    if (stream) this.detenerStream(stream);

    this.localStream.set(null);
    this.remotoStream.set(null);
    this.ofertaRemota = null;
    this.pendientesIce = [];
    this.ultimoSeq = 0;
    this.llamada.set(null);
    this.contacto.set(null);
    this.estado.set('idle');
    this.silenciado.set(false);
    this.camaraApagada.set(false);
    this.segundos.set(0);
    this.error.set(null);
  }

  private limpiarEsperaEntrante(): void {
    if (this.esperaEntrante) {
      clearTimeout(this.esperaEntrante);
      this.esperaEntrante = null;
    }
  }

  private detenerStream(stream: MediaStream): void {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ya detenido
      }
    });
  }

  private pedirMedios(tipo: LlamadaTipo): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video:
        tipo === 'VIDEO'
          ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
    });
  }

  private mensajeMedios(err: unknown): string {
    const nombre = (err as { name?: string } | null)?.name;
    if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError' || nombre === 'SecurityError') {
      return 'Permiso de micrófono o cámara denegado';
    }
    if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError') {
      return 'No se encontró micrófono o cámara disponibles';
    }
    return 'No se pudo acceder al micrófono o cámara';
  }

  private mensajeError(err: any, porDefecto: string): string {
    const detalle = err?.error?.error ?? err?.error?.message;
    return typeof detalle === 'string' && detalle ? detalle : porDefecto;
  }

  private timbre: ReturnType<typeof setInterval> | null = null;
  private audioCtx: AudioContext | null = null;

  private sonarTimbre(): void {
    if (!this.plataforma || this.timbre) return;

    const reproducir = () => {
      try {
        const Ventana = window as unknown as {
          AudioContext?: new () => AudioContext;
          webkitAudioContext?: new () => AudioContext;
        };
        const Ctor = Ventana.AudioContext ?? Ventana.webkitAudioContext;
        if (!Ctor) return;
        this.audioCtx = this.audioCtx ?? new Ctor();
        const ctx = this.audioCtx;
        if (!ctx) return;
        if (ctx.state === 'suspended') void ctx.resume();

        const ahora = ctx.currentTime;
        [0, 0.22].forEach((offset, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(i === 0 ? 880 : 660, ahora + offset);
          gain.gain.setValueAtTime(0.0001, ahora + offset);
          gain.gain.exponentialRampToValueAtTime(0.12, ahora + offset + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, ahora + offset + 0.18);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ahora + offset);
          osc.stop(ahora + offset + 0.2);
        });
      } catch {
        // sin audio disponible
      }
    };

    reproducir();
    this.timbre = setInterval(reproducir, 1800);
  }

  private pararTimbre(): void {
    if (this.timbre) {
      clearInterval(this.timbre);
      this.timbre = null;
    }
    try {
      void this.audioCtx?.close();
    } catch {
      // ya cerrado
    }
    this.audioCtx = null;
  }
}
