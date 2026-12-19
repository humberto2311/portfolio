import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs/operators';
import { EmpresaService } from '../services/empresa.service';

function decidirPersonal(empresas: EmpresaService, router: Router): true | ReturnType<Router['createUrlTree']> {
  return empresas.enModoEmpresa() ? router.createUrlTree(['/app/empresa/empleo']) : true;
}

function decidirEmpresa(empresas: EmpresaService, router: Router): true | ReturnType<Router['createUrlTree']> {
  return empresas.enModoEmpresa() ? true : router.createUrlTree(['/app/empleo']);
}

export const modoPersonalGuard: CanActivateFn = () => {
  const empresas = inject(EmpresaService);
  const router = inject(Router);

  if (empresas.misListas()) return decidirPersonal(empresas, router);
  return empresas.cargarMis().pipe(map(() => decidirPersonal(empresas, router)));
};

export const modoEmpresaGuard: CanActivateFn = () => {
  const empresas = inject(EmpresaService);
  const router = inject(Router);

  if (empresas.misListas()) return decidirEmpresa(empresas, router);
  return empresas.cargarMis().pipe(map(() => decidirEmpresa(empresas, router)));
};
