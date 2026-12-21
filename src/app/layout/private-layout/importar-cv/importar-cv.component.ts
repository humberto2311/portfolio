import { Component, HostListener, inject, signal } from '@angular/core';
import { SidePanelService } from '../../../core/services/side-panel.service';
import { PdfUploadComponent } from '../../../shared/components/side-panel/components/pdf-upload/pdf-upload.component';
import { PdfImportResult } from '../../../core/services/pdf.service';

@Component({
  selector: 'app-importar-cv',
  standalone: true,
  imports: [PdfUploadComponent],
  templateUrl: './importar-cv.component.html',
  styleUrls: ['./importar-cv.component.scss'],
})
export class ImportarCvComponent {
  readonly svc = inject(SidePanelService);
  readonly modoNuevo = signal(true);

  cerrar(): void {
    this.modoNuevo.set(true);
    this.svc.cerrarPdf();
  }

  alImportar(_resultado: PdfImportResult): void {
    document.dispatchEvent(new CustomEvent('cv-importado'));
  }

  @HostListener('document:keydown.escape')
  alEscape(): void {
    if (this.svc.importandoCv()) this.cerrar();
  }
}
