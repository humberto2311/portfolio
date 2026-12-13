import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, of, switchMap } from 'rxjs';
import { PerfilService } from '../../core/services/perfil.service';
import { AuthService } from '../../core/services/auth.service';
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

  publicaciones = this.perfilService.publicaciones;
  publicacionesVisibles = this.perfilService.publicacionesVisibles;
  readonly cargando = signal(true);

  ngOnInit(): void {
    this.perfilService.perfil.set(null);

    this.cargando.set(true);

    this.authService.sesionLista()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((haySesion) => haySesion ? this.perfilService.cargarInicio() : of(void 0)),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe();
  }
}
