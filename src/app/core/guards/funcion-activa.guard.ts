import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FUNCIONES, Funcion } from '../config/funciones';

/** La pantalla de una parte en pausa no se abre: lleva a `destino`. Ver FUNCIONES. */
export const funcionActivaGuard = (funcion: Funcion, destino: string): CanActivateFn =>
  () => FUNCIONES[funcion] || inject(Router).createUrlTree([destino]);
