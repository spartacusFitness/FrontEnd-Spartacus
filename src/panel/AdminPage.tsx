import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, type Yo } from '../auth/api'
import { BitacoraAccesos, BitacoraAperturas, ChecadoresTab } from './Checador'
import { RetosAdmin } from './Comunidad'
import { MuroAdmin } from './Muro'
import { DashboardTab } from './DashboardTab'
import { BotonesEdicion, ModalEdicion, Pestanas, hayCambios, useEspejo, useVerMas, BotonCrear } from './Navegacion'
import { PanelLayout, sedesDe, tiene } from './PanelLayout'
import { ProductosTab, PromocionesTab } from './TiendaAdmin'
import { aCentavos, api, fechaLarga, horaMx, pesos, type Coach, type DiaCerrado, type EntradaBitacora, type Plan, type Recepcionista, type Sede } from './api'

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Inténtalo de nuevo.')

/** Botón/acción con estado de carga y mensaje de error/éxito. */
function useAccion() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true)
    setError(null)
    setOk(null)
    try {
      const m = await fn()
      if (m) setOk(m)
    } catch (e) {
      setError(msg(e))
    } finally {
      setBusy(false)
    }
  }
  useEspejo(ok, error)
  const avisos: ReactNode = null
  return { busy, run, avisos }
}

export default function AdminPage() {
  return (
    <PanelLayout titulo="Administración" permitido={(yo) => tiene(yo, 'admin', 'encargado')}>
      {(yo) => <Admin yo={yo} />}
    </PanelLayout>
  )
}

type Tab = 'dashboard' | 'sede' | 'planes' | 'productos' | 'promociones' | 'retos' | 'muro' | 'recepcion' | 'coaches' | 'checador' | 'bitacora'

function Admin({ yo }: { yo: Yo }) {
  const [sedes, setSedes] = useState<Sede[]>([])
  const [sedeId, setSedeId] = useState<string>('')
  const [tab, setTab] = useState<Tab>('dashboard')
  const [error, setError] = useState<string | null>(null)
  const permitidas = sedesDe(yo, 'admin', 'encargado')

  const recargar = useCallback(() => {
    api
      .sedes()
      .then((s) => {
        const mias = permitidas === null ? s : s.filter((x) => permitidas.includes(x.id))
        setSedes(mias)
        setSedeId((actual) => actual || mias[0]?.id || '')
      })
      .catch((e) => setError(msg(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(recargar, [recargar])

  const sede = sedes.find((s) => s.id === sedeId)

  return (
    <>
      <div className="panel-head">
        <div>
          <h1>Administración</h1>
          <p>{permitidas === null ? 'Administrador: todas las sedes' : 'Encargado de sede'}</p>
        </div>
        {sedes.length > 1 && tab !== 'dashboard' && (
          <label className="field" style={{ minWidth: 240 }}>
            <span className="field__label">Sede</span>
            <select className="select" value={sedeId} onChange={(e) => setSedeId(e.target.value)}>
              {sedes.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}{s.activa === false ? ' (inactiva)' : ''}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && <p className="auth__error" role="alert">{error}</p>}

      <Pestanas<Tab>
        etiqueta="Secciones de administración"
        valor={tab}
        onCambio={setTab}
        items={[
          { id: 'dashboard', texto: 'Dashboard', icono: 'dashboard', principal: true },
          { id: 'sede', texto: 'Sede y calendario', icono: 'sede' },
          { id: 'planes', texto: 'Planes', icono: 'planes', principal: true },
          { id: 'productos', texto: 'Productos', icono: 'productos', principal: true },
          { id: 'promociones', texto: 'Promociones', icono: 'promociones', principal: true },
          { id: 'retos', texto: 'Retos', icono: 'retos' },
          { id: 'muro', texto: 'Muro', icono: 'mensajes' },
          { id: 'recepcion', texto: 'Recepción', icono: 'recepcion' },
          { id: 'coaches', texto: 'Coaches', icono: 'coaches' },
          { id: 'checador', texto: 'Checador', icono: 'checador' },
          { id: 'bitacora', texto: 'Bitácoras', icono: 'bitacora' },
        ]}
      />

      {tab === 'dashboard' && sedes.length > 0 && <DashboardTab sedes={sedes} todas={permitidas === null} />}
      {sede && tab === 'productos' && <ProductosTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'promociones' && <PromocionesTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'retos' && <RetosAdmin key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'muro' && <MuroAdmin key={sede.id} sedeId={sede.id} sede={sede.nombre} />}
      {tab === 'sede' && permitidas === null && <NuevaSede onCreada={(nueva) => { setSedeId(nueva); recargar() }} />}
      {sede && tab === 'sede' && <SedeTab key={sede.id} sede={sede} onGuardada={recargar} esAdmin={permitidas === null} />}
      {sede && tab === 'planes' && <PlanesTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'recepcion' && <RecepcionTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'coaches' && <CoachesTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'checador' && <ChecadoresTab key={sede.id} sedeId={sede.id} />}
      {sede && tab === 'bitacora' && <BitacorasTab key={sede.id} sedeId={sede.id} />}
    </>
  )
}

/* ---------------- Sede y calendario ---------------- */

/** "san felipe" → "san-felipe" (identificador que pide el servidor). */
export const slugSede = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
/** Acepta "21.12, -101.68" (clic derecho en Google Maps) o un enlace con "@21.12,-101.68". */
export function leerCoordenadas(t: string): { lat: number; lng: number } | null {
  const m = t.match(/(-?d{1,2}(?:.d+)?)s*,s*(-?d{1,3}(?:.d+)?)/)
  if (!m) return null
  const lat = Number(m[1]), lng = Number(m[2])
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

const SEDE_VACIA = { nombre: '', ciudad: '', direccion: '', coords: '', mapsUrl: '' }

function NuevaSede({ onCreada }: { onCreada: (id: string) => void }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [f, setF] = useState(SEDE_VACIA)
  const crear = useAccion()
  const cerrar = () => { setF(SEDE_VACIA); setAbierto(false) }
  const clave = slugSede(f.nombre)
  const pos = leerCoordenadas(f.coords)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    crear.run(async () => {
      if (!pos) throw new ApiError('Pega las coordenadas de la sede (ej. 21.1619, -100.9341).', 400)
      await api.crearSede({ id: clave, nombre: f.nombre, ciudad: f.ciudad, direccion: f.direccion, ...pos, ...(f.mapsUrl ? { mapsUrl: f.mapsUrl } : {}) })
      cerrar()
      onCreada(clave)
      return `Sede ${f.nombre} creada. Ahora agrega sus planes, recepcionistas y coaches.`
    })
  }
  return (
    <>
      <div className="lista-head">
        <p className="field__hint">Solo el administrador puede dar de alta sedes.</p>
        <BotonCrear texto="Nueva sede" flotante={false} onClick={() => setAbierto(true)} />
      </div>
      {abierto && (
        <ModalEdicion titulo="Nueva sede" onCerrar={cerrar}>
          <form className="form" onSubmit={submit}>
            <div className="form-row">
              <div className="field">
                <label htmlFor={`${id}-n`}>Nombre</label>
                <input id={`${id}-n`} required minLength={2} maxLength={60} placeholder="San Miguel" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} aria-describedby={`${id}-n-h`} />
                <p id={`${id}-n-h`} className="field__hint">{clave ? <>Identificador: <strong>{clave}</strong> (no se puede cambiar después)</> : 'Así la verán los socios.'}</p>
              </div>
              <div className="field">
                <label htmlFor={`${id}-c`}>Ciudad</label>
                <input id={`${id}-c`} required minLength={2} maxLength={80} value={f.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${id}-d`}>Dirección</label>
              <input id={`${id}-d`} required minLength={5} maxLength={200} value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-g`}>Coordenadas</label>
              <input id={`${id}-g`} required inputMode="decimal" placeholder="21.1619, -100.9341" value={f.coords} onChange={(e) => setF({ ...f, coords: e.target.value })} aria-describedby={`${id}-g-h`} aria-invalid={f.coords !== '' && !pos} />
              <p id={`${id}-g-h`} className="field__hint">{f.coords && !pos ? 'No se reconocen. Deben verse como 21.1619, -100.9341.' : 'En Google Maps haz clic derecho sobre el gym y toca las coordenadas para copiarlas. Sirven para mostrar la sede más cercana al socio.'}</p>
            </div>
            <div className="field">
              <label htmlFor={`${id}-m`}>Enlace de Google Maps (opcional)</label>
              <input id={`${id}-m`} type="url" value={f.mapsUrl} onChange={(e) => setF({ ...f, mapsUrl: e.target.value })} />
            </div>
            {crear.avisos}
            <BotonesEdicion cambios={hayCambios(SEDE_VACIA, f)} busy={crear.busy} onCancelar={cerrar} texto="Crear sede" />
          </form>
        </ModalEdicion>
      )}
    </>
  )
}

function SedeTab({ sede, onGuardada, esAdmin }: { sede: Sede; onGuardada: () => void; esAdmin: boolean }) {
  const id = useId()
  const [f, setF] = useState({
    nombre: sede.nombre,
    ciudad: sede.ciudad,
    direccion: sede.direccion,
    mapsUrl: sede.mapsUrl ?? '',
    antipassbackMin: String(sede.antipassbackMin ?? 5),
    dias: new Set((sede.diasSinServicio ?? '').split(',').filter(Boolean).map(Number)),
    activa: sede.activa !== false,
  })
  const guardar = useAccion()
  // Edición en modal: se compara contra lo guardado (los días como lista ordenada).
  const [abierto, setAbierto] = useState(false)
  const [orig, setOrig] = useState(f)
  const comparable = (x: typeof f) => ({ ...x, dias: [...x.dias].sort() })
  const cerrar = () => { setF(orig); setAbierto(false) }
  const [dias, setDias] = useState<DiaCerrado[]>([])
  const [nuevo, setNuevo] = useState({ fecha: '', motivo: '' })
  const [creandoDia, setCreandoDia] = useState(false)
  const cerrarDia = () => { setNuevo({ fecha: '', motivo: '' }); setCreandoDia(false) }
  const cal = useAccion()

  const cargarDias = useCallback(() => {
    api.diasCerrados(sede.id).then(setDias).catch(() => {})
  }, [sede.id])
  useEffect(cargarDias, [cargarDias])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    guardar.run(async () => {
      await api.editarSede(sede.id, {
        nombre: f.nombre,
        ciudad: f.ciudad,
        direccion: f.direccion,
        ...(f.mapsUrl ? { mapsUrl: f.mapsUrl } : {}),
        antipassbackMin: Number(f.antipassbackMin),
        diasSinServicio: [...f.dias],
        ...(esAdmin ? { activa: f.activa } : {}),
      })
      setOrig(f)
      setAbierto(false)
      onGuardada()
      return 'Sede guardada.'
    })
  }

  return (
    <div className="grid-2">
      {!abierto && (
        <div className="card glass form">
          <h2 className="h3">Datos de la sede</h2>
          <dl className="dato-lista">
            <div><dt>Nombre</dt><dd>{orig.nombre}</dd></div>
            <div><dt>Ciudad</dt><dd>{orig.ciudad}</dd></div>
            <div><dt>Dirección</dt><dd>{orig.direccion}</dd></div>
            <div><dt>Anti-passback</dt><dd>{orig.antipassbackMin} min</dd></div>
            <div><dt>Sin servicio</dt><dd>{[...orig.dias].sort().map((i) => DIAS[i]).join(', ') || 'Abre todos los días'}</dd></div>
            <div><dt>Estado</dt><dd>{orig.activa ? 'Activa' : 'Inactiva'}</dd></div>
          </dl>
          <button type="button" className="btn btn--red" onClick={() => setAbierto(true)}>Editar datos</button>
        </div>
      )}
      {abierto && (
      <ModalEdicion titulo={`Editar ${orig.nombre}`} onCerrar={cerrar}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <div className="field">
            <label htmlFor={`${id}-n`}>Nombre</label>
            <input id={`${id}-n`} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor={`${id}-c`}>Ciudad</label>
            <input id={`${id}-c`} value={f.ciudad} onChange={(e) => setF({ ...f, ciudad: e.target.value })} required />
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-d`}>Dirección</label>
          <input id={`${id}-d`} value={f.direccion} onChange={(e) => setF({ ...f, direccion: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor={`${id}-m`}>Enlace de Google Maps</label>
          <input id={`${id}-m`} type="url" value={f.mapsUrl} onChange={(e) => setF({ ...f, mapsUrl: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-a`}>Anti-passback (minutos)</label>
          <input id={`${id}-a`} type="number" min={0} max={240} value={f.antipassbackMin} onChange={(e) => setF({ ...f, antipassbackMin: e.target.value })} aria-describedby={`${id}-a-h`} />
          <p id={`${id}-a-h`} className="field__hint">Tiempo en que el mismo socio no puede volver a entrar.</p>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend className="field__label">Días de la semana sin servicio</legend>
          <div className="dias">
            {DIAS.map((d, i) => (
              <label key={d} className="dia">
                <input
                  type="checkbox"
                  checked={f.dias.has(i)}
                  onChange={(e) => {
                    const next = new Set(f.dias)
                    if (e.target.checked) next.add(i)
                    else next.delete(i)
                    setF({ ...f, dias: next })
                  }}
                />
                {d}
              </label>
            ))}
          </div>
        </fieldset>
        {esAdmin && (
          <label className="check">
            <input type="checkbox" checked={f.activa} onChange={(e) => setF({ ...f, activa: e.target.checked })} />
            Sede activa
          </label>
        )}
        {guardar.avisos}
        <BotonesEdicion cambios={hayCambios(comparable(orig), comparable(f))} busy={guardar.busy} onCancelar={cerrar} />
      </form>
      </ModalEdicion>
      )}

      <div className="card glass form">
        <div className="lista-head">
          <h2 className="h3">Días cerrados</h2>
          <BotonCrear texto="Día cerrado" onClick={() => setCreandoDia(true)} />
        </div>
        <p className="field__hint">Festivos y cierres. Si una membresía vence en uno de estos días, se recorre al siguiente día abierto.</p>
        {creandoDia && (
        <ModalEdicion titulo="Nuevo día cerrado" onCerrar={cerrarDia}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            cal.run(async () => {
              await api.agregarDia(sede.id, nuevo.fecha, nuevo.motivo)
              setNuevo({ fecha: '', motivo: '' })
              setCreandoDia(false)
              cargarDias()
              return 'Día cerrado agregado.'
            })
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-f`}>Fecha</label>
            <input id={`${id}-f`} type="date" required value={nuevo.fecha} onChange={(e) => setNuevo({ ...nuevo, fecha: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-mo`}>Motivo</label>
            <input id={`${id}-mo`} required placeholder="Navidad" value={nuevo.motivo} onChange={(e) => setNuevo({ ...nuevo, motivo: e.target.value })} />
          </div>
          <BotonesEdicion cambios={hayCambios({ fecha: '', motivo: '' }, nuevo)} busy={cal.busy} onCancelar={cerrarDia} texto="Agregar día" />
        </form>
        </ModalEdicion>
        )}
        {cal.avisos}
        <div className="lista">
          {dias.length === 0 && <p className="field__hint">Sin días cerrados.</p>}
          {dias.map((d) => (
            <div key={d.id} className="fila">
              <div className="fila__main">
                <strong>{fechaLarga(d.fecha)}</strong>
                <small>{d.motivo}</small>
              </div>
              <button type="button" className="btn btn--glass btn--sm glass" onClick={() => cal.run(async () => { await api.quitarDia(sede.id, d.id); cargarDias() })}>
                Quitar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Planes ---------------- */

const PLAN_VACIO = { nombre: '', tipo: 'mes' as Plan['tipo'], duracionDias: '30', precio: '', descripcion: '', pagoEnLinea: true, requiereValidacion: false, renovableEnLinea: true }

function PlanesTab({ sedeId }: { sedeId: string }) {
  const id = useId()
  const [planes, setPlanes] = useState<Plan[]>([])
  const [editando, setEditando] = useState<number | null>(null)
  const [f, setF] = useState(PLAN_VACIO)
  const [orig, setOrig] = useState(PLAN_VACIO)
  const [creando, setCreando] = useState(false)
  const acc = useAccion()
  const cancelar = () => { setEditando(null); setCreando(false); setF(PLAN_VACIO) }
  const nuevoPlan = () => { setEditando(null); setF(PLAN_VACIO); setOrig(PLAN_VACIO); setCreando(true) }

  const cargar = useCallback(() => {
    api.planes(sedeId, true).then(setPlanes).catch(() => {})
  }, [sedeId])
  useEffect(cargar, [cargar])

  const editar = (p: Plan) => {
    const datos = {
      nombre: p.nombre,
      tipo: p.tipo,
      duracionDias: String(p.duracionDias),
      precio: String(p.precio / 100),
      descripcion: p.descripcion ?? '',
      pagoEnLinea: p.pagoEnLinea,
      requiereValidacion: p.requiereValidacion,
      renovableEnLinea: p.renovableEnLinea,
    }
    setEditando(p.id)
    setF(datos)
    setOrig(datos)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    acc.run(async () => {
      const data = {
        nombre: f.nombre,
        tipo: f.tipo,
        duracionDias: Number(f.duracionDias),
        precio: aCentavos(f.precio),
        ...(f.descripcion ? { descripcion: f.descripcion } : {}),
        pagoEnLinea: f.pagoEnLinea,
        requiereValidacion: f.requiereValidacion,
        renovableEnLinea: f.renovableEnLinea,
      }
      if (editando) await api.editarPlan(sedeId, editando, data)
      else await api.crearPlan(sedeId, data)
      setEditando(null)
      setCreando(false)
      setF(PLAN_VACIO)
      cargar()
      return editando ? 'Plan actualizado.' : 'Plan creado.'
    })
  }

  return (
    <div className="form">
      <div className="card glass">
        <div className="lista-head">
          <h2 className="h3">Planes de la sede</h2>
          <BotonCrear texto="Nuevo plan" onClick={nuevoPlan} />
        </div>
        <div className="lista">
          {planes.length === 0 && <p className="field__hint">Aún no hay planes. Crea el primero.</p>}
          {planes.map((p) => (
            <div key={p.id} className={`fila ${p.activo ? '' : 'fila--off'}`}>
              <div className="fila__main">
                <strong>{p.nombre} · {pesos(p.precio)}</strong>
                <small>
                  {p.duracionDias} {p.duracionDias === 1 ? 'día' : 'días'}
                  {p.requiereValidacion ? ' · requiere credencial' : ''}
                  {p.pagoEnLinea ? ' · se contrata en línea' : ' · solo en recepción'}
                </small>
              </div>
              <div className="fila__acc">
                <button type="button" className="btn btn--glass btn--sm glass" onClick={() => editar(p)}>Editar</button>
                <button
                  type="button"
                  className="btn btn--glass btn--sm glass"
                  onClick={() => acc.run(async () => { await api.editarPlan(sedeId, p.id, { activo: !p.activo }); cargar() })}
                >
                  {p.activo ? 'Desactivar' : 'Activar'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {(creando || !!editando) && (
      <ModalEdicion titulo={editando ? `Editar plan ${orig.nombre}` : 'Nuevo plan'} onCerrar={cancelar}>
      <form className="form" onSubmit={submit}>
        <div className="field">
          <label htmlFor={`${id}-n`}>Nombre</label>
          <input id={`${id}-n`} required placeholder="Mensualidad, Convenio prepa…" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor={`${id}-t`}>Tipo</label>
            <select
              id={`${id}-t`}
              className="select"
              value={f.tipo}
              onChange={(e) => {
                const tipo = e.target.value as Plan['tipo']
                setF((prev) => ({
                  ...prev,
                  tipo,
                  duracionDias: { visita: '1', semana: '7', mes: '30', especial: prev.duracionDias }[tipo],
                  ...(tipo === 'especial' ? { requiereValidacion: true, pagoEnLinea: false } : {}),
                }))
              }}
            >
              <option value="semana">Semana</option>
              <option value="mes">Mes</option>
              <option value="especial">Especial (convenio, estudiante)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-d`}>Duración (días)</label>
            <input id={`${id}-d`} type="number" min={1} max={400} required value={f.duracionDias} onChange={(e) => setF({ ...f, duracionDias: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-p`}>Precio (MXN)</label>
            <input id={`${id}-p`} inputMode="decimal" required placeholder="450" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${id}-ds`}>Descripción (opcional)</label>
          <input id={`${id}-ds`} value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} />
        </div>
        <label className="check"><input type="checkbox" checked={f.pagoEnLinea} onChange={(e) => setF({ ...f, pagoEnLinea: e.target.checked })} /> Se puede contratar desde la app</label>
        <label className="check"><input type="checkbox" checked={f.requiereValidacion} onChange={(e) => setF({ ...f, requiereValidacion: e.target.checked })} /> Requiere revisar credencial o documento</label>
        <label className="check"><input type="checkbox" checked={f.renovableEnLinea} onChange={(e) => setF({ ...f, renovableEnLinea: e.target.checked })} /> Se puede renovar desde la app</label>
        {acc.avisos}
        <BotonesEdicion cambios={hayCambios(orig, f)} busy={acc.busy} onCancelar={cancelar} texto={editando ? 'Guardar cambios' : 'Crear plan'} />
      </form>
      </ModalEdicion>
      )}
    </div>
  )
}

/* ---------------- Recepción: cuenta y recepcionistas ---------------- */

function RecepcionTab({ sedeId }: { sedeId: string }) {
  const id = useId()
  const [cuenta, setCuenta] = useState<{ usuario: string; contrasena: string } | null>(null)
  const [lista, setLista] = useState<Recepcionista[]>([])
  const [nuevo, setNuevo] = useState({ nombre: '', pin: '' })
  const [creandoRec, setCreandoRec] = useState(false)
  const cerrarRec = () => { setNuevo({ nombre: '', pin: '' }); setCreandoRec(false) }
  const [pinNuevo, setPinNuevo] = useState<Record<number, string>>({})
  const accCuenta = useAccion()
  const acc = useAccion()

  const cargar = useCallback(() => {
    api.recepcionistas(sedeId).then(setLista).catch(() => {})
  }, [sedeId])
  useEffect(cargar, [cargar])

  return (
    <div className="grid-2">
      <div className="card glass form">
        <h2 className="h3">Cuenta de recepción</h2>
        <p>La computadora de recepción entra con esta cuenta. Cada recepcionista se identifica después con su PIN.</p>
        {cuenta && (
          <div className="secreto" role="status">
            <span className="field__hint">Usuario</span>
            <code>{cuenta.usuario}</code>
            <span className="field__hint">Contraseña (cópiala ahora; no se vuelve a mostrar)</span>
            <code>{cuenta.contrasena}</code>
            <button type="button" className="btn btn--glass btn--sm glass" onClick={() => navigator.clipboard?.writeText(`${cuenta.usuario}\n${cuenta.contrasena}`)}>Copiar</button>
          </div>
        )}
        {accCuenta.avisos}
        <button
          type="button"
          className="btn btn--red"
          disabled={accCuenta.busy}
          onClick={() =>
            accCuenta.run(async () => {
              const c = await api.cuentaRecepcion(sedeId)
              setCuenta(c)
              return c.nueva ? 'Cuenta creada.' : 'Contraseña restablecida. La anterior ya no sirve.'
            })
          }
        >
          Generar / restablecer contraseña
        </button>
      </div>

      <div className="card glass form">
        <div className="lista-head">
          <h2 className="h3">Recepcionistas</h2>
          <BotonCrear texto="Recepcionista" onClick={() => setCreandoRec(true)} />
        </div>
        {creandoRec && (
        <ModalEdicion titulo="Nuevo recepcionista" onCerrar={cerrarRec}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            acc.run(async () => {
              await api.crearRecepcionista(sedeId, nuevo.nombre, nuevo.pin)
              setNuevo({ nombre: '', pin: '' })
              setCreandoRec(false)
              cargar()
              return 'Recepcionista agregado.'
            })
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-n`}>Nombre</label>
            <input id={`${id}-n`} required value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-p`}>PIN (4 a 6 números)</label>
            <input id={`${id}-p`} required inputMode="numeric" pattern="\d{4,6}" type="password" autoComplete="new-password" value={nuevo.pin} onChange={(e) => setNuevo({ ...nuevo, pin: e.target.value })} />
          </div>
          <BotonesEdicion cambios={hayCambios({ nombre: '', pin: '' }, nuevo)} busy={acc.busy} onCancelar={cerrarRec} texto="Agregar recepcionista" />
        </form>
        </ModalEdicion>
        )}
        {acc.avisos}
        <div className="lista">
          {lista.length === 0 && <p className="field__hint">Agrega a las personas que atienden recepción.</p>}
          {lista.map((r) => (
            <div key={r.id} className={`fila ${r.activo ? '' : 'fila--off'}`}>
              <div className="fila__main">
                <strong>{r.nombre}</strong>
                <small>{!r.activo ? 'Inactivo' : r.bloqueado ? 'PIN bloqueado por intentos fallidos' : 'Activo'}</small>
              </div>
              <div className="fila__acc">
                <input
                  aria-label={`Nuevo PIN para ${r.nombre}`}
                  placeholder="Nuevo PIN"
                  inputMode="numeric"
                  type="password"
                  autoComplete="new-password"
                  style={{ width: 110, minHeight: 40, borderRadius: 12, padding: '0 10px', background: 'rgba(0,0,0,.3)', color: '#fff', border: '1px solid rgba(255,255,255,.18)' }}
                  value={pinNuevo[r.id] ?? ''}
                  onChange={(e) => setPinNuevo({ ...pinNuevo, [r.id]: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn--glass btn--sm glass"
                  disabled={!pinNuevo[r.id]}
                  onClick={() => acc.run(async () => { await api.editarRecepcionista(sedeId, r.id, { pin: pinNuevo[r.id] }); setPinNuevo({ ...pinNuevo, [r.id]: '' }); cargar(); return `PIN de ${r.nombre} cambiado.` })}
                >
                  Cambiar PIN
                </button>
                <button type="button" className="btn btn--glass btn--sm glass" onClick={() => acc.run(async () => { await api.editarRecepcionista(sedeId, r.id, { activo: !r.activo }); cargar() })}>
                  {r.activo ? 'Desactivar' : 'Activar'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Coaches ---------------- */

function CoachesTab({ sedeId }: { sedeId: string }) {
  const id = useId()
  const [lista, setLista] = useState<Coach[] | null>(null)
  const [nuevo, setNuevo] = useState({ nombre: '', email: '' })
  const [creandoCoach, setCreandoCoach] = useState(false)
  const cerrarCoach = () => { setNuevo({ nombre: '', email: '' }); setCreandoCoach(false) }
  const acc = useAccion()
  const cargar = useCallback(() => {
    api.coaches(sedeId).then(setLista).catch(() => setLista([]))
  }, [sedeId])
  useEffect(cargar, [cargar])

  return (
    <div className="form">
      {creandoCoach && (
      <ModalEdicion titulo="Agregar coach" onCerrar={cerrarCoach}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          acc.run(async () => {
            const r = await api.crearCoach(sedeId, nuevo.nombre, nuevo.email)
            setNuevo({ nombre: '', email: '' })
            setCreandoCoach(false)
            cargar()
            return r.correoEnviado
              ? `Listo. Le enviamos a ${r.email} un correo para crear su contraseña.`
              : `Coach agregado. No se pudo enviar el correo: pídele que entre a "¿La olvidaste?" en el login con ${r.email} para crear su contraseña.`
          })
        }}
      >
        <p>Recibe un correo para crear su contraseña. Si ya tiene cuenta (por ejemplo, también es socio), solo se le agrega el rol de coach. Un coach trabaja en una sola sede.</p>
        <div className="field">
          <label htmlFor={`${id}-n`}>Nombre</label>
          <input id={`${id}-n`} required autoComplete="off" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-e`}>Correo</label>
          <input id={`${id}-e`} required type="email" autoComplete="off" value={nuevo.email} onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })} />
        </div>
        {acc.avisos}
        <BotonesEdicion cambios={hayCambios({ nombre: '', email: '' }, nuevo)} busy={acc.busy} onCancelar={cerrarCoach} texto="Agregar coach" />
      </form>
      </ModalEdicion>
      )}

      <div className="card glass form">
        <div className="lista-head">
          <h2 className="h3">Coaches de la sede</h2>
          <BotonCrear texto="Agregar coach" onClick={() => setCreandoCoach(true)} />
        </div>
        <div className="lista">
          {lista === null && <p className="field__hint">Cargando…</p>}
          {lista?.length === 0 && <p className="field__hint">Todavía no hay coaches en esta sede.</p>}
          {lista?.map((c) => (
            <div key={c.id} className="fila">
              <span className="avatar">{c.fotoUrl ? <img src={c.fotoUrl} alt="" referrerPolicy="no-referrer" /> : (c.nombre ?? c.email)[0].toUpperCase()}</span>
              <div className="fila__main" style={{ flex: 1 }}>
                <strong>{c.nombre ?? c.email}</strong>
                <small>{c.email} · {c.rutinasActivas} {c.rutinasActivas === 1 ? 'rutina activa' : 'rutinas activas'}</small>
              </div>
              <button
                type="button"
                className="btn btn--glass btn--sm glass"
                disabled={acc.busy}
                onClick={() => {
                  if (!window.confirm(`¿Quitar a ${c.nombre ?? c.email} como coach? Su cuenta y las rutinas que hizo se conservan.`)) return
                  acc.run(async () => {
                    await api.quitarCoach(sedeId, c.id)
                    cargar()
                    return 'Coach quitado.'
                  })
                }}
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Bitácora ---------------- */

const ACCIONES: Record<string, string> = {
  'checador.registrar': 'Registró checador',
  'checador.editar': 'Editó checador',
  'checador.baja': 'Quitó usuario del checador',
  'checador.alta_manual': 'ALERTA: alta directa en la tablet',
  'checador.acceso_ajeno': 'ALERTA: entró alguien que no es socio',
  'checador.acceso_sin_membresia': 'ALERTA: entró sin membresía vigente',
  'checador.rostro_rechazado': 'El checador rechazó una foto',
  'rostro.registrar': 'Registró rostro de socio',
  'rostro.reponer': 'Volvió a cargar un socio al checador',
  'checador.borrado_en_equipo': 'ALERTA: borraron usuarios en la tablet',
  'checador.rostro_borrado_en_equipo': 'ALERTA: borraron caras en la tablet',
  'checador.abrir_puerta': 'Abrió la puerta desde recepción',
  'checador.abrir_puerta_sospechosa': 'SOSPECHOSO: abrió la puerta desde recepción',
  'checador.abrir_puerta_emergencia': 'EMERGENCIA: abrió la puerta desde recepción',
  'checador.abrir_puerta_pin_incorrecto': 'SOSPECHOSO: PIN equivocado al abrir la puerta',
  'turno.abrir': 'Abrió turno',
  'turno.cerrar': 'Cerró turno (corte)',
  'cobro.membresia': 'Cobró membresía',
  'socio.alta': 'Alta de socio',
  'solicitud.crear': 'Solicitud en línea',
  'asistencia.rechazada_passback': 'Entrada rechazada (anti-passback)',
  'asistencia.rechazada_sin_membresia': 'Entrada rechazada (sin membresía)',
  'venta.productos': 'Venta de productos',
  'coach.alta': 'Agregó coach',
  'coach.baja': 'Quitó coach',
  'rutina.guardar': 'Guardó rutina',
  'rutina.quitar': 'Quitó rutina',
  'maquina.crear': 'Agregó máquina',
  'maquina.editar': 'Editó máquina',
  'ejercicio.crear': 'Agregó ejercicio',
  'ejercicio.editar': 'Editó ejercicio',
  'salud.actualizar': 'Actualizó datos de salud',
  'perfil.fisico': 'Actualizó objetivo/estatura',
  'producto.crear': 'Agregó producto',
  'producto.editar': 'Editó producto',
  'producto.eliminar': 'Eliminó producto',
  'reto.crear': 'Creó reto',
  'reto.editar': 'Editó reto',
  'inventario.entrada': 'Entrada de mercancía',
  'inventario.ajuste': 'Ajuste de inventario',
  'promocion.crear': 'Creó promoción',
  'promocion.editar': 'Editó promoción',
  'plan.crear': 'Creó plan',
  'plan.editar': 'Editó plan',
  'sede.editar': 'Editó sede',
  'sede.crear': 'Creó sede',
  'dia_cerrado.crear': 'Agregó día cerrado',
  'dia_cerrado.quitar': 'Quitó día cerrado',
  'recepcionista.crear': 'Agregó recepcionista',
  'recepcionista.editar': 'Editó recepcionista',
  'recepcion.crear': 'Creó cuenta de recepción',
  'recepcion.restablecer': 'Restableció contraseña de recepción',
}

type Bitacora = 'ventas' | 'accesos' | 'aperturas' | 'incidencias' | 'otros'

const BITACORAS: { id: Bitacora; titulo: string; texto: string; alerta?: boolean }[] = [
  { id: 'ventas', titulo: 'Bitácora de ventas', texto: 'Cobros de membresía, ventas de mostrador, turnos y cortes, inventario.' },
  { id: 'accesos', titulo: 'Bitácora de accesos', texto: 'Cada vez que alguien pasa su cara: repetidas y cuántas veces entra al día.' },
  { id: 'aperturas', titulo: 'Bitácora de aperturas de recepción', texto: 'Quién abrió la puerta desde el sistema y por qué. Sospechosas en rojo, emergencias en amarillo.' },
  { id: 'incidencias', titulo: 'Bitácora de incidencias', texto: 'Lo que pasa en la tablet: altas directas, usuarios o caras borradas, entradas sin membresía, PIN equivocado.', alerta: true },
  { id: 'otros', titulo: 'Cambios en el sistema', texto: 'Planes, productos, promociones, coaches, recepcionistas y configuración de la sede.' },
]

/** Menú de bitácoras: cada una se abre en su propio modal. */
function BitacorasTab({ sedeId }: { sedeId: string }) {
  const [abierta, setAbierta] = useState<Bitacora | null>(null)
  const actual = BITACORAS.find((b) => b.id === abierta)
  return (
    <>
      <div className="bitacoras">
        {BITACORAS.map((b) => (
          <button key={b.id} type="button" className={`card glass bitacoras__item ${b.alerta ? 'bitacoras__item--alerta' : ''}`} onClick={() => setAbierta(b.id)}>
            <strong>{b.titulo}</strong>
            <small>{b.texto}</small>
          </button>
        ))}
      </div>
      {actual && (
        <ModalEdicion titulo={actual.titulo} onCerrar={() => setAbierta(null)}>
          <div className="bitacora-modal">
            {actual.id === 'accesos' ? (
              <BitacoraAccesos sedeId={sedeId} />
            ) : actual.id === 'aperturas' ? (
              <BitacoraAperturas sedeId={sedeId} />
            ) : (
              <BitacoraGeneral sedeId={sedeId} tipo={actual.id} />
            )}
          </div>
        </ModalEdicion>
      )}
    </>
  )
}

function BitacoraGeneral({ sedeId, tipo }: { sedeId: string; tipo: 'ventas' | 'incidencias' | 'otros' }) {
  const [filas, setFilas] = useState<EntradaBitacora[] | null>(null)
  const [verFilas, masFilas] = useVerMas(filas ?? [], 25)
  useEffect(() => {
    api.bitacora(sedeId, tipo).then(setFilas).catch(() => setFilas([]))
  }, [sedeId, tipo])
  if (!filas) return <p className="field__hint">Cargando…</p>
  if (filas.length === 0) return <p className="field__hint">{tipo === 'incidencias' ? 'Sin incidencias. Todo en orden.' : 'Sin movimientos todavía.'}</p>
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="tabla">
          <thead>
            <tr><th>Fecha</th><th>Acción</th><th>Detalle</th></tr>
          </thead>
          <tbody>
            {verFilas.map((b) => (
              <tr key={b.id} className={tipo === 'incidencias' || b.accion.endsWith('_sospechosa') ? 'fila--alerta' : b.accion.endsWith('_emergencia') ? 'fila--emergencia' : undefined}>
                <td>{horaMx(b.createdAt)}</td>
                <td>{ACCIONES[b.accion] ?? b.accion}</td>
                <td><small>{resumen(b)}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {masFilas}
    </>
  )
}

function resumen(b: EntradaBitacora): string {
  const d = (b.datos ?? {}) as Record<string, unknown>
  if (b.accion === 'cobro.membresia') return `${d.plan} · ${pesos(Number(d.total))} · ${d.metodo} · hasta ${d.fin}`
  if (b.accion === 'turno.cerrar') return `Esperado ${pesos(Number(d.esperado))} · contado ${pesos(Number(d.efectivoContado))} · diferencia ${pesos(Number(d.diferencia))}`
  if (b.accion === 'turno.abrir') return `Fondo inicial ${pesos(Number(d.efectivoInicial))}`
  if (b.accion === 'socio.alta') return String(d.email ?? '')
  if (b.accion.startsWith('dia_cerrado')) return `${d.fecha ?? ''} ${d.motivo ?? ''}`
  if (b.accion === 'plan.crear') return `${d.nombre} · ${pesos(Number(d.precio))}`
  if (b.accion === 'venta.productos') return `${(d.items as string[] | undefined)?.join(', ') ?? ''} · ${pesos(Number(d.total))} · ${d.metodo}`
  if (b.accion === 'checador.alta_manual') return `PIN ${d.pin}${d.nombre ? ` · ${d.nombre}` : ''} (dado de alta en la tablet, no en el sistema)`
  if (b.accion === 'checador.acceso_ajeno') return `PIN ${d.pin}`
  if (b.accion === 'checador.borrado_en_equipo' || b.accion === 'checador.rostro_borrado_en_equipo') return `PIN ${(d.pins as string[] | undefined)?.join(', ') ?? ''}`
  if (b.accion === 'checador.abrir_puerta_pin_incorrecto') return `Motivo: ${d.motivo ?? ''}${d.detalle ? ` (${d.detalle})` : ''}`
  if (b.accion === 'checador.rostro_rechazado') return `Código ${d.codigo ?? ''}`
  if (b.accion.startsWith('inventario.')) return `${d.producto} · ${Number(d.cantidad) > 0 ? '+' : ''}${d.cantidad} → ${d.stock}${d.motivo ? ` · ${d.motivo}` : ''}`
  return ''
}
