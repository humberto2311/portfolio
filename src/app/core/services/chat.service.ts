import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  Conversacion,
  ChatMessageApi,
  ChatMessageUpdateApi,
  TranscripcionApi,
  UsuarioBuscado,
  ChatEmpresa,
  MensajeEmpresa,
} from '../models/chat.model';

export interface Zumbido {
  conversacionId: string;
  deId: string;
  deNombre: string;
  paraId: string;
  paraNombre: string;
  enviadoEn: string;
  cooldownSegundos: number;
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);
  
  private readonly baseChats = `${environment.apiUrl}/api/chats`;
  private readonly baseEmpresas = `${environment.apiUrl}/api/empresas`;
  private readonly baseUsers = `${environment.apiUrl}/api/users`;

  
  misChatsDeEmpresa(empresaId: string): Observable<ChatEmpresa[]> {
    return this.http.get<ChatEmpresa[]>(`${this.baseEmpresas}/${empresaId}/chat/mis`);
  }

  bandejaEmpresa(empresaId: string): Observable<ChatEmpresa[]> {
    return this.http.get<ChatEmpresa[]>(`${this.baseEmpresas}/${empresaId}/chat`);
  }

  abrirChatEmpresa(empresaId: string): Observable<ChatEmpresa> {
    return this.http.post<ChatEmpresa>(`${this.baseEmpresas}/${empresaId}/chat/empresa`, {});
  }

  abrirGrupoEmpresa(empresaId: string): Observable<ChatEmpresa> {
    return this.http.post<ChatEmpresa>(`${this.baseEmpresas}/${empresaId}/chat/grupo`, {});
  }

  mensajesEmpresa(empresaId: string, conversacionId: string): Observable<MensajeEmpresa[]> {
    return this.http.get<MensajeEmpresa[]>(
      `${this.baseEmpresas}/${empresaId}/chat/${conversacionId}/mensajes`,
    );
  }

  enviarEmpresa(empresaId: string, conversacionId: string, contenido: string): Observable<MensajeEmpresa> {
    return this.http.post<MensajeEmpresa>(
      `${this.baseEmpresas}/${empresaId}/chat/${conversacionId}/mensajes`,
      { contenido },
    );
  }

  listar(): Observable<Conversacion[]> {
    return this.http.get<Conversacion[]>(this.baseChats);
  }

  abrir(id: string): Observable<Conversacion> {
    return this.http.get<Conversacion>(`${this.baseChats}/${id}`);
  }

  enviar(destinatarioId: string, contenido: string): Observable<Conversacion> {
    return this.http.post<Conversacion>(this.baseChats, { destinatarioId, contenido });
  }

  responder(id: string, contenido: string): Observable<Conversacion> {
    return this.http.post<Conversacion>(`${this.baseChats}/${id}/mensajes`, { contenido });
  }

  subirAudio(archivo: Blob, nombre: string): Observable<string> {
    const datos = new FormData();
    datos.append('file', archivo, nombre);
    return this.http
      .post<{ url: string }>(`${environment.apiUrl}/api/archivos`, datos)
      .pipe(map((respuesta) => respuesta.url));
  }

  enviarAudio(
    destinatarioId: string,
    conversacionId: string | null,
    audioUrl: string,
    duracionSegundos: number,
  ): Observable<Conversacion> {
    const cuerpo = {
      destinatarioId,
      contenido: '🎤 Audio',
      tipo: 'AUDIO',
      audioUrl,
      duracionSegundos,
    };
    if (conversacionId) {
      return this.http.post<Conversacion>(`${this.baseChats}/${conversacionId}/mensajes`, cuerpo);
    }
    return this.http.post<Conversacion>(this.baseChats, cuerpo);
  }

  transcribirMensaje(mensajeId: string): Observable<string> {
    return this.http
      .post<TranscripcionApi>(`${this.baseChats}/mensajes/${mensajeId}/transcribir`, {})
      .pipe(map((respuesta) => respuesta.transcripcion));
  }

  zumbido(conversacionId: string): Observable<Zumbido> {
    return this.http.post<Zumbido>(`${this.baseChats}/${conversacionId}/zumbido`, {});
  }

  aceptar(id: string): Observable<Conversacion> {
    return this.http.post<Conversacion>(`${this.baseChats}/${id}/aceptar`, {});
  }

  rechazar(id: string): Observable<Conversacion> {
    return this.http.post<Conversacion>(`${this.baseChats}/${id}/rechazar`, {});
  }

  reportar(id: string, motivo: string): Observable<Conversacion> {
    return this.http.post<Conversacion>(`${this.baseChats}/${id}/reportar`, { motivo });
  }

  eliminarConversacion(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseChats}/${id}`);
  }

 
  /** Editar mensaje propio (ventana de 1 hora en el backend). */
  editarMensaje(mensajeId: string, payload: ChatMessageUpdateApi): Observable<ChatMessageApi> {
    return this.http.patch<ChatMessageApi>(`${this.baseChats}/mensajes/${mensajeId}`, payload);
  }

  /** Borrado lógico de un mensaje propio. */
  borrarMensaje(mensajeId: string): Observable<ChatMessageApi> {
    return this.http.delete<ChatMessageApi>(`${this.baseChats}/mensajes/${mensajeId}`);
  }

  /** Personas cuyo nombre contiene el término; sirve para abrir un chat nuevo. */
  buscarUsuarios(termino: string): Observable<UsuarioBuscado[]> {
    const params = new HttpParams().set('q', termino.trim());
    return this.http.get<UsuarioBuscado[]>(`${this.baseUsers}/search`, { params });
  }
}