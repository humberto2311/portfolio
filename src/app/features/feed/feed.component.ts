import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, of, switchMap } from 'rxjs';
import { PerfilService } from '../../core/services/perfil.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { irAElemento } from '../../core/utils/deep-link.util';
import { CrearPostComponent } from '../perfil/components/crear-post/crear-post.component';
import { PostCardComponent } from '../perfil/components/post-card/post-card.component';
import { ToastComponent } from '../perfil/components/toast/toast.component';
import { EstadosComponent } from '../estados/estados.component';

@Component({
  selector: 'app-feed',
  standalone: true,
  imports: [
    CommonModule,
    CrearPostComponent,
    PostCardComponent,
    ToastComponent,
    EstadosComponent
  ],
  templateUrl: './feed.component.html',
  styleUrls: ['./feed.component.scss']
})
export class FeedComponent implements OnInit {
  private perfilService = inject(PerfilService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  publicaciones = this.perfilService.publicaciones;
  publicacionesVisibles = this.perfilService.publicacionesVisibles;
  readonly cargando = signal(true);

  private postDestino: string | null = null;
  private comentarioDestino: string | null = null;
  private deepLinkTimer?: ReturnType<typeof setTimeout>;
  private deepLinkIntentos = 0;

  ngOnInit(): void {
    this.perfilService.perfil.set(null);

    this.cargando.set(true);

    this.route.queryParamMap.subscribe(qp => {
      this.postDestino = qp.get('post');
      this.comentarioDestino = qp.get('comentario');
      if (this.deepLinkTimer) clearTimeout(this.deepLinkTimer);
      this.deepLinkIntentos = 0;
      if (this.postDestino) this.procesarDeepLink();
    });

    this.authService.sesionLista()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((haySesion) => haySesion ? this.perfilService.cargarInicio() : of(void 0)),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe();
  }

  private procesarDeepLink(): void {
    if (!this.postDestino) return;
    this.deepLinkIntentos++;
    const selector = `[data-post-id="${this.postDestino}"]`;
    if (irAElemento(selector)) {
      window.dispatchEvent(new CustomEvent('nfs:deep-link', {
        detail: { postId: this.postDestino, comentarioId: this.comentarioDestino },
      }));
      return;
    }
    if (this.deepLinkIntentos < 30) {
      this.deepLinkTimer = setTimeout(() => this.procesarDeepLink(), 150);
      return;
    }
    this.toast.show('Esta publicación ya no está disponible');
  }
}
