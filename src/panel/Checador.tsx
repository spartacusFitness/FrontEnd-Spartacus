import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ApiError } from '../auth/api'
import { supabase } from '../lib/supabase'
import { api, fechaLarga, horaMx, type AccesoChecador, type AccesoReciente, type AperturaPuerta, type Checador, type EstadoRostro, type EstadoRostroChecador, type MotivoApertura, type PuertaRecepcion } from './api'
import { BotonCrear, BotonesEdicion, ModalEdicion, avisar, confirmarExito, hayCambios, useEspejo, useVerMas } from './Navegacion'
import { analizar, analizarArchivo, cargarDetector, type Analisis } from './rostro-validacion'
import { abrirYEsperar } from './puerta'

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Inténtalo de nuevo.')

/* ================= Rostro del socio (recepción) ================= */

const ESTADO: Record<EstadoRostroChecador, { texto: string; cls: string }> = {
  listo: { texto: 'Listo: ya puede entrar con su rostro', cls: 'tag--ok' },
  pendiente: { texto: 'Enviando la foto al checador…', cls: 'tag--warn' },
  rechazado: { texto: 'El checador no aceptó la foto', cls: 'tag--bad' },
  sin_membresia: { texto: 'Se cargará cuando tenga membresía vigente', cls: 'tag--warn' },
  sin_rostro: { texto: 'Sin foto de rostro', cls: '' },
  quitado_cuenta: { texto: 'Sin cuenta en el checador (la borraron en la tablet)', cls: 'tag--bad' },
  quitado_rostro: { texto: 'Sin cara registrada (la borraron en la tablet)', cls: 'tag--bad' },
}

/**
 * Rostro para el checador, en la ficha del socio. Recepción toma la foto aquí (nunca en la tablet):
 * el servidor se la manda al checador de la sede solo si el socio tiene membresía vigente.
 */
export function RostroSocio({ sedeId, perfilId, nombre, propio = false, soloSiFalta = false }: { sedeId: string; perfilId: string; nombre: string; propio?: boolean; soloSiFalta?: boolean }) {
  const [estado, setEstado] = useState<(EstadoRostro & { puedeRegistrar?: boolean }) | null>(null)
  const [modal, setModal] = useState<'camara' | 'archivo' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEspejo(null, error)
  const avisado = useRef(false)

  const cargar = useCallback(
    () => (propio ? api.miRostro() : api.estadoRostro(sedeId, perfilId)).then(setEstado).catch((e) => setError(msg(e))),
    [sedeId, perfilId, propio],
  )
  useEffect(() => { void cargar() }, [cargar])

  // Mientras alguna foto va en camino, se pregunta cada 3 s (máximo 3 minutos).
  const enCamino = estado?.checadores.some((c) => c.estado === 'pendiente') ?? false
  useEffect(() => {
    if (!enCamino) return
    const inicio = Date.now()
    const t = setInterval(() => {
      if (Date.now() - inicio > 180_000) clearInterval(t)
      else void cargar()
    }, 3000)
    return () => clearInterval(t)
  }, [enCamino, cargar])

  // Aviso único cuando el checador confirma (o rechaza) la foto recién enviada.
  useEffect(() => {
    if (!avisado.current) return
    if (estado?.checadores.some((c) => c.estado === 'listo')) {
      avisado.current = false
      confirmarExito('Rostro listo', propio ? 'Ya puedes entrar al gym con tu rostro.' : `${nombre} ya puede entrar con su rostro.`)
    } else if (estado?.checadores.some((c) => c.estado === 'rechazado')) {
      avisado.current = false
      avisar('error', 'El checador no aceptó la foto. Toma otra siguiendo las instrucciones.')
    }
  }, [estado, nombre, propio])

  const enviar = async (foto: Blob) => {
    setBusy(true)
    setError(null)
    try {
      const firma = await (propio ? api.firmaMiRostro() : api.firmaRostro(sedeId, perfilId))
      const { error: e } = await supabase.storage.from('rostros').uploadToSignedUrl(firma.path, firma.token, foto, { contentType: 'image/jpeg' })
      if (e) throw new ApiError('No pudimos subir la foto. Revisa la conexión e inténtalo de nuevo.', 400)
      const r = await (propio ? api.guardarMiRostro(firma.path) : api.guardarRostro(sedeId, perfilId, firma.path))
      setEstado(r)
      avisado.current = r.checadores.some((c) => c.estado === 'pendiente')
      if (!r.checadores.length) avisar('ok', 'Foto guardada. Esta sede todavía no tiene checador registrado.')
      else if (!r.vigente) avisar('ok', 'Foto guardada. Se cargará al checador cuando tenga membresía vigente.')
      else avisar('ok', 'Foto enviada. El checador la está procesando…')
      setModal(null)
    } catch (e) {
      setError(msg(e))
    } finally {
      setBusy(false)
    }
  }

  const quitado = estado?.checadores.some((c) => c.estado === 'quitado_cuenta' || c.estado === 'quitado_rostro') ?? false
  const reponer = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.reponerRostro(sedeId, perfilId)
      setEstado(r)
      avisado.current = r.checadores.some((c) => c.estado === 'pendiente')
      avisar('ok', 'Volviendo a cargar al checador…')
    } catch (e) {
      setError(msg(e))
    } finally {
      setBusy(false)
    }
  }

  if (!estado) return null
  if (propio && soloSiFalta && !estado.puedeRegistrar && !modal) return null
  if (propio) return <MiRostro estado={estado} busy={busy} error={error} onTomar={setModal} modal={modal && <ModalFotoRostro nombre={nombre} modoInicial={modal} busy={busy} onCerrar={() => setModal(null)} onEnviar={enviar} />} />
  return (
    <div className="rostro">
      <h3 className="field__label" style={{ marginTop: 8 }}>Rostro para el checador</h3>
      {estado.checadores.length === 0 ? (
        <p className="field__hint">Esta sede todavía no tiene checador registrado.{estado.tieneRostro ? ' La foto ya está guardada.' : ''}</p>
      ) : (
        <div className="lista">
          {estado.checadores.map((c) => (
            <div key={c.sn} className="fila">
              <small>
                {c.nombre}{c.enLinea === false ? ' (desconectado)' : ''}
                {c.quitadoEn ? ` · desde ${horaMx(c.quitadoEn)}` : ''}
              </small>
              <span className={`tag ${ESTADO[c.estado].cls}`}>{ESTADO[c.estado].texto}</span>
            </div>
          ))}
        </div>
      )}
      {quitado && estado.tieneRostro && (
        <p className="field__hint">
          El sistema no lo vuelve a cargar solo. Si fue un error, usa "Volver a cargar al checador" (con la misma foto) o toma otra.
        </p>
      )}
      <div className="edicion__botones">
        {quitado && estado.tieneRostro && (
          <button type="button" className="btn btn--red" disabled={busy} onClick={() => void reponer()}>
            Volver a cargar al checador
          </button>
        )}
        <button type="button" className="btn btn--glass glass" disabled={busy} onClick={() => setModal('camara')}>
          {estado.tieneRostro ? 'Tomar otra foto' : 'Tomar foto con cámara'}
        </button>
        <button type="button" className="btn btn--glass glass" disabled={busy} onClick={() => setModal('archivo')}>
          Subir foto
        </button>
      </div>
      {modal && <ModalFotoRostro nombre={nombre} modoInicial={modal} busy={busy} onCerrar={() => setModal(null)} onEnviar={enviar} />}
    </div>
  )
}

/** Vista del propio socio: registra su cara una sola vez desde el teléfono (no pasa a recepción). */
function MiRostro({ estado, busy, error, onTomar, modal }: { estado: EstadoRostro & { puedeRegistrar?: boolean }; busy: boolean; error: string | null; onTomar: (m: 'camara' | 'archivo') => void; modal: ReactNode }) {
  const listo = estado.checadores.some((c) => c.estado === 'listo')
  const pendiente = estado.checadores.some((c) => c.estado === 'pendiente')
  const problema = estado.checadores.some((c) => c.estado === 'rechazado' || c.estado === 'quitado_cuenta' || c.estado === 'quitado_rostro')
  return (
    <div className="card glass form rostro">
      <h2 className="h3">Tu rostro para entrar</h2>
      {estado.puedeRegistrar ? (
        <>
          <p className="field__hint">Registra tu cara desde aquí y entra directo con el checador, sin pasar a recepción. Solo se hace una vez.</p>
          <div className="edicion__botones">
            <button type="button" className="btn btn--red" disabled={busy} onClick={() => onTomar('camara')}>Tomarme la foto</button>
            <button type="button" className="btn btn--glass glass" disabled={busy} onClick={() => onTomar('archivo')}>Subir una foto</button>
          </div>
        </>
      ) : !estado.tieneRostro ? (
        <p className="field__hint">Cuando tengas tu membresía vigente podrás registrar tu cara aquí mismo.</p>
      ) : listo ? (
        <p><span className="tag tag--ok">Listo: ya puedes entrar con tu rostro</span></p>
      ) : pendiente ? (
        <p><span className="tag tag--warn">Enviando tu foto al checador…</span></p>
      ) : problema ? (
        <p className="field__hint">Hubo un problema con tu foto en el checador. Pásate a recepción para tomar otra.</p>
      ) : (
        <p className="field__hint">Tu foto ya está guardada. Se cargará al checador {estado.vigente ? 'en cuanto se conecte' : 'cuando tengas membresía vigente'}. Para cambiarla, pásate a recepción.</p>
      )}
      {error && <p className="auth__error" role="alert">{error}</p>}
      {modal}
    </div>
  )
}

/* ---------- Instrucciones y ejemplos ---------- */

const REGLAS = [
  'Solo el socio, mirando de frente a la cámara.',
  'Cara completa y descubierta: sin gorra, lentes oscuros ni cubrebocas. Lentes de aumento sí, sin reflejo.',
  'Buena luz de frente. Sin contraluz (ventana o lámpara detrás) y sin flash.',
  'A unos 50 cm de la cámara, de preferencia con fondo liso.',
  'Foto nítida y sin filtros. JPG, PNG o WEBP; hasta 15 MB.',
]

type Ejemplo = 'bien' | 'lejos' | 'gorra' | 'lentes' | 'oscura' | 'lado' | 'varias'
const EJEMPLOS: { tipo: Ejemplo; texto: string }[] = [
  { tipo: 'lejos', texto: 'Muy lejos' },
  { tipo: 'lado', texto: 'De lado' },
  { tipo: 'gorra', texto: 'Con gorra' },
  { tipo: 'lentes', texto: 'Lentes oscuros' },
  { tipo: 'oscura', texto: 'Oscura' },
  { tipo: 'varias', texto: 'Varias personas' },
]

/** Persona dibujada (no es foto de nadie) para mostrar cómo sí y cómo no. */
function Persona({ x = 30, escala = 1, lado = false, gorra = false, lentes = false }: { x?: number; escala?: number; lado?: boolean; gorra?: boolean; lentes?: boolean }) {
  // De lado: rasgos corridos a un costado y una oreja visible del otro.
  const ojo = lado ? 8 : 0
  return (
    <g transform={`translate(${x} 42) scale(${escala}) translate(-30 -42)`}>
      <path d="M8 80c2-15 11-21 22-21s20 6 22 21z" fill="#3a3f4b" />
      <rect x="25" y="50" width="10" height="10" rx="3" fill="#d7a882" />
      {lado && <ellipse cx="19" cy="38" rx="3" ry="5" fill="#d7a882" />}
      <ellipse cx={30 + ojo * 0.4} cy="36" rx={lado ? 12.5 : 14} ry="17" fill="#e4b893" />
      <path d={`M${16 + ojo * 0.4} 32c0-12 6-17 14-17s14 5 14 17c-3-6-8-8-14-8s-11 2-14 8z`} fill="#2b2118" />
      {lentes ? (
        <g fill="#111">
          <rect x={20 + ojo} y="33" width="9" height="6" rx="2" />
          <rect x={31 + ojo} y="33" width="9" height="6" rx="2" />
          <path d={`M29 ${35} h2`} stroke="#111" strokeWidth="1.5" transform={`translate(${ojo} 0)`} />
        </g>
      ) : (
        <g fill="#2b2118">
          <circle cx={24.5 + ojo} cy="36" r="1.6" />
          <circle cx={35.5 + ojo} cy="36" r="1.6" />
        </g>
      )}
      <path d={lado ? `M${30 + ojo} 37l4 6h-4` : 'M30 38v5h-2'} stroke="#b9805c" strokeWidth="1.2" fill="none" />
      <path d={`M${26 + ojo} 47q4 3 8 0`} stroke="#9b4d3a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {gorra && (
        <g fill="#a3120d">
          <path d="M15 31c0-11 7-17 15-17s15 6 15 17z" />
          <rect x="12" y="29" width="30" height="4" rx="2" />
        </g>
      )}
    </g>
  )
}

function EjemploFoto({ tipo }: { tipo: Ejemplo }) {
  return (
    <svg viewBox="0 0 60 80" className="ejemplo__svg" role="img" aria-hidden="true">
      <rect width="60" height="80" fill={tipo === 'bien' ? '#d9e2ec' : '#cfd6de'} />
      {tipo === 'varias' ? (
        <>
          <Persona x={17} escala={0.62} />
          <Persona x={43} escala={0.62} />
        </>
      ) : (
        <Persona escala={tipo === 'lejos' ? 0.42 : 1} lado={tipo === 'lado'} gorra={tipo === 'gorra'} lentes={tipo === 'lentes'} />
      )}
      {tipo === 'oscura' && <rect width="60" height="80" fill="#000" opacity="0.68" />}
    </svg>
  )
}

function Instrucciones() {
  return (
    <div className="rostro-guia">
      <ul className="rostro-guia__reglas">
        {REGLAS.map((r) => <li key={r}>{r}</li>)}
      </ul>
      <div className="rostro-guia__ejemplos">
        <figure className="ejemplo ejemplo--bien">
          <EjemploFoto tipo="bien" />
          <figcaption><span aria-hidden="true">✓</span> Así sí</figcaption>
        </figure>
        <div className="ejemplo__malos">
          {EJEMPLOS.map((e) => (
            <figure key={e.tipo} className="ejemplo ejemplo--mal">
              <EjemploFoto tipo={e.tipo} />
              <figcaption><span aria-hidden="true">✗</span> {e.texto}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- Modal: cámara o archivo → revisión → enviar ---------- */

type Paso = { tipo: 'elegir' } | { tipo: 'revisando'; primeraVez: boolean } | { tipo: 'resultado'; analisis: Analisis; url: string | null }

function ModalFotoRostro({ nombre, modoInicial, busy, onCerrar, onEnviar }: { nombre: string; modoInicial: 'camara' | 'archivo'; busy: boolean; onCerrar: () => void; onEnviar: (foto: Blob) => void }) {
  const [modo, setModo] = useState(modoInicial)
  const [paso, setPaso] = useState<Paso>({ tipo: 'elegir' })
  const [confirmado, setConfirmado] = useState(false)
  const [arrastrando, setArrastrando] = useState(false)
  const [falloRevisor, setFalloRevisor] = useState(false)
  const listo = useRef(false)
  const archivo = useRef<HTMLInputElement>(null)

  // El revisor se prepara en cuanto se abre el modal (la primera vez descarga ~15 MB).
  useEffect(() => {
    cargarDetector().then(() => { listo.current = true }, () => setFalloRevisor(true))
  }, [])

  const url = paso.tipo === 'resultado' ? paso.url : null
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const revisar = async (fn: () => Promise<Analisis>) => {
    setConfirmado(false)
    setPaso({ tipo: 'revisando', primeraVez: !listo.current })
    try {
      const analisis = await fn()
      setPaso({ tipo: 'resultado', analisis, url: analisis.foto ? URL.createObjectURL(analisis.foto) : null })
    } catch {
      setFalloRevisor(true)
      setPaso({ tipo: 'elegir' })
    }
  }

  const elegirArchivo = (f: File | undefined) => {
    if (f) void revisar(() => analizarArchivo(f))
  }

  const otra = () => {
    setPaso({ tipo: 'elegir' })
    if (modo === 'archivo') archivo.current?.click()
  }

  return (
    <ModalEdicion titulo={nombre ? `Foto del rostro de ${nombre}` : 'Tu foto de rostro'} onCerrar={onCerrar}>
      <div className="rostro-modal">
        <Instrucciones />
        <div className="rostro-accion">
          {falloRevisor && (
            <p className="banner banner--bad" role="alert">
              No se pudo preparar el revisor de fotos. Revisa la conexión a internet y vuelve a abrir esta ventana.
            </p>
          )}

          {paso.tipo === 'elegir' && modo === 'camara' && (
            <>
              <VistaCamara onCaptura={(c) => revisar(() => analizar(c, c.width, c.height))} />
              <button type="button" className="btn btn--sm btn--glass glass" onClick={() => setModo('archivo')}>Mejor subir un archivo</button>
            </>
          )}

          {paso.tipo === 'elegir' && modo === 'archivo' && (
            <>
              <button
                type="button"
                className={`soltar ${arrastrando ? 'soltar--activo' : ''}`}
                onClick={() => archivo.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
                onDragLeave={() => setArrastrando(false)}
                onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegirArchivo(e.dataTransfer.files[0]) }}
              >
                <strong>Elegir foto</strong>
                <small>o arrástrala aquí · JPG, PNG o WEBP · hasta 15 MB</small>
              </button>
              <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { elegirArchivo(e.target.files?.[0]); e.target.value = '' }} />
              <button type="button" className="btn btn--sm btn--glass glass" onClick={() => setModo('camara')}>Mejor usar la cámara</button>
            </>
          )}

          {paso.tipo === 'revisando' && (
            <p className="field__hint" role="status" aria-live="polite">
              {paso.primeraVez ? 'Preparando el revisor de fotos (solo tarda la primera vez)…' : 'Revisando la foto…'}
            </p>
          )}

          {paso.tipo === 'resultado' && (
            <>
              {paso.url && <img className="camara__vista" src={paso.url} alt="Así quedará la foto para el checador" />}
              <ul className="revision" aria-label="Revisión de la foto">
                {paso.analisis.revisiones.map((r) => (
                  <li key={r.clave} className={r.ok ? 'revision--ok' : 'revision--mal'}>
                    <span aria-hidden="true">{r.ok ? '✓' : '✗'}</span> {r.texto}
                  </li>
                ))}
              </ul>
              {paso.analisis.valida ? (
                <label className="check">
                  <input type="checkbox" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} />
                  Confirmo que es {nombre}, sin gorra, lentes oscuros ni cubrebocas.
                </label>
              ) : (
                <p className="banner banner--bad" role="alert">Esta foto no sirve para el checador. Corrige lo marcado y toma otra.</p>
              )}
              <div className="edicion__botones">
                <button type="button" className="btn btn--red" disabled={busy || !paso.analisis.valida || !confirmado || !paso.analisis.foto} onClick={() => paso.analisis.foto && onEnviar(paso.analisis.foto)}>
                  {busy ? 'Enviando…' : 'Enviar al checador'}
                </button>
                <button type="button" className="btn btn--glass glass" disabled={busy} onClick={otra}>
                  {modo === 'camara' ? 'Tomar otra' : 'Elegir otra'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </ModalEdicion>
  )
}

/** Cámara de la computadora de recepción con guía para centrar la cara. */
function VistaCamara({ onCaptura }: { onCaptura: (cuadro: HTMLCanvasElement) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(() => (navigator.mediaDevices ? null : 'Este navegador no permite usar la cámara. Usa "Mejor subir un archivo".'))

  useEffect(() => {
    let stream: MediaStream | null = null
    let vivo = true
    const md = navigator.mediaDevices
    md
      ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      // Algunas cámaras rechazan esas preferencias: se reintenta con lo más básico.
      .catch((e: unknown) => (e instanceof DOMException && (e.name === 'OverconstrainedError' || e.name === 'NotReadableError') ? md.getUserMedia({ video: true, audio: false }) : Promise.reject(e)))
      .then((s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (video.current) video.current.srcObject = s
      })
      .catch((e: unknown) => {
        const n = e instanceof DOMException ? e.name : ''
        setError(
          n === 'NotAllowedError' || n === 'SecurityError'
            ? 'El navegador bloqueó la cámara. Da clic en el ícono junto a la dirección (arriba a la izquierda), permite "Cámara" y vuelve a intentar.'
            : n === 'NotReadableError' || n === 'AbortError'
              ? 'Otra aplicación está usando la cámara (Teams, Zoom, Meet, OBS…). Ciérrala y vuelve a intentar.'
              : n === 'NotFoundError' || n === 'OverconstrainedError'
                ? `El navegador no encontró ninguna cámara (${n}). Revisa la cámara elegida en chrome://settings/content/camera o sube un archivo.`
                : `No se pudo abrir la cámara${n ? ` (${n})` : ''}. Sube un archivo.`,
        )
      })
    return () => {
      vivo = false
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  if (error) return <p className="banner banner--bad" role="alert">{error}</p>
  return (
    <>
      <div className="camara__marco">
        <video ref={video} className="camara__vista camara__vista--espejo" autoPlay playsInline muted />
        <div className="camara__guia" aria-hidden="true" />
      </div>
      <button
        type="button"
        className="btn btn--red"
        onClick={() => {
          // Se copia el cuadro YA: al revisar, la cámara se cierra y el video deja de existir.
          const v = video.current
          if (!v?.videoWidth) return
          const c = document.createElement('canvas')
          c.width = v.videoWidth
          c.height = v.videoHeight
          c.getContext('2d')!.drawImage(v, 0, 0)
          onCaptura(c)
        }}
      >
        Tomar foto
      </button>
    </>
  )
}

/* ================= Checadores y bitácora de accesos (admin) ================= */

const METODO: Record<number, string> = { 0: 'Contraseña', 1: 'Huella', 2: 'Tarjeta', 3: 'Contraseña', 4: 'Tarjeta', 15: 'Rostro', 25: 'Palma' }
const VACIO = { sn: '', nombre: '', pinsProtegidos: '', ipPermitida: '' }
const MOTIVO_TEXTO: Record<MotivoApertura, string> = { visita: 'Visita', socio: 'Socio', proveedor: 'Proveedor', personal: 'Personal', emergencia: 'Emergencia', otro: 'Otro' }

export function ChecadoresTab({ sedeId }: { sedeId: string }) {
  const id = useId()
  const [lista, setLista] = useState<Checador[] | null>(null)
  const [creando, setCreando] = useState(false)
  const [nuevo, setNuevo] = useState(VACIO)
  const [editando, setEditando] = useState<Checador | null>(null)
  const [edicion, setEdicion] = useState({ nombre: '', pinsProtegidos: '', ipPermitida: '', activo: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  useEspejo(ok, error)

  const cargar = useCallback(() => {
    api.checadores(sedeId).then(setLista).catch(() => setLista([]))
  }, [sedeId])
  useEffect(() => {
    cargar()
    const t = setInterval(cargar, 15_000)
    return () => clearInterval(t)
  }, [cargar])

  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    setError(null)
    setOk(null)
    try {
      setOk(await fn())
      cargar()
    } catch (e) {
      setError(msg(e))
    } finally {
      setBusy(false)
    }
  }

  const registrar = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await api.registrarChecador({ sedeId, sn: nuevo.sn.trim(), nombre: nuevo.nombre, pinsProtegidos: nuevo.pinsProtegidos, ...(nuevo.ipPermitida ? { ipPermitida: nuevo.ipPermitida } : {}) })
      setNuevo(VACIO)
      setCreando(false)
      return 'Checador registrado. En el equipo apunta "Servidor en la nube" a este sistema.'
    })
  }

  const abrirEdicion = (c: Checador) => {
    setEditando(c)
    setEdicion({ nombre: c.nombre, pinsProtegidos: c.pinsProtegidos, ipPermitida: c.ipPermitida ?? '', activo: c.activo })
  }
  const original = editando ? { nombre: editando.nombre, pinsProtegidos: editando.pinsProtegidos, ipPermitida: editando.ipPermitida ?? '', activo: editando.activo } : edicion

  return (
    <div className="form" style={{ gap: 18 }}>
      <div className="card glass form">
        <div className="lista-head">
          <h2 className="h3">Checadores</h2>
          <BotonCrear texto="Checador" onClick={() => setCreando(true)} />
        </div>
        <p className="field__hint">
          El checador abre la puerta solo a socios con membresía vigente y foto de rostro tomada en recepción. El sistema borra del equipo a
          cualquier otro usuario, salvo los PINs protegidos (administradores del equipo).
        </p>
        {!lista ? (
          <p className="field__hint">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="field__hint">Esta sede no tiene checadores registrados.</p>
        ) : (
          <div className="lista">
            {lista.map((c) => (
              <div key={c.sn} className="fila">
                <div className="fila__main">
                  <strong>{c.nombre}</strong>
                  <small>SN {c.sn}{c.firmware ? ` · ${c.firmware}` : ''}{c.ip ? ` · IP ${c.ip}` : ''}</small>
                  <small>
                    {c.sociosSincronizados} socios cargados · {c.usuariosEquipo ?? '?'} usuarios en el equipo
                    {c.comandosPendientes ? ` · ${c.comandosPendientes} cambios en camino` : ''}
                    {c.erroresHoy ? ` · ${c.erroresHoy} errores hoy` : ''}
                  </small>
                </div>
                <span className={`tag ${!c.activo ? '' : c.enLinea ? 'tag--ok' : 'tag--bad'}`}>
                  {!c.activo ? 'Desactivado' : c.enLinea ? 'En línea' : c.ultimaConexion ? `Sin conexión desde ${horaMx(c.ultimaConexion)}` : 'Nunca se ha conectado'}
                </span>
                <button type="button" className="btn btn--glass btn--sm glass" onClick={() => abrirEdicion(c)}>Editar</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {creando && (
        <ModalEdicion titulo="Registrar checador" onCerrar={() => { setNuevo(VACIO); setCreando(false) }}>
          <form className="form" onSubmit={registrar}>
            <div className="field">
              <label htmlFor={`${id}-sn`}>Número de serie (SN)</label>
              <input id={`${id}-sn`} required value={nuevo.sn} onChange={(e) => setNuevo({ ...nuevo, sn: e.target.value })} placeholder="CP9L224860117" />
              <small className="field__hint">Está en la etiqueta del equipo o en Menú → Información del sistema.</small>
            </div>
            <div className="field">
              <label htmlFor={`${id}-n`}>Nombre</label>
              <input id={`${id}-n`} required value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Entrada principal" />
            </div>
            <div className="field">
              <label htmlFor={`${id}-p`}>PINs protegidos</label>
              <input id={`${id}-p`} inputMode="numeric" value={nuevo.pinsProtegidos} onChange={(e) => setNuevo({ ...nuevo, pinsProtegidos: e.target.value })} placeholder="4" />
              <small className="field__hint">Administradores del equipo, separados por coma. Todos los demás usuarios que no sean socios se borran.</small>
            </div>
            <div className="field">
              <label htmlFor={`${id}-ip`}>IP permitida (opcional)</label>
              <input id={`${id}-ip`} value={nuevo.ipPermitida} onChange={(e) => setNuevo({ ...nuevo, ipPermitida: e.target.value })} />
              <small className="field__hint">IP pública del internet del gym. Si se llena, el sistema ignora peticiones de cualquier otro lugar.</small>
            </div>
            <BotonesEdicion cambios={hayCambios(VACIO, nuevo)} busy={busy} onCancelar={() => { setNuevo(VACIO); setCreando(false) }} texto="Registrar" />
          </form>
        </ModalEdicion>
      )}

      {editando && (
        <ModalEdicion titulo={`Editar ${editando.nombre}`} onCerrar={() => setEditando(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              void run(async () => {
                await api.editarChecador(editando.sn, edicion)
                setEditando(null)
                return 'Checador actualizado.'
              })
            }}
          >
            <div className="field">
              <label htmlFor={`${id}-en`}>Nombre</label>
              <input id={`${id}-en`} required value={edicion.nombre} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-ep`}>PINs protegidos</label>
              <input id={`${id}-ep`} inputMode="numeric" value={edicion.pinsProtegidos} onChange={(e) => setEdicion({ ...edicion, pinsProtegidos: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-eip`}>IP permitida (opcional)</label>
              <input id={`${id}-eip`} value={edicion.ipPermitida} onChange={(e) => setEdicion({ ...edicion, ipPermitida: e.target.value })} />
            </div>
            <label className="check">
              <input type="checkbox" checked={edicion.activo} onChange={(e) => setEdicion({ ...edicion, activo: e.target.checked })} />
              Activo (si lo desactivas, el sistema deja de atender al equipo)
            </label>
            <BotonesEdicion cambios={hayCambios(original, edicion)} busy={busy} onCancelar={() => setEditando(null)} />
          </form>
        </ModalEdicion>
      )}
    </div>
  )
}

/* ================= Recepción: aviso de acceso y botón de puerta ================= */

const AVISO_MS = 5000
const CONSULTA_MS = 2000

const diasPara = (ymd: string) => {
  const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Mexico_City' }))
  hoy.setHours(12, 0, 0, 0)
  return Math.round((new Date(`${ymd}T12:00:00`).getTime() - hoy.getTime()) / 86_400_000)
}

/**
 * Cada vez que alguien pasa por el checador, recepción ve quién es y si está al corriente (5 s,
 * se puede cerrar antes). Pregunta al servidor cada 2 s mientras la pestaña está visible.
 */
export function AvisoAccesos({ sedeId }: { sedeId: string }) {
  const [cola, setCola] = useState<AccesoReciente[]>([])
  const ultimo = useRef<number | null>(null)

  useEffect(() => {
    let vivo = true
    let ocupado = false
    const consultar = async () => {
      if (ocupado || document.hidden) return
      ocupado = true
      try {
        const r = await api.accesosRecientes(sedeId, ultimo.current)
        if (!vivo) return
        ultimo.current = r.ultimo
        if (r.accesos.length) setCola((c) => [...c, ...r.accesos])
      } catch {
        /* sin red: se reintenta en la siguiente vuelta */
      } finally {
        ocupado = false
      }
    }
    void consultar()
    const t = setInterval(() => void consultar(), CONSULTA_MS)
    return () => {
      vivo = false
      clearInterval(t)
    }
  }, [sedeId])

  const actual = cola[0]
  const cerrar = useCallback(() => setCola((c) => c.slice(1)), [])
  if (!actual) return null
  return createPortal(<TarjetaAcceso key={actual.id} acceso={actual} pendientes={cola.length - 1} onCerrar={cerrar} />, document.body)
}

function TarjetaAcceso({ acceso: a, pendientes, onCerrar }: { acceso: AccesoReciente; pendientes: number; onCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    const t = setTimeout(onCerrar, AVISO_MS)
    return () => clearTimeout(t)
  }, [onCerrar])

  const dias = a.membresia ? diasPara(a.membresia.fin) : null
  const estado =
    a.repetidoHaceSeg !== null
      ? { cls: 'warn', titulo: 'Pasó otra vez', detalle: `Hace ${a.repetidoHaceSeg} s ya había pasado: no cuenta como otra entrada` }
      : a.tipo === 'ajeno'
      ? { cls: 'bad', titulo: 'No es socio del sistema', detalle: `PIN ${a.pin} dado de alta directo en la tablet` }
      : a.tipo === 'admin_equipo'
        ? { cls: 'info', titulo: 'Administrador del equipo', detalle: `PIN ${a.pin}` }
        : a.membresia
          ? {
              cls: dias !== null && dias <= 3 ? 'warn' : 'ok',
              titulo: 'Al corriente',
              detalle: `${a.membresia.plan} · vence ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `el ${fechaLarga(a.membresia.fin)}`}`,
            }
          : { cls: 'bad', titulo: 'Sin plan vigente', detalle: 'Entró sin membresía: pásalo a recepción' }
  const nombre = a.perfil?.nombre ?? (a.tipo === 'admin_equipo' ? 'Administrador' : 'Desconocido')

  return (
    <dialog
      ref={ref}
      className={`modal glass acceso acceso--${estado.cls}`}
      aria-labelledby={`acceso-${a.id}`}
      onCancel={(e) => { e.preventDefault(); onCerrar() }}
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div className="acceso__cuerpo">
        <button type="button" className="aviso__cerrar acceso__cerrar" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        <div className="acceso__foto">
          {a.perfil?.foto ? <img src={a.perfil.foto} alt="" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{nombre[0]?.toUpperCase()}</span>}
        </div>
        <div className="acceso__info">
          <small>{a.checador} · {new Date(a.hora).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Mexico_City' })}</small>
          <h2 id={`acceso-${a.id}`}>{nombre}</h2>
          <p className="acceso__estado">{estado.titulo}</p>
          <p className="acceso__detalle">{estado.detalle}</p>
          {a.tipo === 'socio' && a.repetidoHaceSeg === null && (
            <p className="acceso__detalle">{a.entradaDelDia === 1 ? 'Primera entrada de hoy' : `Entrada ${a.entradaDelDia} de hoy (salió y volvió)`}</p>
          )}
          {pendientes > 0 && <small>+{pendientes} más en espera</small>}
        </div>
        <div className="acceso__tiempo" style={{ animationDuration: `${AVISO_MS}ms` }} aria-hidden="true" />
      </div>
    </dialog>
  )
}

const MOTIVOS: { id: Exclude<MotivoApertura, 'visita' | 'socio'>; texto: string; pide: string }[] = [
  { id: 'proveedor', texto: 'Proveedor o repartidor', pide: '¿Quién es? (empresa y nombre)' },
  { id: 'personal', texto: 'Personal del gym (coach, limpieza…)', pide: '¿Quién es?' },
  { id: 'emergencia', texto: 'Emergencia', pide: '¿Qué pasó?' },
  { id: 'otro', texto: 'Otro motivo', pide: 'Explica por qué' },
]

/**
 * Botón flotante para abrir la puerta desde recepción. Las visitas cobradas aparecen como botones
 * de un solo uso; abrir sin pase pide motivo, tiene tiempo de espera y lo raro se marca para el admin.
 * A un socio se le abre desde su ficha.
 */
export function BotonPuerta({ sedeId }: { sedeId: string }) {
  const id = useId()
  const [datos, setDatos] = useState<PuertaRecepcion | null>(null)
  const [modal, setModal] = useState(false)
  const [abriendo, setAbriendo] = useState<number | 'manual' | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())
  // Sin motivo elegido de inicio: recepción tiene que escoger uno a propósito.
  const [motivo, setMotivo] = useState<(typeof MOTIVOS)[number]['id'] | null>(null)
  const [detalle, setDetalle] = useState('')
  const [pin, setPin] = useState('')
  const [sn, setSn] = useState('')

  const cargar = useCallback(() => {
    api.puertaRecepcion(sedeId).then((d) => {
      setDatos(d)
      setAhora(Date.now())
    }).catch(() => setDatos(null))
  }, [sedeId])
  useEffect(() => {
    cargar()
    const t = setInterval(cargar, 10_000)
    window.addEventListener('puerta:actualizar', cargar)
    return () => {
      clearInterval(t)
      window.removeEventListener('puerta:actualizar', cargar)
    }
  }, [cargar])

  // Cuenta regresiva del tiempo de espera entre aperturas.
  const espera = datos?.esperaHasta ? Math.ceil((new Date(datos.esperaHasta).getTime() - ahora) / 1000) : 0
  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setAhora(Date.now()), 1000)
    return () => clearTimeout(t)
  }, [espera, ahora])

  if (!datos?.checadores.length) return null
  const enLinea = datos.checadores.filter((c) => c.enLinea)
  const checador = datos.checadores.length > 1 ? sn || enLinea[0]?.sn : undefined
  const ocupado = abriendo !== null || espera > 0
  const pide = MOTIVOS.find((m) => m.id === motivo)?.pide ?? 'Primero elige el motivo'
  const pinOk = !datos?.pidePin || /^\d{4,6}$/.test(pin)
  const completo = motivo !== null && detalle.trim().length >= 3 && pinOk

  const abrirVisita = async (paseId: number) => {
    setAbriendo(paseId)
    await abrirYEsperar(sedeId, { motivo: 'visita', paseId, ...(checador ? { sn: checador } : {}) })
    setAbriendo(null)
  }

  const abrirManual = async (e: FormEvent) => {
    e.preventDefault()
    if (!motivo || !completo) return
    setAbriendo('manual')
    const ok = await abrirYEsperar(sedeId, { motivo, detalle: detalle.trim(), ...(datos?.pidePin ? { pin } : {}), ...(checador ? { sn: checador } : {}) })
    setAbriendo(null)
    setPin('') // el PIN nunca se queda escrito
    if (ok) {
      setModal(false)
      setMotivo(null)
      setDetalle('')
    }
  }

  return createPortal(
    <>
      <div className="puerta">
        {datos.pases.map((p) => (
          <button key={p.id} type="button" className="btn btn--glass glass puerta__pase" disabled={ocupado} onClick={() => void abrirVisita(p.id)}>
            {abriendo === p.id ? 'Abriendo…' : `Abrir a visita: ${p.nombre}`}
          </button>
        ))}
        <button type="button" className="btn btn--red puerta__btn" disabled={ocupado} onClick={() => setModal(true)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 21h18M6 21V4a1 1 0 0 1 1-1h7v18M14 3l4 1.5V21" />
            <circle cx="11" cy="12" r="0.8" fill="currentColor" />
          </svg>
          <span>{abriendo !== null ? 'Abriendo…' : espera > 0 ? `Espera ${espera} s` : 'Abrir puerta'}</span>
        </button>
      </div>
      {modal && (
        <ModalEdicion titulo="Abrir la puerta" onCerrar={() => { setModal(false); setPin('') }}>
          <form className="form" onSubmit={abrirManual}>
            <p className="field__hint">
              Queda registrado con tu turno y el motivo. A un socio ábrele desde su ficha; a una visita, con su botón después de cobrarla.
            </p>
            <fieldset className="field">
              <legend className="field__label">Motivo</legend>
              {MOTIVOS.map((m) => (
                <label key={m.id} className="check">
                  <input type="radio" name={`${id}-m`} checked={motivo === m.id} onChange={() => setMotivo(m.id)} />
                  {m.texto}
                </label>
              ))}
            </fieldset>
            <div className="field">
              <label htmlFor={`${id}-d`}>{pide}</label>
              <input id={`${id}-d`} required minLength={3} maxLength={200} disabled={!motivo} value={detalle} onChange={(e) => setDetalle(e.target.value)} />
            </div>
            {datos.pidePin && <CampoPin id={`${id}-pin`} responsable={datos.responsable} valor={pin} onCambio={setPin} />}
            {datos.checadores.length > 1 && (
              <div className="field">
                <label htmlFor={`${id}-c`}>Puerta</label>
                <select id={`${id}-c`} className="select" value={checador} onChange={(e) => setSn(e.target.value)}>
                  {datos.checadores.map((c) => <option key={c.sn} value={c.sn} disabled={!c.enLinea}>{c.nombre}{c.enLinea ? '' : ' (desconectado)'}</option>)}
                </select>
              </div>
            )}
            <button type="submit" className="btn btn--red" disabled={ocupado || !enLinea.length || !completo}>
              {abriendo === 'manual' ? 'Abriendo…' : espera > 0 ? `Espera ${espera} s` : !enLinea.length ? 'Checador desconectado' : !motivo ? 'Elige el motivo' : detalle.trim().length < 3 ? 'Escribe el motivo' : !pinOk ? 'Escribe tu PIN' : 'Abrir'}
            </button>
          </form>
        </ModalEdicion>
      )}
    </>,
    document.body,
  )
}

function CampoPin({ id, responsable, valor, onCambio }: { id: string; responsable: string | null; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>PIN de {responsable ?? 'quien tiene el turno'}</label>
      <input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="\d{4,6}"
        maxLength={6}
        required
        value={valor}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, ''))}
      />
      <small className="field__hint">Cada apertura queda a tu nombre. Un PIN equivocado queda en la bitácora.</small>
    </div>
  )
}

/** En la ficha del socio: abrirle la puerta cuando el checador no lo reconoce (queda registrado). */
export function AbrirASocio({ sedeId, perfilId, nombre }: { sedeId: string; perfilId: string; nombre: string }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [datos, setDatos] = useState<PuertaRecepcion | null>(null)
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)

  const abrirModal = () => {
    setAbierto(true)
    api.puertaRecepcion(sedeId).then(setDatos).catch(() => setDatos(null))
  }
  const cerrar = () => {
    setAbierto(false)
    setPin('')
  }
  const listo = datos !== null && (!datos.pidePin || /^\d{4,6}$/.test(pin))

  return (
    <>
      <button type="button" className="btn btn--glass glass" onClick={abrirModal}>Abrirle la puerta</button>
      {abierto && (
        <ModalEdicion titulo={`Abrirle la puerta a ${nombre}`} onCerrar={cerrar}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!listo) return
              setBusy(true)
              const ok = await abrirYEsperar(sedeId, { motivo: 'socio', perfilId, ...(datos.pidePin ? { pin } : {}) })
              setBusy(false)
              setPin('')
              if (ok) cerrar()
            }}
          >
            <p className="field__hint">Solo si el checador no lo reconoce. Queda registrado con tu turno; si tiene su cara cargada, el admin lo verá marcado.</p>
            {datos?.pidePin && <CampoPin id={`${id}-pin`} responsable={datos.responsable} valor={pin} onCambio={setPin} />}
            <button type="submit" className="btn btn--red" disabled={busy || !listo}>
              {busy ? 'Abriendo…' : !datos ? 'Cargando…' : !listo ? 'Escribe tu PIN' : 'Abrir'}
            </button>
          </form>
        </ModalEdicion>
      )}
    </>
  )
}

/* ================= Bitácoras del checador (se abren en modal desde "Bitácoras") ================= */

/** Accesos por el checador (cara), con repetidas y número de entrada del día. */
export function BitacoraAccesos({ sedeId }: { sedeId: string }) {
  const [accesos, setAccesos] = useState<AccesoChecador[] | null>(null)
  const [verAccesos, masAccesos] = useVerMas(accesos ?? [], 25)
  useEffect(() => {
    const cargar = () => api.accesos(sedeId).then(setAccesos).catch(() => setAccesos([]))
    void cargar()
    const t = setInterval(cargar, 15_000)
    return () => clearInterval(t)
  }, [sedeId])
  return (
    <div className="form">
      <p className="field__hint">Cada vez que alguien abre con el checador. La asistencia y la racha cuentan solo la primera entrada del día.</p>
      {!accesos ? (
        <p className="field__hint">Cargando…</p>
      ) : accesos.length === 0 ? (
        <p className="field__hint">Sin accesos todavía.</p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="tabla">
              <thead>
                <tr><th>Hora</th><th>Persona</th><th>Método</th><th>Entrada</th><th>Asistencia</th></tr>
              </thead>
              <tbody>
                {verAccesos.map((a) => (
                  <tr key={a.id}>
                    <td>{horaMx(a.hora)}</td>
                    <td>
                      {a.nombre ?? `PIN ${a.pin}`}
                      {a.alerta === 'ajeno' && <> <span className="tag tag--bad">No es socio del sistema</span></>}
                      {a.alerta === 'sin_membresia' && <> <span className="tag tag--bad">Entró sin membresía vigente</span></>}
                      {!a.perfilId && !a.alerta && <> <span className="tag">Administrador del equipo</span></>}
                    </td>
                    <td>{a.verificacion !== null ? METODO[a.verificacion] ?? `Tipo ${a.verificacion}` : '—'}</td>
                    <td>{a.repetido ? <small>Repetida (&lt; 2 min)</small> : a.entradaDelDia ? `${a.entradaDelDia}ª del día` : '—'}</td>
                    <td>{a.contado ? <span className="tag tag--ok">Contó</span> : a.perfilId && !a.alerta ? <small>Ya había entrado hoy</small> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {masAccesos}
        </>
      )}
    </div>
  )
}

/** Aperturas de puerta desde recepción: sospechosas en rojo, emergencias en amarillo. */
export function BitacoraAperturas({ sedeId }: { sedeId: string }) {
  const [aperturas, setAperturas] = useState<AperturaPuerta[] | null>(null)
  const [verAperturas, masAperturas] = useVerMas(aperturas ?? [], 25)
  useEffect(() => {
    const cargar = () => api.aperturas(sedeId).then(setAperturas).catch(() => setAperturas([]))
    void cargar()
    const t = setInterval(cargar, 15_000)
    return () => clearInterval(t)
  }, [sedeId])
  return (
    <div className="form">
      <p className="field__hint">Cada vez que alguien abre con el botón del sistema. En rojo, las que parecen raras; en amarillo, las emergencias (revísalas una por una).</p>
      {!aperturas ? (
        <p className="field__hint">Cargando…</p>
      ) : aperturas.length === 0 ? (
        <p className="field__hint">Nadie ha abierto la puerta desde el sistema.</p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="tabla">
              <thead>
                <tr><th>Hora</th><th>Quién</th><th>Motivo</th><th>Resultado</th></tr>
              </thead>
              <tbody>
                {verAperturas.map((a) => (
                  <tr key={a.id} className={a.sospechosa ? 'fila--alerta' : a.motivo === 'emergencia' ? 'fila--emergencia' : undefined}>
                    <td>{horaMx(a.hora)}</td>
                    <td>{a.recepcionista ?? a.cuenta ?? '—'}{a.recepcionista && a.cuenta ? <small> · cuenta {a.cuenta}</small> : null}</td>
                    <td>
                      {MOTIVO_TEXTO[a.motivo]}{a.para ? `: ${a.para}` : ''}{a.detalle ? ` (${a.detalle})` : ''}
                      {a.razones && <div className="alerta-razones">{a.razones}</div>}
                    </td>
                    <td>{a.resultado === 'ok' ? <span className="tag tag--ok">Abrió</span> : a.resultado === 'error' ? <span className="tag tag--bad">No abrió</span> : <small>En camino…</small>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {masAperturas}
        </>
      )}
    </div>
  )
}
