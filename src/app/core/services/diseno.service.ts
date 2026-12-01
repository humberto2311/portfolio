import { DOCUMENT } from '@angular/common';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Diseno {
  acento: string | null;
  secundario: string | null;
  fondoUrl: string | null;
  css: string | null;
  activo: boolean;
  acentoTarjeta?: string | null;
  secundarioTarjeta?: string | null;
  cssTarjeta?: string | null;
  tarjetaFondoUrl?: string | null;
  tarjetaActivo?: boolean;
  activoId?: string | null;
  tarjetaActivoId?: string | null;
  guardados?: DisenoEnLista[];
}

export interface DisenoGuardado extends Diseno {
  errores?: string[];
}

export interface DisenoEnLista {
  id: string;
  clase: string;
  nombre: string;
  acento: string | null;
  secundario: string | null;
  fondoUrl: string | null;
  css: string | null;
  acentoTarjeta: string | null;
  secundarioTarjeta: string | null;
  tarjetaFondoUrl: string | null;
  cssTarjeta: string | null;
  activo: boolean;
  activoTarjeta: boolean;
  creadoEn: string | null;
}

export type ClaseDiseno = 'perfil' | 'tarjeta';

const VACIO: Diseno = {
  acento: null,
  secundario: null,
  fondoUrl: null,
  css: null,
  activo: false,
  acentoTarjeta: null,
  secundarioTarjeta: null,
  cssTarjeta: null,
  tarjetaFondoUrl: null,
  tarjetaActivo: false,
  activoId: null,
  tarjetaActivoId: null,
  guardados: [],
};
const HOJA_PROPIA = 'diseno-propio';
const HOJA_AJENA = 'diseno-ajeno';
const HOJA_PREVIA = 'diseno-previa-tarjeta';
export const CLASE_VISITA = 'diseno-visita';
/** El perfil del dueño de la sesión: su diseño NO debe caer en los perfiles ajenos. */
export const CLASE_PROPIA = 'diseno-propio';
export const CLASE_PREVIA = 'diseno-previa';

/**
 * Cuando alguien abre un perfil con diseño, el diseño manda: el tema claro u oscuro de la
 * app no se pinta encima de él (cambiaba los colores y dejaba letras sin contraste). Este
 * atributo se pone en <html> mientras haya un diseño a la vista y `styles.scss` lo usa
 * para rendirse.
 */
export const ATRIBUTO_DISENO = 'data-diseno';

const SUPERFICIES: [string, number, string, number][] = [
  ['--bg-main', 7, 'main', 92],
  ['--bg-elevated', 14, 'elevated', 86],
  ['--bg-card', 10, 'card', 82],
  ['--bg-sidebar', 11, 'sidebar', 86],
  ['--bg-input', 6, 'input', 90],
  ['--bg-hover', 20, 'hover', 78],
];

/**
 * Cuántos diseños hay a la vista (el propio y/o el del perfil que se visita). Va como valor de
 * `data-diseno`: mientras sea mayor que 0 el tema se rinde. `styles.scss` usa `[data-diseno]`
 * (cualquier valor) para ceder, y el diseño propio, para el `padding` de `.perfil-container`,
 * usa un valor mayor que 1 — así, al visitar un perfil SIN diseño, la página recupera su aire.
 */
export const MARCA_DISENO_VISITA = 'visita';

/**
 * Marca en <html> mientras la vista de perfil está abierta, tenga diseño o no. `styles.scss`
 * la usa para pintar el fondo del perfil directamente en <body>: así no queda ninguna franja
 * del tema alrededor de la tarjeta, venga de donde venga el contenedor intermedio.
 */
export const ATRIBUTO_VISTA_PERFIL = 'data-vista-perfil';

/**
 * Propiedades que se le quitan a las reglas de un diseño. Ojo: aquí no están `position`,
 * `margin`, `padding`, `font-size` ni `top/left` — quitarlas rompía el diseño del perfil
 * (el avatar dejaba de apoyarse centrado sobre la portada y los botones perdían su sitio).
 */
/**
 * Propiedades del CSS del usuario que el sistema NO acepta: el fondo, las superficies y los
 * colores de texto los decide el tema claro/oscuro de la app. El diseno del usuario manda en
 * FORMA (radios, figuras, sombras, animaciones, tipografia), nunca en color de fondo ni de
 * letra: asi un diseno no puede dejar letras invisibles en uno de los dos modos.
 */
const COLORES = /(^|[{;])\s*(background|background-color|background-image|background-blend-mode|color|caret-color|accent-color|--bg-[a-z-]*|--text-[a-z-]*|--base-[a-z-]*|--fondo-imagen)\s*:[^;}]*;?/gi;

const MEDIDAS = /(^|[{;])\s*(width|height|min-width|min-height|max-width|max-height|aspect-ratio|inset)\s*:[^;}]*;?/gi;

/**
 * Reglas del perfil que quedan anuladas mientras haya un diseño activo, para que el diseño
 * sea el que decide el sitio del avatar y el solapamiento con la portada.
 */
const NEUTRALIZADO = `
/* Solo en la vista de perfil: estas reglas existen para que el CSS libre del usuario no
   desmonte la tarjeta. NO tocan align-items, align-self ni el tamaño del avatar: eso es
   justo lo que la responsividad necesita cambiar en cada breakpoint. */
/* Solo la tarjeta: recortarla esconde el menu de tres puntos. La PORTADA si puede llevar
   clip-path: es lo que le da su forma (la V, la gota, el borde inclinado). Antes estaba
   en esta lista y cualquier forma de portada se descartaba. */
/* La portada sigue la curva de arriba de la tarjeta. Si el diseno le da 28px a la tarjeta y
   la portada se queda con su radio base (15px), el borde de la tarjeta asoma en las dos
   esquinas superiores y se ve un corte. Con inherit toma el radio del padre, sea cual sea. */
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .cover-banner {
  border-top-left-radius: inherit;
  border-top-right-radius: inherit;
}
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .header-card {
  clip-path: none !important;
  /* El margin-top negativo del diseno subia la tarjeta sobre la portada y tapaba su borde
     inferior: se veia un corte recto encima de la tarjeta. El solapamiento ya lo da el
     margin-top: -55px de .header-row (el avatar), no la tarjeta. */
  margin-top: 0 !important;
}
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .header-row {
  margin-top: -55px !important;
}
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .avatar-eleccion {
  position: relative !important;
  margin: 0 !important;
}
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .avatar-wrapper {
  position: relative !important;
  margin: 0 !important;
}
html[${ATRIBUTO_VISTA_PERFIL}] .perfil-container .avatar-wrapper .profile-img {
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
}
`;

@Injectable({ providedIn: 'root' })
export class DisenoService {
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private readonly raiz = `${environment.apiUrl}/api/users/diseno`;

  readonly propio = signal<Diseno>(VACIO);
  readonly ajeno = signal<Diseno | null>(null);
  readonly previa = signal<Diseno | null>(null);

  /** La marca que le dice a `styles.scss` que el diseño va por encima del tema. */
  readonly mandando = signal(false);

  /** Si el diseño que manda es el propio (no el de un perfil que se está visitando). */
  readonly esPropio = signal(true);

  /** Mientras es `true`, la página es un perfil: su fondo se pinta en <body>. */
  readonly enVistaPerfil = signal(false);

  constructor() {
    // La marca se vuelve a poner si el <style> desaparece (una recarga de la app). En el
    // servidor (SSR/prerender) no hay MutationObserver ni <html> que marcar.
    const vista = this.documento.defaultView;

    if (typeof vista?.MutationObserver !== 'function') return;

    const observador = new vista.MutationObserver(() => this.marcarSiFalta());
    observador.observe(this.documento.head, { childList: true });
  }

  /**
   * Pone o quita la marca que hace que el diseño mande sobre el tema claro/oscuro.
   * `propio` dice si el diseño a la vista es el del dueño de la sesión o el de un perfil
   * visitado: el `padding` de `.perfil-container` solo se anula para el propio.
   */
  ponerMarca(activa: boolean, propio = true): void {
    if (this.mandando() === activa && this.esPropio() === propio) {
      this.marcarSiFalta();
      return;
    }

    this.mandando.set(activa);
    this.esPropio.set(propio);
    this.marcarSiFalta();
  }

  /**
   * Entra o sale de la vista de perfil. Al salir se quita la marca y <body> recupera su fondo
   * normal, para no dejar el diseño pegado en el feed, proyectos o ajustes.
   */
  ponerVistaPerfil(activa: boolean): void {
    if (this.enVistaPerfil() === activa) return;

    this.enVistaPerfil.set(activa);

    const raiz = this.documento?.documentElement;

    if (!raiz) return;

    if (activa) {
      raiz.setAttribute(ATRIBUTO_VISTA_PERFIL, 'si');
    } else {
      raiz.removeAttribute(ATRIBUTO_VISTA_PERFIL);
    }
  }

  cargarPropio(): Observable<Diseno> {
    return this.http.get<Diseno>(`${this.raiz}/me`).pipe(
      catchError(() => of(VACIO)),
      tap((diseno) => {
        this.propio.set(diseno ?? VACIO);
        void this.aplicarPropio();
      }),
      map((diseno) => diseno ?? VACIO),
    );
  }

  guardar(cambio: Partial<Diseno>): Observable<DisenoGuardado> {
    return this.http.post<DisenoGuardado>(`${this.raiz}/me`, cambio).pipe(
      tap((respuesta) => {
        if (respuesta?.errores?.length) return;
        this.propio.set(this.normalizar(respuesta));
        void this.aplicarPropio();
      }),
    );
  }

  guardarEnLista(clase: ClaseDiseno, nombre: string, diseno: Partial<Diseno>): Observable<DisenoGuardado> {
    return this.http
      .post<DisenoGuardado>(`${this.raiz}/me/guardados`, diseno, {
        params: { clase, nombre },
      })
      .pipe(
        tap((respuesta) => {
          if (respuesta?.errores?.length) return;
          this.propio.set(this.normalizar(respuesta));
        }),
      );
  }

  activarGuardado(id: string): Observable<DisenoGuardado> {
    return this.http.post<DisenoGuardado>(`${this.raiz}/me/guardados/${id}/activar`, {}).pipe(
      tap((respuesta) => {
        if (respuesta?.errores?.length) return;
        this.propio.set(this.normalizar(respuesta));
        void this.aplicarPropio();
      }),
    );
  }

  borrarGuardado(id: string): Observable<DisenoGuardado> {
    return this.http.delete<DisenoGuardado>(`${this.raiz}/me/guardados/${id}`).pipe(
      tap((respuesta) => {
        if (respuesta?.errores?.length) return;
        this.propio.set(this.normalizar(respuesta));
        void this.aplicarPropio();
      }),
    );
  }

  quitar(): Observable<DisenoGuardado> {
    return this.http.delete<DisenoGuardado>(`${this.raiz}/me`).pipe(
      tap(() => {
        this.propio.set(VACIO);
        this.escribir(HOJA_PROPIA, null);
      }),
    );
  }

  cargarDeUsuario(userId: string): Observable<Diseno> {
    return this.http.get<Diseno>(`${this.raiz}/usuario/${userId}`).pipe(
      catchError(() => of(VACIO)),
      map((diseno) => diseno ?? VACIO),
    );
  }

  aplicarAjeno(diseno: Diseno | null): void {
    this.ajeno.set(diseno);
    this.escribirAlcance(diseno, HOJA_AJENA, CLASE_VISITA, this.ajeno);
  }

  aplicarPrevia(diseno: Diseno | null): void {
    this.previa.set(diseno);
    this.escribirAlcance(diseno, HOJA_PREVIA, CLASE_PREVIA, this.previa);
  }

  limpiarAjeno(): void {
    this.ajeno.set(null);
    this.escribir(HOJA_AJENA, null);
  }

  limpiarPrevia(): void {
    this.previa.set(null);
    this.escribir(HOJA_PREVIA, null);
  }

  estaTarjeta(diseno: Diseno): Diseno {
    return {
      acento: diseno.acentoTarjeta ?? diseno.acento,
      secundario: diseno.secundarioTarjeta ?? diseno.secundario,
      fondoUrl: diseno.tarjetaFondoUrl ?? null,
      css: diseno.cssTarjeta ?? diseno.css,
      activo: diseno.activo || Boolean(diseno.tarjetaActivo),
      acentoTarjeta: null,
      secundarioTarjeta: null,
      cssTarjeta: null,
      tarjetaActivo: false,
    };
  }

  private escribirAlcance(
    diseno: Diseno | null,
    hoja: string,
    alcance: string,
    vigente: Signal<Diseno | null>,
  ): void {
    if (!diseno || !diseno.activo) {
      this.escribir(hoja, null);
      return;
    }

    void this.compilar(diseno.css).then((css) => {
      if (vigente() !== diseno) return;

      this.escribir(hoja, this.hojaDelDiseno(diseno, alcance, css));
    });
  }

  private async aplicarPropio(): Promise<void> {
    const diseno = this.propio();

    if (!diseno.activo) {
      this.escribir(HOJA_PROPIA, null);
      // Sin diseño propio no hay color que mostrar: se retira la marca de <html>.
      this.ponerMarca(false);
      return;
    }

    // El diseño está activo: la marca va en <html> SIEMPRE, no solo dentro del perfil. Antes
    // se ponía únicamente al entrar al perfil, así que fuera de él (logo del riel, mensajes,
    // feed, proyectos) el bloque de variables no matcheaba y el tema pintaba su azul.
    this.ponerMarca(true, true);

    const css = await this.compilar(diseno.css);

    // Las variables (acento, secundario y superficies) van a `:root[data-diseno][data-tema]`
    // para que alcancen TODAS las vistas: logo, feed, proyectos, mensajes. El `[data-tema]`
    // sube la especificidad a (0,3,0) y así gana al tema de la app, que define `--accent` en
    // `:root[data-tema='claro']`/`[data-tema='oscuro']` con (0,2,0): sin él, el azul del tema
    // tapaba el color del usuario en claro y en oscuro. El CSS libre del usuario sigue
    // encerrado en `.diseno-visita` para que no desmonte las demás pantallas.
    // Solo el ACENTO va a `:root[data-diseno]` para alcanzar todas las vistas (logo, feed,
    // proyectos, mensajes). Las superficies (`--bg-*`) y los textos (`--text-*`) NO se tocan:
    // los decide el tema claro/oscuro de la app, tambien dentro del perfil.
    this.escribir(HOJA_PROPIA, [
      this.bloque(diseno, `:root[${ATRIBUTO_DISENO}]`, false),
      this.hojaDelDiseno(diseno, CLASE_PROPIA, css),
    ].join('\n'));
  }

  /**
   * El diseño es dueño de toda la hoja del perfil: sus variables se escriben sin el prefijo
   * del tema claro (antes el tema del visitante pintaba encima y descuadraba colores y
   * letras) y su CSS se escribe sin envolverlo en ningún `@media`, con el alcance de la
   * vista para no colarse en el perfil de otros.
   */
  private hojaDelDiseno(diseno: Diseno, alcance: string, css: string | null): string {
    // El diseno manda en FORMA y en acento, nunca en superficies ni en textos: esos son del
    // tema claro/oscuro. Asi el mismo diseno se ve bien en los dos modos sin duplicar reglas.
    const variables = this.bloque(diseno, `:root[${ATRIBUTO_DISENO}] .${alcance}`, false);

    return [
      variables,
      this.velo(diseno, alcance),
      css ? this.escopar(css, alcance) : '',
      // Sin `NEUTROS`: fijaba `--text-secondary/muted/faint` en gris de modo claro en AMBOS
      // modos (y `color-scheme: light`), y en oscuro las publicaciones quedaban grises sobre
      // fondo oscuro. Los textos los calcula el bloque del alcance por contraste.
      NEUTRALIZADO,
    ]
      .filter(Boolean)
      .join('\n');
  }

  private normalizar(diseno: DisenoGuardado): Diseno {
    return {
      acento: diseno.acento ?? null,
      secundario: diseno.secundario ?? null,
      fondoUrl: diseno.fondoUrl ?? null,
      css: diseno.css ?? null,
      activo: Boolean(diseno.activo),
      acentoTarjeta: diseno.acentoTarjeta ?? null,
      secundarioTarjeta: diseno.secundarioTarjeta ?? null,
      cssTarjeta: diseno.cssTarjeta ?? null,
      tarjetaFondoUrl: diseno.tarjetaFondoUrl ?? null,
      tarjetaActivo: Boolean(diseno.tarjetaActivo),
      activoId: diseno.activoId ?? null,
      tarjetaActivoId: diseno.tarjetaActivoId ?? null,
      guardados: diseno.guardados ?? [],
    };
  }

  private bloque(diseno: Diseno, selector: string, claro: boolean, soloClaro = false): string {
    const acento = diseno.acento?.trim();
    const secundario = diseno.secundario?.trim() || acento;

    if (!acento && !secundario && !diseno.fondoUrl) return '';

    const variables: string[] = [];

    if (acento) {
      variables.push(
        `--accent: ${acento};`,
        `--accent-cyan: ${acento};`,
        `--accent-strong: color-mix(in srgb, ${acento} ${claro ? '82%, #000' : '85%, #fff'});`,
        `--accent-soft: color-mix(in srgb, ${acento} 16%, transparent);`,
        `--accent-border: color-mix(in srgb, ${acento} 34%, transparent);`,
        `--border-cyan: color-mix(in srgb, ${acento} 34%, transparent);`,
        `--accent-blue: color-mix(in srgb, ${acento} ${claro ? '85%, #fff' : '70%, #fff'});`,
        `--on-accent: ${this.textoSobre(acento)};`,
      );
    }

    if (secundario) {
      variables.push(
        `--accent-alt: ${secundario};`,
        `--bg-border: color-mix(in srgb, ${secundario} 30%, var(--base-border));`,
        `--border-soft: color-mix(in srgb, ${secundario} 30%, var(--base-border));`,
      );
    }

    // NO se escriben `--bg-*` (superficies), `--text-*` (letras) ni `--fondo-imagen`: los
    // decide el tema claro/oscuro de la app, tambien dentro del perfil. El diseno del usuario
    // solo aporta acento y bordes; las formas las pone su CSS (que el sistema filtra).

    return variables.length ? `${selector} {\n  ${variables.join('\n  ')}\n}` : '';
  }

  private velo(diseno: Diseno, alcance: string): string {
    // Antes esto exigia una imagen de fondo (`if (!diseno.fondoUrl) return ''`), asi que un
    // diseno con solo acento dejaba las superficies con los colores del tema: fondo blanco
    // en claro y negro en oscuro, con el color elegido solo en botones y bordes. Ahora basta
    // con el acento (o el secundario) para que el fondo y las tarjetas se tine.
    const secundario = diseno.secundario?.trim() || diseno.acento?.trim();

    if (!secundario && !diseno.fondoUrl) return '';

    const variables = SUPERFICIES.map(([token, matiz, base, velo]) => {
      const color = secundario
        ? `color-mix(in srgb, ${secundario} ${matiz}%, var(--base-${base}))`
        : `var(--base-${base})`;

      return `${token}: color-mix(in srgb, ${color} ${velo}%, transparent);`;
    });

    return `.${alcance} {\n  ${variables.join('\n  ')}\n}`;
  }

  private urlFondo(url: string | null): string {
    const limpio = (url ?? '').trim();

    if (!/^(https?:\/\/[^\s"'()]+|\/[^\s"'()]*|data:image\/[a-z+.-]+;base64,[a-z0-9+/=]+)$/i.test(limpio)) {
      return 'none';
    }

    return `url("${limpio}")`;
  }

  private async compilar(css: string | null): Promise<string | null> {
    const origen = css?.trim();

    if (!origen) return null;

    if (!/[$@]/.test(origen)) return origen;

    try {
      const modulo = await import('sass');
      const sass = (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
      const resultado = (sass as unknown as { compileString(texto: string): { css: string } }).compileString(origen);
      return resultado.css;
    } catch {
      return origen;
    }
  }

  private escopar(css: string, alcance: string): string {
    if (typeof CSSStyleSheet === 'undefined') return '';

    const hoja = new CSSStyleSheet();

    try {
      hoja.replaceSync(css);
    } catch {
      return '';
    }

    const reglas: string[] = [];

    for (let i = 0; i < hoja.cssRules.length; i++) {
      const regla = hoja.cssRules[i];

      if (!regla) continue;

      reglas.push(this.escoparRegla(regla, alcance));
    }

    return reglas.join('\n');
  }

  private escoparRegla(regla: CSSRule, alcance: string): string {
    const anidada = regla as CSSRule & { cssRules?: CSSRuleList; conditionText?: string };

    if (/^CSS(Media|Supports|Layer|Container)Rule$/.test(regla.constructor.name) && anidada.cssRules) {
      const cabecera = regla.constructor.name === 'CSSMediaRule'
        ? `@media ${anidada.conditionText ?? ''}`
        : regla.constructor.name === 'CSSSupportsRule'
          ? `@supports ${anidada.conditionText ?? ''}`
          : regla.constructor.name === 'CSSLayerRule'
            ? `@layer ${(anidada as { name?: string }).name ?? ''}`
            : `@container ${anidada.conditionText ?? ''}`;

      const dentro: string[] = [];

      for (let i = 0; i < anidada.cssRules.length; i++) {
        const hija = anidada.cssRules[i];
        if (hija) dentro.push(this.escoparRegla(hija, alcance));
      }

      return `${cabecera} {\n${dentro.filter(Boolean).join('\n')}\n}`;
    }

    // Keyframes, font-face y demás reglas de arroba se quedan tal cual.
    if (/^@/.test(regla.cssText)) return regla.cssText;

    const texto = regla.cssText;
    const corte = texto.indexOf('{');

    if (corte < 0) return '';

    const selectores = texto.slice(0, corte).split(',').map((s) => s.trim()).filter(Boolean);
    const cuerpo = texto.slice(corte + 1, -1).trim();

    if (!selectores.length || !cuerpo) return '';

    const prefijados = selectores.map((selector) => this.escoparSelector(selector, alcance)).join(', ');
    return `${prefijados} { ${this.sinCubrir(cuerpo)} }`;
  }

  /**
   * `fixed`/`sticky` tapaban la interfaz global (riel, barra superior, panel de mensajes): un
   * bloque del perfil se quedaba encima y no se podía navegar. Se convierten en `absolute`,
   * que se mueve con la página y solo ocupa el perfil.
   */
  private sinCubrir(cuerpo: string): string {
    return cuerpo.replace(/position\s*:\s*(fixed|sticky)/gi, 'position: absolute');
  }

  private escoparSelector(selector: string, alcance: string): string {
    const limpio = selector.replace(/^(html|body|:root|\.perfil-container|\.tarjeta-page)\b/i, '');

    return `.${alcance}${limpio ? ` ${limpio}` : ''}`;
  }

  /**
   * Un diseño puede traer medidas pensadas para la portada del perfil. Dentro de un avatar
   * rompen el tamaño de cada vista (mensajes, historias, carrusel), así que se descartan.
   *
   * Solo se descartan medidas de tamaño, y solo cuando van en declaraciones completas: antes
   * la expresión cortaba desde cualquier palabra (`margin-top` quedaba en `margin-`,
   * `border-left` en `border-`) y ese texto roto anulaba la regla siguiente, que era justo
   * la que dejaba el avatar centrado sobre la portada.
   */
  /** Quita del CSS del usuario los colores de fondo y de texto: esos son del tema. */
  private sinColores(texto: string): string {
    return texto.replace(COLORES, '$1');
  }

  private sinMedidas(texto: string): string {
    return texto.replace(MEDIDAS, '$1').replace(/\{\s*\}/g, '{}');
  }

  private escribir(id: string, texto: string | null): void {
    const existente = this.documento.getElementById(id);

    if (!texto) {
      existente?.remove();
      return;
    }

    const hoja = existente ?? this.documento.createElement('style');

    hoja.id = id;
    hoja.textContent = this.sinMedidas(this.sinColores(texto));

    if (!existente) {
      this.documento.head.appendChild(hoja);
    }
  }

  /** Pone la marca en <html> para que el tema claro/oscuro no se mezcle con el diseño. */
  private marcarSiFalta(): void {
    if (!this.documento?.documentElement) return;

    const raiz = this.documento.documentElement;
    const hoja = this.documento.getElementById('diseno-marca');
    const debe = this.mandando();

    if (!debe) {
      raiz.removeAttribute(ATRIBUTO_DISENO);
      hoja?.remove();
      return;
    }

    // Si el dueño de la sesión tiene diseño activo, la marca se queda en 'si' aunque se esté
    // mirando el perfil de otra persona: su color debe seguir mandando en el resto de la app.
    // El diseño del visitado se aplica con su propia clase (`.diseno-visita`), no con la marca.
    const marca = this.esPropio() || this.propio()?.activo ? 'si' : MARCA_DISENO_VISITA;

    if (raiz.getAttribute(ATRIBUTO_DISENO) !== marca) {
      raiz.setAttribute(ATRIBUTO_DISENO, marca);
    }

    if (!hoja) {
      const estilo = this.documento.createElement('style');
      estilo.id = 'diseno-marca';
      // Rinde el tema de la app mientras haya un diseño: ni el claro ni el oscuro pintan
      // encima, y los colores de la interfaz dentro del perfil quedan fijos y legibles.
      estilo.textContent = this.temaNeutro();
      this.documento.head.appendChild(estilo);
    }
  }

  private temaNeutro(): string {
    // El tema claro/oscuro sigue vivo: aquí NO se fijan superficies (`--base-*`) ni letras
    // (`--text-*`), porque eran justo lo que apagaba el modo oscuro y dejaba las letras
    // grises sobre el diseño. Solo se declara `color-scheme` para que los controles nativos
    // (select, barras de desplazamiento) acompañen al modo activo.
    return [
      `:root[${ATRIBUTO_DISENO}] { color-scheme: light; }`,
      `:root[${ATRIBUTO_DISENO}][data-tema='oscuro'] { color-scheme: dark; }`,
    ].join('\n');
  }

  /** `true` si el color es oscuro (luminancia baja). Decide el contraste del texto. */
  private esOscuro(color: string): boolean {
    const rgb = this.aRgb(color);

    if (!rgb) return true;

    const lineal = rgb.map((canal) => {
      const v = canal / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * lineal[0] + 0.7152 * lineal[1] + 0.0722 * lineal[2] <= 0.4;
  }

  private textoSobre(color: string): string {
    const rgb = this.aRgb(color);

    if (!rgb) return '#08090b';

    const lineal = rgb.map((canal) => {
      const v = canal / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });

    const luminancia = 0.2126 * lineal[0] + 0.7152 * lineal[1] + 0.0722 * lineal[2];

    return luminancia > 0.4 ? '#08090b' : '#ffffff';
  }

  private aRgb(color: string): [number, number, number] | null {
    const hex = color.trim();
    const corto = /^#([0-9a-f]{3,4})$/i.exec(hex);

    if (corto) {
      const digitos = corto[1];
      return [
        parseInt(digitos[0] + digitos[0], 16),
        parseInt(digitos[1] + digitos[1], 16),
        parseInt(digitos[2] + digitos[2], 16),
      ];
    }

    const largo = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex);

    if (largo) {
      const cuerpo = largo[1];
      return [
        parseInt(cuerpo.slice(0, 2), 16),
        parseInt(cuerpo.slice(2, 4), 16),
        parseInt(cuerpo.slice(4, 6), 16),
      ];
    }

    const funcion = /^rgba?\(\s*(\d{1,3})[,\s]+(\d{1,3})[,\s]+(\d{1,3})/i.exec(hex);

    if (funcion) {
      return [Number(funcion[1]), Number(funcion[2]), Number(funcion[3])];
    }

    return null;
  }
}
