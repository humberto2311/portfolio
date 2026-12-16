import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ChatBadgeService {
  private http = inject(HttpClient);
  private readonly API = `${environment.apiUrl}/api/notificaciones/chat/contador`;

  readonly noLeidas = signal(0);

  cargar(): void {
    this.http.get<{ noLeidas: number }>(this.API).subscribe({
      next: (r) => this.noLeidas.set(r.noLeidas ?? 0),
      error: () => {},
    });
  }

  fijar(valor: number): void {
    this.noLeidas.set(Math.max(0, valor));
  }
}
