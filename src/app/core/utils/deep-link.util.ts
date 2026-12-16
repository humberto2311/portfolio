export function resaltarElemento(elemento: Element | null, duracionMs = 2000): void {
  if (!elemento) return;
  elemento.classList.remove('deep-link-highlight');
  void (elemento as HTMLElement).offsetWidth;
  elemento.classList.add('deep-link-highlight');
  window.setTimeout(() => elemento.classList.remove('deep-link-highlight'), duracionMs);
}

export function irAElemento(selector: string, enfocar = false): boolean {
  const elemento = document.querySelector(selector);
  if (!elemento) return false;
  elemento.scrollIntoView({ behavior: 'smooth', block: 'center' });
  resaltarElemento(elemento);
  if (enfocar) {
    (elemento as HTMLElement).focus?.({ preventScroll: true });
  }
  return true;
}
