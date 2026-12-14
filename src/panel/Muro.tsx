import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { ApiError } from '../auth/api'
import { supabase } from '../lib/supabase'
import { IconoNav, ModalEdicion, avisar } from './Navegacion'
import { api, type ComentarioMuro, type Comunidad, type Logro, type Publicacion, type RankingCategoria, type RetoSocio } from './api'
import { compartirImagen, comprimirFoto, descargar, dibujarMedalla, type DatosMedalla } from './medalla'

const msg = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Algo salió mal. Inténtalo de nuevo.')

/** "hace 5 min", "hace 3 h", "ayer", "12 nov". */
export function haceCuanto(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'ahora'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  if (s < 172800) return 'ayer'
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' })
}

export function Avatar({ nombre, fotoUrl }: { nombre: string; fotoUrl: string | null }) {
  return <span className="avatar">{fotoUrl ? <img src={fotoUrl} alt="" referrerPolicy="no-referrer" /> : nombre[0]?.toUpperCase()}</span>
}

/* ================= Muro ================= */

/** Muro del socio: publicar (texto y foto) y ver lo de su sede. */
export function MuroSocio({ comunidad, sede, onVerPerfil }: { comunidad: Comunidad; sede: string; onVerPerfil: (id: string) => void }) {
  const [lista, setLista] = useState<Publicacion[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cursor, setCursor] = useState<number | null>(null)
  const [cargando, setCargando] = useState(false)

  const cargar = useCallback(async (antesDe?: number) => {
    setCargando(true)
    try {
      const r = await api.miMuro(antesDe)
      // Las de quienes sigue salen arriba en la primera página; no se repiten si ya están.
      setLista((l) => (antesDe && l ? [...l, ...r.publicaciones.filter((p) => !l.some((x) => x.id === p.id))] : r.publicaciones))
      setHayMas(r.hayMas)
      setCursor(r.cursor)
    } catch (e) {
      avisar('error', msg(e))
      setLista((l) => l ?? [])
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => { void cargar() }, [cargar])

  const cambiar = (p: Publicacion) => setLista((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? l)
  const quitar = (id: number) => setLista((l) => l?.filter((x) => x.id !== id) ?? l)
  // Al seguir a alguien desde una tarjeta, todas sus publicaciones se marcan.
  const seguido = (autorId: string, si: boolean) => setLista((l) => l?.map((x) => (x.autor.id === autorId ? { ...x, autor: { ...x.autor, loSigo: si } } : x)) ?? l)

  return (
    <div className="muro">
      <div className="muro__top">
        <button type="button" className="btn btn--glass btn--sm glass" onClick={() => onVerPerfil('yo')}>
          <IconoNav nombre="perfil" size={16} /> Mi perfil
        </button>
      </div>
      <NuevaPublicacion onPublicada={(p) => setLista((l) => [p, ...(l ?? [])])} />
      {lista === null && <div className="card glass panel-msg" aria-live="polite"><span className="auth__spinner" aria-hidden="true" /> Cargando el muro…</div>}
      {lista?.length === 0 && (
        <div className="card glass panel-msg">
          <p>Todavía no hay publicaciones en tu sede. ¡Sé la primera persona en publicar!</p>
        </div>
      )}
      {lista?.map((p) => (
        <TarjetaPublicacion key={p.id} p={p} nombre={comunidad.ranking.nombrePublico} sede={sede} onCambio={cambiar} onBorrada={() => quitar(p.id)} onVerPerfil={onVerPerfil} onSeguido={seguido} />
      ))}
      {hayMas && lista && cursor && (
        <button type="button" className="btn btn--glass glass" disabled={cargando} onClick={() => void cargar(cursor)}>
          {cargando ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </div>
  )
}

function NuevaPublicacion({ onPublicada }: { onPublicada: (p: Publicacion) => void }) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url) }, [foto])

  const elegir = async (f: File | undefined) => {
    if (!f) return
    try {
      const blob = await comprimirFoto(f)
      setFoto({ blob, url: URL.createObjectURL(blob) })
    } catch (e) {
      avisar('error', msg(e))
    }
  }
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!texto.trim() && !foto) return
    setBusy(true)
    try {
      let fotoPath: string | null = null
      if (foto) {
        const firma = await api.fotoMuro()
        const { error } = await supabase.storage.from('muro').uploadToSignedUrl(firma.path, firma.token, foto.blob, { contentType: 'image/jpeg' })
        if (error) throw new ApiError('No pudimos subir la foto. Revisa tu conexión e inténtalo de nuevo.', 400)
        fotoPath = firma.path
      }
      onPublicada(await api.publicar({ texto: texto.trim() || null, fotoPath }))
      setTexto('')
      setFoto(null)
      avisar('ok', 'Publicado en el muro.')
    } catch (err) {
      avisar('error', msg(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="card glass form muro__nueva" onSubmit={enviar}>
      <label htmlFor={`${id}-t`} className="visually-hidden">¿Qué quieres compartir?</label>
      <textarea id={`${id}-t`} rows={2} maxLength={500} placeholder="¿Cómo te fue hoy? Comparte con tu sede…" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {foto && (
        <div className="muro__previa">
          <img src={foto.url} alt="Foto que vas a publicar" />
          <button type="button" className="btn btn--glass btn--sm glass" onClick={() => setFoto(null)}>Quitar foto</button>
        </div>
      )}
      <div className="muro__acciones">
        <label className="btn btn--glass btn--sm glass" style={{ cursor: 'pointer' }}>
          Foto
          <input type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button className="btn btn--red btn--sm" disabled={busy || (!texto.trim() && !foto)}>{busy ? 'Publicando…' : 'Publicar'}</button>
      </div>
    </form>
  )
}

export function TarjetaPublicacion({ p, nombre, sede, onCambio, onBorrada, admin, onVerPerfil, onSeguido }: { p: Publicacion; nombre: string; sede: string; onCambio: (p: Publicacion) => void; onBorrada: () => void; admin?: { sedeId: string }; onVerPerfil?: (id: string) => void; onSeguido?: (autorId: string, si: boolean) => void }) {
  const [verComentarios, setVerComentarios] = useState(false)
  const [compartir, setCompartir] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      avisar('error', msg(e))
    } finally {
      setBusy(false)
    }
  }
  const animar = () => run(async () => onCambio({ ...p, ...(await api.animar(p.id, !p.meAnima)) }))
  const seguir = () => run(async () => {
    await api.seguir(p.autor.id, true)
    if (onSeguido) onSeguido(p.autor.id, true)
    else onCambio({ ...p, autor: { ...p.autor, loSigo: true } })
    avisar('ok', `Ahora sigues a ${p.autor.nombre}. Sus publicaciones te saldrán primero.`)
  })
  const borrar = () => {
    if (!window.confirm('¿Borrar esta publicación?')) return
    void run(async () => {
      await (admin ? api.borrarPublicacionAdmin(admin.sedeId, p.id) : api.borrarPublicacion(p.id))
      onBorrada()
      avisar('ok', 'Publicación borrada.')
    })
  }
  const reportar = () => {
    const motivo = window.prompt('¿Por qué reportas esta publicación? (opcional)')
    if (motivo === null) return
    void run(async () => {
      const r = await api.reportar(p.id, motivo.trim() || null)
      if (r.oculta) onBorrada()
      else onCambio({ ...p, reportada: true })
      avisar('ok', 'Gracias. La administración de tu sede lo revisará.')
    })
  }
  return (
    <article className={`card glass muro__post ${p.oculta ? 'is-oculta' : ''}`}>
      <header className="muro__autor">
        {onVerPerfil ? (
          <button type="button" className="muro__quien" onClick={() => onVerPerfil(p.mia ? 'yo' : p.autor.id)} aria-label={`Ver el perfil de ${p.autor.nombre}`}>
            <Avatar nombre={p.autor.nombre} fotoUrl={p.autor.fotoUrl} />
            <span>
              <strong>{p.autor.nombre}{p.mia ? ' (tú)' : ''}</strong>
              <small>{haceCuanto(p.fecha)}{p.deSeguido ? ' · Sigues' : ''}</small>
            </span>
          </button>
        ) : (
          <>
            <Avatar nombre={p.autor.nombre} fotoUrl={p.autor.fotoUrl} />
            <div>
              <strong>{p.autor.nombre}{p.mia ? ' (tú)' : ''}</strong>
              <small>{haceCuanto(p.fecha)}</small>
            </div>
          </>
        )}
        {onVerPerfil && !admin && !p.mia && !p.autor.loSigo && (
          <button type="button" className="btn btn--red btn--sm" disabled={busy} onClick={() => void seguir()}>Seguir</button>
        )}
        {p.oculta && <span className="tag tag--warn">Oculta{admin && p.reportes ? ` · ${p.reportes} reportes` : ''}</span>}
        {!p.oculta && admin && !!p.reportes && <span className="tag tag--bad">{p.reportes} {p.reportes === 1 ? 'reporte' : 'reportes'}</span>}
      </header>
      {p.insignia && (
        <div className="muro__insignia">
          <span className="medalla medalla--sm" aria-hidden="true"><IconoNav nombre={p.tipo === 'reto' ? 'retos' : 'comunidad'} size={22} /></span>
          <span>
            <small>{p.tipo === 'reto' ? 'Reto cumplido' : 'Medalla desbloqueada'}</small>
            <strong>{p.insignia.titulo}</strong>
            <small>{p.insignia.descripcion}</small>
          </span>
        </div>
      )}
      {p.texto && <p className="muro__texto">{p.texto}</p>}
      {p.fotoUrl && <img className="muro__foto" src={p.fotoUrl} alt={p.texto ? `Foto de ${p.autor.nombre}` : `Foto publicada por ${p.autor.nombre}`} loading="lazy" />}
      <div className="muro__barra">
        {!admin && (
          <button type="button" className={`muro__btn ${p.meAnima ? 'is-on' : ''}`} aria-pressed={p.meAnima} disabled={busy || p.oculta} onClick={() => void animar()}>
            <IconoNav nombre="coaches" size={18} /> {p.animos > 0 ? p.animos : ''} Ánimo
          </button>
        )}
        {admin && <span className="field__hint">{p.animos} {p.animos === 1 ? 'ánimo' : 'ánimos'}</span>}
        <button type="button" className="muro__btn" aria-expanded={verComentarios} onClick={() => setVerComentarios((v) => !v)}>
          <IconoNav nombre="mensajes" size={18} /> {p.comentarios > 0 ? p.comentarios : ''} Comentar
        </button>
        {p.mia && p.insignia && (
          <button type="button" className="muro__btn" onClick={() => setCompartir(true)}>
            <IconoNav nombre="operar" size={18} /> Redes
          </button>
        )}
        <span className="muro__espacio" />
        {admin && (
          <button type="button" className="muro__btn" disabled={busy} onClick={() => void run(async () => { await api.moderar(admin.sedeId, p.id, !p.oculta); onCambio({ ...p, oculta: !p.oculta, reportes: p.oculta ? 0 : p.reportes }) })}>
            {p.oculta ? 'Mostrar' : 'Ocultar'}
          </button>
        )}
        {(p.mia || admin) && <button type="button" className="muro__btn" disabled={busy} onClick={borrar}>Borrar</button>}
        {!p.mia && !admin && (
          <button type="button" className="muro__btn" disabled={busy || p.reportada} onClick={reportar}>{p.reportada ? 'Reportada' : 'Reportar'}</button>
        )}
      </div>
      {verComentarios && <Comentarios p={p} admin={admin} onTotal={(n) => onCambio({ ...p, comentarios: n })} />}
      {compartir && p.insignia && (
        <CompartirMedalla datos={{ titulo: p.insignia.titulo, descripcion: p.insignia.descripcion, nombre, sede, tipo: p.tipo === 'reto' ? 'reto' : 'logro' }} onCerrar={() => setCompartir(false)} />
      )}
    </article>
  )
}

function Comentarios({ p, admin, onTotal }: { p: Publicacion; admin?: { sedeId: string }; onTotal: (n: number) => void }) {
  const id = useId()
  const [lista, setLista] = useState<ComentarioMuro[] | null>(null)
  const [texto, setTexto] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    ;(admin ? api.comentariosAdmin(admin.sedeId, p.id) : api.comentariosMuro(p.id)).then(setLista).catch((e) => { avisar('error', msg(e)); setLista([]) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, admin?.sedeId])
  const poner = (l: ComentarioMuro[]) => {
    setLista(l)
    onTotal(l.length)
  }
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!texto.trim()) return
    setBusy(true)
    try {
      poner(await api.comentar(p.id, texto.trim()))
      setTexto('')
    } catch (err) {
      avisar('error', msg(err))
    } finally {
      setBusy(false)
    }
  }
  const borrar = async (c: ComentarioMuro) => {
    if (!window.confirm('¿Borrar este comentario?')) return
    try {
      await (admin ? api.borrarComentarioAdmin(admin.sedeId, p.id, c.id) : api.borrarComentario(p.id, c.id))
      poner((lista ?? []).filter((x) => x.id !== c.id))
    } catch (err) {
      avisar('error', msg(err))
    }
  }
  return (
    <div className="muro__comentarios">
      {lista === null && <p className="field__hint">Cargando…</p>}
      {lista?.length === 0 && <p className="field__hint">Sin comentarios todavía.</p>}
      {lista?.map((c) => (
        <div key={c.id} className="muro__comentario">
          <Avatar nombre={c.autor.nombre} fotoUrl={c.autor.fotoUrl} />
          <div>
            <strong>{c.autor.nombre}</strong> <small>{haceCuanto(c.fecha)}</small>
            <p>{c.texto}</p>
          </div>
          {(c.mio || admin) && <button type="button" className="muro__btn" onClick={() => void borrar(c)} aria-label={`Borrar comentario de ${c.autor.nombre}`}><IconoNav nombre="cerrar" size={16} /></button>}
        </div>
      ))}
      {!admin && !p.oculta && (
        <form className="chat__form" onSubmit={enviar}>
          <label htmlFor={`${id}-c`} className="visually-hidden">Comentario</label>
          <textarea id={`${id}-c`} rows={1} maxLength={300} placeholder="Escribe un comentario…" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <button className="btn btn--red btn--sm" disabled={busy || !texto.trim()}>{busy ? '…' : 'Enviar'}</button>
        </form>
      )}
    </div>
  )
}

/* ================= Compartir medalla en redes ================= */

export function CompartirMedalla({ datos, onCerrar }: { datos: DatosMedalla; onCerrar: () => void }) {
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let url = ''
    dibujarMedalla(datos)
      .then((blob) => { url = URL.createObjectURL(blob); setImg({ blob, url }) })
      .catch((e) => setError(msg(e)))
    return () => { if (url) URL.revokeObjectURL(url) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.titulo, datos.descripcion, datos.nombre, datos.sede, datos.tipo])
  const archivo = `spartacus-${datos.titulo.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}.png`
  const texto = `${datos.tipo === 'reto' ? 'Cumplí el reto' : 'Desbloqueé la medalla'} "${datos.titulo}" en Spartacus Fitness Center ${datos.sede} 💪`
  const enc = encodeURIComponent
  const sitio = window.location.origin
  const compartir = async () => {
    if (!img) return
    try {
      if (!(await compartirImagen(img.blob, archivo, texto))) {
        descargar(img.blob, archivo)
        avisar('ok', 'Imagen descargada. Súbela a tu historia o publicación.')
      }
    } catch (e) {
      avisar('error', msg(e))
    }
  }
  return (
    <ModalEdicion titulo="Compartir en redes" onCerrar={onCerrar}>
      <div className="form compartir">
        {error && <p className="auth__error" role="alert">{error}</p>}
        {!img && !error && <p className="field__hint">Preparando la imagen…</p>}
        {img && <img className="compartir__img" src={img.url} alt={`Imagen de la medalla ${datos.titulo}`} />}
        <button type="button" className="btn btn--red" disabled={!img} onClick={() => void compartir()}>Compartir imagen</button>
        <p className="field__hint">En el teléfono se abre el menú para mandarla a Instagram, WhatsApp, Facebook o TikTok. En computadora se descarga.</p>
        <div className="compartir__redes">
          <a className="btn btn--glass btn--sm glass" href={`https://wa.me/?text=${enc(`${texto} ${sitio}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a className="btn btn--glass btn--sm glass" href={`https://www.facebook.com/sharer/sharer.php?u=${enc(sitio)}&quote=${enc(texto)}`} target="_blank" rel="noopener noreferrer">Facebook</a>
          <a className="btn btn--glass btn--sm glass" href={`https://x.com/intent/post?text=${enc(texto)}&url=${enc(sitio)}`} target="_blank" rel="noopener noreferrer">X</a>
          {img && <button type="button" className="btn btn--glass btn--sm glass" onClick={() => descargar(img.blob, archivo)}>Descargar</button>}
        </div>
      </div>
    </ModalEdicion>
  )
}

/* ================= Medallas ================= */

export function MedallasVista({ logros, retos, nombre, sede, onPublicada }: { logros: Logro[]; retos: RetoSocio[]; nombre: string; sede: string; onPublicada: () => void }) {
  const [compartir, setCompartir] = useState<DatosMedalla | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const obtenidos = logros.filter((l) => l.obtenido).length
  const cumplidos = retos.filter((r) => r.cumplido)
  const publicar = async (clave: string, data: { logro?: string; retoId?: number }) => {
    setBusy(clave)
    try {
      await api.publicar(data)
      avisar('ok', 'Lo compartiste en el muro de tu sede.')
      onPublicada()
    } catch (e) {
      avisar('error', msg(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <section className="card glass form" aria-labelledby="medallas-t">
      <h2 id="medallas-t" className="h3">Mis medallas</h2>
      <p className="field__hint">{obtenidos} de {logros.length} desbloqueadas. Compártelas en el muro o en tus redes.</p>
      <ul className="medallas">
        {cumplidos.map((r) => (
          <li key={`reto-${r.id}`} className="is-ok">
            <span className="medalla" aria-hidden="true"><IconoNav nombre="retos" size={26} /></span>
            <strong>{r.nombre}</strong>
            <small>Reto cumplido · {r.dias} de {r.meta} días</small>
            <div className="medallas__acc">
              <button type="button" className="btn btn--red btn--sm" disabled={busy !== null} onClick={() => void publicar(`reto-${r.id}`, { retoId: r.id })}>{busy === `reto-${r.id}` ? '…' : 'Al muro'}</button>
              <button type="button" className="btn btn--glass btn--sm glass" onClick={() => setCompartir({ titulo: r.nombre, descripcion: `Reto cumplido: ${r.dias} de ${r.meta} días.`, nombre, sede, tipo: 'reto' })}>Redes</button>
            </div>
          </li>
        ))}
        {logros.map((l) => (
          <li key={l.clave} className={l.obtenido ? 'is-ok' : ''}>
            <span className="medalla" aria-hidden="true"><IconoNav nombre={l.obtenido ? 'comunidad' : 'candado'} size={26} /></span>
            <strong>{l.titulo}</strong>
            <small>{l.descripcion}</small>
            {l.obtenido ? (
              <div className="medallas__acc">
                <button type="button" className="btn btn--red btn--sm" disabled={busy !== null} onClick={() => void publicar(l.clave, { logro: l.clave })}>{busy === l.clave ? '…' : 'Al muro'}</button>
                <button type="button" className="btn btn--glass btn--sm glass" onClick={() => setCompartir({ titulo: l.titulo, descripcion: l.descripcion, nombre, sede, tipo: 'logro' })}>Redes</button>
              </div>
            ) : (
              l.meta > 1 && (
                <div className="progreso progreso--sm" role="progressbar" aria-valuemin={0} aria-valuemax={l.meta} aria-valuenow={l.actual} aria-label={`Avance en ${l.titulo}`}>
                  <span style={{ width: `${(l.actual / l.meta) * 100}%` }} />
                  <small>{l.actual} de {l.meta}</small>
                </div>
              )
            )}
            <span className="visually-hidden">{l.obtenido ? 'Desbloqueada' : 'Bloqueada'}</span>
          </li>
        ))}
      </ul>
      {compartir && <CompartirMedalla datos={compartir} onCerrar={() => setCompartir(null)} />}
    </section>
  )
}

/* ================= Rankings ================= */

export function RankingsVista({ c, busy, onParticipar }: { c: Comunidad; busy: boolean; onParticipar: (si: boolean) => void }) {
  const [cat, setCat] = useState<RankingCategoria['clave']>('asistencia')
  const r = c.rankings.find((x) => x.clave === cat) ?? c.rankings[0]
  const unidad = (n: number) => (n === 1 ? r.unidad[0] : r.unidad[1])
  return (
    <section className="card glass form" aria-labelledby="ranking-t">
      <h2 id="ranking-t" className="h3">Rankings de tu sede</h2>
      <label className="check">
        <input type="checkbox" checked={c.ranking.participo} disabled={busy} onChange={(e) => onParticipar(e.target.checked)} />
        Aparecer en los rankings como «{c.ranking.nombrePublico}»
      </label>
      <p className="field__hint">Solo aparecen quienes lo activan. Puedes cambiar tu apodo en Perfil.</p>
      <div className="segmentos" role="tablist" aria-label="Categoría del ranking">
        {c.rankings.map((x) => (
          <button key={x.clave} type="button" role="tab" aria-selected={x.clave === cat} className={`segmento ${x.clave === cat ? 'is-active' : ''}`} onClick={() => setCat(x.clave)}>
            {x.titulo}
          </button>
        ))}
      </div>
      {r && (
        <>
          {r.top.length === 0 ? (
            <p className="field__hint">Todavía nadie aparece en esta categoría.</p>
          ) : (
            <ol className="ranking">
              {r.top.map((x, i) => (
                <li key={i} className={x.soyYo ? 'is-yo' : ''}>
                  <span className="ranking__lugar">{x.lugar}</span>
                  <Avatar nombre={x.nombre} fotoUrl={x.fotoUrl} />
                  <span className="ranking__nombre">{x.nombre}{x.soyYo ? ' (tú)' : ''}</span>
                  <strong>{x.valor} {unidad(x.valor)}</strong>
                </li>
              ))}
            </ol>
          )}
          {c.ranking.participo && r.miLugar && !r.top.some((x) => x.soyYo) && (
            <p>Vas en el lugar <strong>{r.miLugar.lugar}</strong> de {r.participantes} con {r.miLugar.valor} {unidad(r.miLugar.valor)}.</p>
          )}
          {c.ranking.participo && !r.miLugar && <p className="field__hint">Aparecerás aquí en cuanto sumes en esta categoría.</p>}
        </>
      )}
    </section>
  )
}

/* ================= Administración: moderar el muro ================= */

export function MuroAdmin({ sedeId, sede }: { sedeId: string; sede: string }) {
  const [vista, setVista] = useState<'reportadas' | 'todo'>('reportadas')
  const [lista, setLista] = useState<Publicacion[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cursor, setCursor] = useState<number | null>(null)
  const cargar = useCallback(
    async (antesDe?: number) => {
      try {
        if (vista === 'reportadas') {
          setLista(await api.muroReportadas(sedeId))
          setHayMas(false)
        } else {
          const r = await api.muroAdmin(sedeId, antesDe)
          setLista((l) => (antesDe && l ? [...l, ...r.publicaciones] : r.publicaciones))
          setHayMas(r.hayMas)
          setCursor(r.cursor)
        }
      } catch (e) {
        avisar('error', msg(e))
        setLista([])
      }
    },
    [sedeId, vista],
  )
  useEffect(() => {
    setLista(null)
    void cargar()
  }, [cargar])
  const admin = { sedeId }
  return (
    <div className="muro">
      <div className="card glass form">
        <h2 className="h3">Muro de la comunidad</h2>
        <p className="field__hint">Con 3 reportes de socios distintos una publicación se oculta sola hasta que decidas: Mostrar (limpia los reportes) o Borrar.</p>
        <div className="segmentos" role="tablist" aria-label="Qué ver">
          <button type="button" role="tab" aria-selected={vista === 'reportadas'} className={`segmento ${vista === 'reportadas' ? 'is-active' : ''}`} onClick={() => setVista('reportadas')}>Reportadas y ocultas</button>
          <button type="button" role="tab" aria-selected={vista === 'todo'} className={`segmento ${vista === 'todo' ? 'is-active' : ''}`} onClick={() => setVista('todo')}>Todo el muro</button>
        </div>
      </div>
      {lista === null && <div className="card glass panel-msg">Cargando…</div>}
      {lista?.length === 0 && <div className="card glass panel-msg"><p>{vista === 'reportadas' ? 'No hay publicaciones reportadas.' : 'Todavía no hay publicaciones.'}</p></div>}
      {lista?.map((p) => (
        <TarjetaPublicacion
          key={p.id}
          p={p}
          nombre=""
          sede={sede}
          admin={admin}
          onCambio={(x) => setLista((l) => l?.map((y) => (y.id === x.id ? x : y)) ?? l)}
          onBorrada={() => setLista((l) => l?.filter((y) => y.id !== p.id) ?? l)}
        />
      ))}
      {hayMas && lista && <button type="button" className="btn btn--glass glass" onClick={() => void cargar(cursor ?? undefined)}>Ver más</button>}
    </div>
  )
}
