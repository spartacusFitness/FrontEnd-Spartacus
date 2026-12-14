import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../auth/api'
import { IconoNav, ModalEdicion, avisar } from './Navegacion'
import { Avatar, TarjetaPublicacion, haceCuanto } from './Muro'
import { api, pesos, type Notificacion, type PerfilPublico, type PersonaSocial, type Publicacion } from './api'

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Inténtalo de nuevo.')
const mesAnio = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' })
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Mexico_City' })

/** Seguir / Siguiendo / Seguir también (si esa persona ya te sigue). */
export function BotonSeguir({ id, nombre, loSigo, meSigue, onCambio, sm }: { id: string; nombre: string; loSigo: boolean; meSigue: boolean; onCambio: (si: boolean) => void; sm?: boolean }) {
  const [busy, setBusy] = useState(false)
  const cambiar = async () => {
    if (loSigo && !window.confirm(`¿Dejar de seguir a ${nombre}?`)) return
    setBusy(true)
    try {
      await api.seguir(id, !loSigo)
      onCambio(!loSigo)
      if (!loSigo) avisar('ok', `Ahora sigues a ${nombre}. Sus publicaciones te saldrán primero.`)
    } catch (e) {
      avisar('error', msg(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className={`btn ${sm ? 'btn--sm ' : ''}${loSigo ? 'btn--glass glass' : 'btn--red'}`} aria-pressed={loSigo} disabled={busy} onClick={() => void cambiar()}>
      {busy ? '…' : loSigo ? 'Siguiendo' : meSigue ? 'Seguir también' : 'Seguir'}
    </button>
  )
}

/* ================= Perfil de un socio ================= */

/**
 * Perfil público dentro de la sede: cuántos lo siguen y a cuántos sigue (con las listas y desde cuándo),
 * y sus publicaciones. `id` = 'yo' para el propio. Al tocar a otra persona se abre su perfil (onVerPerfil).
 */
export function PerfilSocial({ id, sede, onVolver, onVerPerfil }: { id: string; sede: string; onVolver: () => void; onVerPerfil: (id: string) => void }) {
  const [perfil, setPerfil] = useState<PerfilPublico | null>(null)
  const [pubs, setPubs] = useState<Publicacion[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cursor, setCursor] = useState<number | null>(null)
  const [lista, setLista] = useState<'seguidores' | 'siguiendo' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargarPubs = useCallback(async (antesDe?: number) => {
    try {
      const r = await api.publicacionesDe(id, antesDe)
      setPubs((l) => (antesDe && l ? [...l, ...r.publicaciones] : r.publicaciones))
      setHayMas(r.hayMas)
      setCursor(r.cursor)
    } catch (e) {
      avisar('error', msg(e))
      setPubs((l) => l ?? [])
    }
  }, [id])
  const cargarPerfil = useCallback(() => api.perfilSocial(id).then(setPerfil).catch((e) => setError(msg(e))), [id])
  useEffect(() => {
    setPerfil(null)
    setPubs(null)
    setError(null)
    void cargarPerfil()
    void cargarPubs()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [cargarPerfil, cargarPubs])

  const volver = (
    <button type="button" className="btn btn--glass btn--sm glass perfil-social__volver" onClick={onVolver}>
      <IconoNav nombre="izquierda" size={16} /> Volver
    </button>
  )
  if (error) return <div className="form">{volver}<div className="card glass panel-msg"><p>{error}</p></div></div>
  if (!perfil) return <div className="form">{volver}<div className="card glass panel-msg" aria-live="polite"><span className="auth__spinner" aria-hidden="true" /> Cargando perfil…</div></div>

  const cambiarSeguir = (si: boolean) => {
    setPerfil({ ...perfil, loSigo: si, seguidores: perfil.seguidores + (si ? 1 : -1) })
    setPubs((l) => l?.map((p) => ({ ...p, autor: { ...p.autor, loSigo: si } })) ?? l)
  }
  return (
    <div className="form">
      {volver}
      <section className="card glass perfil-social" aria-labelledby="perfil-social-t">
        <Avatar nombre={perfil.nombre} fotoUrl={perfil.fotoUrl} />
        <div className="perfil-social__info">
          <h2 id="perfil-social-t" className="h3">{perfil.nombre}{perfil.soyYo ? ' (tú)' : ''}</h2>
          <small>Socio de {sede} desde {mesAnio(perfil.desde)}</small>
          {perfil.meSigue && !perfil.soyYo && <span className="tag">Te sigue</span>}
        </div>
        <ul className="perfil-social__stats">
          <li><strong>{perfil.publicaciones}</strong><span>{perfil.publicaciones === 1 ? 'publicación' : 'publicaciones'}</span></li>
          <li><button type="button" onClick={() => setLista('seguidores')}><strong>{perfil.seguidores}</strong><span>{perfil.seguidores === 1 ? 'seguidor' : 'seguidores'}</span></button></li>
          <li><button type="button" onClick={() => setLista('siguiendo')}><strong>{perfil.siguiendo}</strong><span>siguiendo</span></button></li>
        </ul>
        {!perfil.soyYo && <BotonSeguir id={perfil.id} nombre={perfil.nombre} loSigo={perfil.loSigo} meSigue={perfil.meSigue} onCambio={cambiarSeguir} />}
      </section>

      <h3 className="h3 perfil-social__sub">{perfil.soyYo ? 'Mis publicaciones' : `Publicaciones de ${perfil.nombre}`}</h3>
      {pubs === null && <div className="card glass panel-msg">Cargando…</div>}
      {pubs?.length === 0 && <div className="card glass panel-msg"><p>{perfil.soyYo ? 'Todavía no publicas nada. Comparte algo en el muro.' : 'Todavía no ha publicado nada.'}</p></div>}
      <div className="muro">
        {pubs?.map((p) => (
          <TarjetaPublicacion
            key={p.id}
            p={p}
            nombre={perfil.soyYo ? perfil.nombre : ''}
            sede={sede}
            onCambio={(x) => setPubs((l) => l?.map((y) => (y.id === x.id ? x : y)) ?? l)}
            onBorrada={() => { setPubs((l) => l?.filter((y) => y.id !== p.id) ?? l); setPerfil((x) => (x ? { ...x, publicaciones: x.publicaciones - 1 } : x)) }}
          />
        ))}
        {hayMas && cursor && <button type="button" className="btn btn--glass glass" onClick={() => void cargarPubs(cursor)}>Ver más</button>}
      </div>

      {lista && (
        <ListaSocial
          titulo={lista === 'seguidores' ? `Seguidores de ${perfil.soyYo ? 'ti' : perfil.nombre}` : `${perfil.soyYo ? 'Personas que sigues' : `${perfil.nombre} sigue a`}`}
          cargar={() => (lista === 'seguidores' ? api.seguidores(id) : api.siguiendo(id))}
          onCerrar={() => { setLista(null); void cargarPerfil() }}
          onVerPerfil={(x) => { setLista(null); onVerPerfil(x) }}
        />
      )}
    </div>
  )
}

/** Lista de seguidores o seguidos, con la fecha desde que se siguen y botón para seguir. */
function ListaSocial({ titulo, cargar, onCerrar, onVerPerfil }: { titulo: string; cargar: () => Promise<PersonaSocial[]>; onCerrar: () => void; onVerPerfil: (id: string) => void }) {
  const [lista, setLista] = useState<PersonaSocial[] | null>(null)
  useEffect(() => {
    cargar().then(setLista).catch((e) => { avisar('error', msg(e)); setLista([]) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <ModalEdicion titulo={titulo} onCerrar={onCerrar}>
      <div className="form">
        {lista === null && <p className="field__hint">Cargando…</p>}
        {lista?.length === 0 && <p className="field__hint">Todavía nadie.</p>}
        <ul className="lista-social">
          {lista?.map((x) => (
            <li key={x.id}>
              <button type="button" className="muro__quien" onClick={() => onVerPerfil(x.soyYo ? 'yo' : x.id)}>
                <Avatar nombre={x.nombre} fotoUrl={x.fotoUrl} />
                <span>
                  <strong>{x.nombre}{x.soyYo ? ' (tú)' : ''}</strong>
                  <small>Desde el {fechaCorta(x.desde)}{x.meSigue && !x.soyYo ? ' · Te sigue' : ''}</small>
                </span>
              </button>
              {!x.soyYo && (
                <BotonSeguir sm id={x.id} nombre={x.nombre} loSigo={x.loSigo} meSigue={x.meSigue} onCambio={(si) => setLista((l) => l?.map((y) => (y.id === x.id ? { ...y, loSigo: si } : y)) ?? l)} />
              )}
            </li>
          ))}
        </ul>
      </div>
    </ModalEdicion>
  )
}

/* ================= Notificaciones ================= */

/**
 * Avisos del socio: nuevos seguidores (con "Seguir también"), publicaciones de quienes sigue y promos
 * de hoy en su sede. Al abrirla se marcan como leídas (las nuevas se ven resaltadas esta vez).
 */
export function Notificaciones({ sede, onLeidas, irTienda }: { sede: string; onLeidas: () => void; irTienda: () => void }) {
  const [lista, setLista] = useState<Notificacion[] | null>(null)
  const [perfiles, setPerfiles] = useState<string[]>([])
  useEffect(() => {
    api.notificaciones()
      .then((l) => {
        setLista(l)
        if (l.some((n) => !n.leida)) api.marcarNotificaciones().then(onLeidas).catch(() => {})
      })
      .catch((e) => { avisar('error', msg(e)); setLista([]) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (perfiles.length) {
    return <PerfilSocial id={perfiles.at(-1)!} sede={sede} onVolver={() => setPerfiles((p) => p.slice(0, -1))} onVerPerfil={(x) => setPerfiles((p) => [...p, x])} />
  }
  const ver = (id: string) => setPerfiles([id])
  const seguido = (actorId: string, si: boolean) => setLista((l) => l?.map((n) => (n.actor?.id === actorId ? { ...n, actor: { ...n.actor, loSigo: si } } : n)) ?? l)

  return (
    <section className="card glass form" aria-labelledby="notif-t">
      <h2 id="notif-t" className="h3">Notificaciones</h2>
      {lista === null && <p className="field__hint" aria-live="polite">Cargando…</p>}
      {lista?.length === 0 && <p className="field__hint">Aquí te avisamos cuando alguien te siga, cuando publiquen las personas que sigues y de las promos del día.</p>}
      <ul className="notifs">
        {lista?.map((n) => (
          <li key={n.id} className={n.leida ? '' : 'is-nueva'}>
            {n.tipo === 'promo' && n.promo ? (
              <button type="button" className="notifs__cuerpo" onClick={irTienda}>
                <span className="avatar notifs__icono" aria-hidden="true"><IconoNav nombre="promociones" size={18} /></span>
                <span>
                  <strong>Promo de hoy: {n.promo.nombre}</strong> por {pesos(n.promo.precio)}. Pídela en recepción.
                  <small>{haceCuanto(n.fecha)}</small>
                </span>
              </button>
            ) : n.actor ? (
              <button type="button" className="notifs__cuerpo" onClick={() => ver(n.actor!.id)}>
                <Avatar nombre={n.actor.nombre} fotoUrl={n.actor.fotoUrl} />
                <span>
                  {n.tipo === 'seguidor' ? (
                    <><strong>{n.actor.nombre}</strong> comenzó a seguirte.</>
                  ) : (
                    <><strong>{n.actor.nombre}</strong> publicó{n.publicacion?.insignia ? ` «${n.publicacion.insignia}»` : n.publicacion?.texto ? `: «${n.publicacion.texto.slice(0, 80)}${n.publicacion.texto.length > 80 ? '…' : ''}»` : ' una foto'}</>
                  )}
                  <small>{haceCuanto(n.fecha)}</small>
                </span>
                {n.publicacion?.fotoUrl && <img className="notifs__mini" src={n.publicacion.fotoUrl} alt="" loading="lazy" />}
              </button>
            ) : null}
            {n.tipo === 'seguidor' && n.actor && !n.actor.loSigo && (
              <BotonSeguir sm id={n.actor.id} nombre={n.actor.nombre} loSigo={false} meSigue onCambio={(si) => seguido(n.actor!.id, si)} />
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
