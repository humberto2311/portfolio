import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoginModalComponent } from '../app/shared/components/login-modal/login-modal.component';
import { ConfirmationModalComponent } from './shared/components/confirmation-modal/confirmation-modal.component';
import { AvisoServidorComponent } from './shared/components/aviso-servidor/aviso-servidor.component';
import { EmisoraNfcService } from './core/services/emisora-nfc.service';
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, LoginModalComponent, ConfirmationModalComponent, AvisoServidorComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnInit {
  private readonly emisora = inject(EmisoraNfcService);
  title = 'portafolio';

  ngOnInit(): void {
    void this.emisora.sigueEnlaces();
  }
}
