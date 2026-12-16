import { NotificacionDto } from '../../../core/models/notificacion.model';

export type RecursoNotificacionTipo = 'POST' | 'FOTO' | 'PROYECTO';

export interface RecursoNotificacion {
  tipo: RecursoNotificacionTipo;
  id: string;
  comentarioId: string | null;
}

export function resolverRecursoNotificacion(n: NotificacionDto): RecursoNotificacion | null {
  const enlace = n.enlace || '';
  let params: URLSearchParams;
  try {
    params = new URL(enlace, 'http://local').searchParams;
  } catch {
    params = new URLSearchParams();
  }

  const comentarioId = n.datos?.['comentarioId'] || params.get('comentario') || null;
  const post = params.get('post');
  if (post) return { tipo: 'POST', id: post, comentarioId };

  const foto = params.get('foto');
  if (foto) return { tipo: 'FOTO', id: foto, comentarioId };

  const proyecto = params.get('proyecto');
  if (proyecto) return { tipo: 'PROYECTO', id: proyecto, comentarioId };

  const entidadTipo = (n.entidadTipo || '').toUpperCase();
  const entidadId = n.entidadId;
  if (entidadId && (entidadTipo === 'POST' || entidadTipo === 'FOTO' || entidadTipo === 'PROYECTO')) {
    return { tipo: entidadTipo, id: String(entidadId), comentarioId };
  }
  return null;
}
