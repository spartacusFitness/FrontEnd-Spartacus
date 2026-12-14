// Abrir la puerta del checador desde recepción (funciones compartidas por el botón flotante y la ficha).
import { ApiError } from '../auth/api'
import { api } from './api'
import { avisar } from './Navegacion'

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Inténtalo de nuevo.')

/** Avisa al botón de la puerta que hay algo nuevo (p. ej. se cobró una visita). */
export const actualizarPuerta = () => window.dispatchEvent(new Event('puerta:actualizar'))

/**
 * Manda abrir y espera a que el checador confirme (lo recoge cada ~2 s). Avisa el resultado.
 * Devuelve true si abrió.
 */
export async function abrirYEsperar(sedeId: string, datos: Parameters<typeof api.abrirPuerta>[1]): Promise<boolean> {
  try {
    const k = await api.abrirPuerta(sedeId, datos)
    const inicio = Date.now()
    while (Date.now() - inicio < 25_000) {
      await new Promise((r) => setTimeout(r, 1000))
      const r = await api.estadoAbrir(sedeId, k.id)
      if (r.estado === 'ok') {
        avisar('ok', `Puerta abierta (${k.nombre}).`)
        return true
      }
      if (r.estado === 'error') {
        avisar('error', `${k.nombre} no abrió la puerta${r.codigo !== null ? ` (código ${r.codigo})` : ''}. Revisa que esté conectado.`)
        return false
      }
    }
    avisar('error', `${k.nombre} no respondió. Revisa su conexión.`)
    return false
  } catch (e) {
    avisar('error', msg(e))
    return false
  } finally {
    actualizarPuerta()
  }
}

