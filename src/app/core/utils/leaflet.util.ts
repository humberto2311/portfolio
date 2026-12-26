type Leaflet = typeof import('leaflet');

/**
 * Carga Leaflet cuando hace falta un mapa. Es CommonJS: con `import()` la librería llega dentro de
 * `default` y no suelta, así que `L.map` no existía y el mapa quedaba en blanco.
 */
export async function cargarLeaflet(): Promise<Leaflet> {
  const modulo = await import('leaflet');
  return (modulo as unknown as { default?: Leaflet }).default ?? modulo;
}
