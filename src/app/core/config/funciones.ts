/**
 * Interruptores de las partes en pausa.
 *
 * `true`: se ve. `false`: oculta. No sale en menús ni pantallas y su dirección lleva a otra pantalla.
 * No se borra código ni datos: para volver a mostrar una parte se cambia su línea y se publica de nuevo.
 */
export const FUNCIONES = {
  /**
   * El muro: Inicio, la pestaña del perfil y de la empresa, y el ranking del panel.
   * Las fotos que se subieron como publicación siguen en la pestaña Fotos.
   */
  publicaciones: false,
  /** Historias de 24 horas. Las notas sobre la foto son otra cosa y siguen. */
  historias: false,
  /** Llamadas y videollamadas. */
  llamadas: false,
  /** Ver YouTube juntos y el reproductor del menú. */
  youtube: false,
  /** Lo que suena en Spotify, en el menú y en el perfil. */
  spotify: false,
  /** Bots, @ia y comandos del chat. En el servidor: APP_BOTS_ACTIVOS. */
  bots: false,
  /** Buscador de empleo y vacantes. En el servidor: APP_EMPLEO_ACTUALIZACION_CRON y APP_EMPLEO_ALERTAS_CRON. */
  empleo: false,
};

export type Funcion = keyof typeof FUNCIONES;
