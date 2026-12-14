// API de los paneles (admin, recepción y socio). Todo pasa por `authed`: Bearer + firma.
import { authed } from '../auth/api'

export const pesos = (centavos: number) =>
  (centavos / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2 })

export const aCentavos = (pesosTexto: string) => Math.round(Number(pesosTexto.replace(/[^0-9.]/g, '')) * 100)

export const fechaLarga = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export const horaMx = (iso: string | Date) =>
  new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Mexico_City' })

/* ---------- Tipos ---------- */

export interface Sede {
  id: string
  nombre: string
  ciudad: string
  direccion: string
  lat: number
  lng: number
  mapsUrl: string | null
  diasSinServicio?: string
  antipassbackMin?: number
  activa?: boolean
}

export interface Plan {
  id: number
  sedeId: string
  nombre: string
  tipo: 'visita' | 'semana' | 'mes' | 'especial'
  duracionDias: number
  precio: number
  descripcion: string | null
  pagoEnLinea: boolean
  requiereValidacion: boolean
  renovableEnLinea: boolean
  activo: boolean
}

export interface Recepcionista {
  id: number
  nombre: string
  activo: boolean
  bloqueado?: boolean
}

export interface DiaCerrado {
  id: number
  fecha: string
  motivo: string
}

export interface EntradaBitacora {
  id: number
  accion: string
  entidad: string
  entidadId: string
  datos: unknown
  recepcionistaId: number | null
  createdAt: string
}

export interface EstadoRecepcion {
  sede: { id: string; nombre: string; antipassbackMin: number }
  turno: null | {
    id: number
    abiertoEn: string
    efectivoInicial: number
    recepcionista: string
    efectivo: number
    terminal: number
    cobros: number
  }
  recepcionistas: { id: number; nombre: string }[]
  solicitudesPendientes: number
  entradasHoy: number
}

export interface SocioBusqueda {
  id: string
  nombre: string | null
  email: string
  fotoUrl: string | null
  verificado: boolean
  vigenteHasta: string | null
}

export interface Ficha {
  id: string
  nombre: string | null
  email: string
  fotoUrl: string | null
  verificado: boolean
  fechaNacimiento: string | null
  vigente: { plan: string; inicio: string; fin: string } | null
  membresias: { id: number; plan: string; inicio: string; fin: string }[]
  asistencias: { id: number; resultado: string; origen: string; fecha: string }[]
}

export interface SolicitudRecepcion {
  id: number
  estado: 'pendiente_pago' | 'pagada' | 'completada' | 'vencida' | 'cancelada'
  metodo: 'tarjeta' | 'mostrador'
  venceEn: string
  creadaEn: string
  socio: { id: string; nombre: string | null; email: string; fotoUrl: string | null } | null
  plan: { id: number; nombre: string; precio: number; requiereValidacion: boolean } | null
}

export interface Turno {
  id: number
  abiertoEn: string
  cerradoEn: string | null
  efectivoInicial: number
  efectivoEsperado: number | null
  efectivoContado: number | null
  diferencia: number | null
  notas: string | null
  recepcionista: string
}

export interface MiMembresia {
  sedeId: string | null
  vigente: { plan: string; inicio: string; fin: string } | null
  solicitudes: { id: number; plan: string; precio: number; metodo: string; estado: string; venceEn: string }[]
}

export type Categoria = 'suplementos' | 'bebidas' | 'snacks' | 'accesorios' | 'ropa' | 'otro'

export interface Producto {
  id: number
  sedeId: string
  nombre: string
  categoria: Categoria
  icono: string
  precio: number
  stock: number
  stockMinimo: number
  /** servicio sin inventario (p. ej. Visita) */
  esServicio: boolean
  /** fijado con estrella: siempre visible arriba */
  destacado: boolean
  activo: boolean
}

export interface Movimiento {
  id: number
  tipo: 'venta' | 'entrada' | 'ajuste'
  cantidad: number
  stockResultante: number
  motivo: string | null
  createdAt: string
}

export interface Promocion {
  id: number
  nombre: string
  descripcion: string | null
  precio: number
  diasSemana: string
  desde: string | null
  hasta: string | null
  activa: boolean
  vigenteHoy: boolean
  imagenUrl: string | null
  productos: { productoId: number; cantidad: number; nombre: string; icono: string; precio: number }[]
}

export interface ItemVenta {
  tipo: 'producto' | 'promocion'
  id: number
  cantidad: number
}

export interface Logro { clave: string; titulo: string; descripcion: string; obtenido: boolean; actual: number; meta: number }
export interface RetoSocio { id: number; nombre: string; descripcion: string | null; meta: number; desde: string; hasta: string; premio: string | null; terminado: boolean; inscrito: boolean; dias: number; cumplido: boolean }
export interface Comunidad {
  logros: Logro[]
  rankings: RankingCategoria[]
  ranking: { mes: string; participantes: number; top: { lugar: number; nombre: string; dias: number; soyYo: boolean }[]; miLugar: { lugar: number; dias: number } | null; participo: boolean; nombrePublico: string }
  retos: RetoSocio[]
}
export interface RankingCategoria {
  clave: 'asistencia' | 'racha' | 'medallas' | 'retos'
  titulo: string
  /** [singular, plural] */
  unidad: [string, string]
  participantes: number
  top: { lugar: number; nombre: string; fotoUrl: string | null; valor: number; soyYo: boolean }[]
  miLugar: { lugar: number; valor: number } | null
}
export interface Publicacion {
  id: number
  tipo: 'texto' | 'logro' | 'reto'
  texto: string | null
  fotoUrl: string | null
  insignia: { clave: string; titulo: string; descripcion: string } | null
  autor: { id: string; nombre: string; fotoUrl: string | null; loSigo: boolean }
  mia: boolean
  /** de alguien que sigue (sale arriba en el muro) */
  deSeguido?: boolean
  oculta: boolean
  fecha: string
  animos: number
  meAnima: boolean
  comentarios: number
  reportada: boolean
  /** solo para la administración */
  reportes?: number
}
export interface ComentarioMuro { id: number; texto: string; fecha: string; autor: { nombre: string; fotoUrl: string | null }; mio: boolean }
export interface PaginaMuro { publicaciones: Publicacion[]; hayMas: boolean; cursor: number | null }
export interface PerfilPublico { id: string; nombre: string; fotoUrl: string | null; desde: string; soyYo: boolean; seguidores: number; siguiendo: number; publicaciones: number; loSigo: boolean; meSigue: boolean }
export interface PersonaSocial { id: string; nombre: string; fotoUrl: string | null; desde: string; soyYo: boolean; loSigo: boolean; meSigue: boolean }
export interface Notificacion {
  id: number
  tipo: 'seguidor' | 'publicacion' | 'promo'
  fecha: string
  leida: boolean
  actor: { id: string; nombre: string; fotoUrl: string | null; loSigo: boolean } | null
  publicacion: { id: number; texto: string | null; fotoUrl: string | null; insignia: string | null } | null
  promo: { id: number; nombre: string; precio: number } | null
}
export interface PublicacionInput { texto?: string | null; fotoPath?: string | null; logro?: string | null; retoId?: number | null }
export interface RetoAdmin { id: number; nombre: string; descripcion: string | null; meta: number; desde: string; hasta: string; premio: string | null; activo: boolean; inscritos: number; cumplieron: { nombre: string; dias: number }[] }
export interface RetoInput { nombre: string; descripcion: string | null; meta: number; desde: string; hasta: string; premio: string | null }
export interface Mensaje { id: number; texto: string; deCoach: boolean; autor?: string | null; fecha: string; leido?: boolean }
export interface Conversacion { socioId: string; nombre: string; fotoUrl: string | null; ultimo: string; fecha: string; deCoach: boolean; sinLeer: number }

export interface Catalogo {
  productos: { id: number; nombre: string; categoria: Categoria; icono: string; precio: number; disponible: boolean; destacado: boolean }[]
  promociones: Promocion[]
  hoy: string | null
}

type Acum = { ingresos: number; efectivo: number; terminal: number; stripe: number; membresias: number; productos: number; promociones: number; pagos: number; entradas: number; rechazos: number }

export interface Resumen {
  rango: { desde: string; hasta: string; dias: number }
  sedes: { id: string; nombre: string }[]
  totales: Acum & { ticketPromedio: number; sociosActivos: number; nuevasMembresias: number; cortes: number; diferenciaCortes: number }
  porSede: (Acum & { sedeId: string; nombre: string; sociosActivos: number; nuevasMembresias: number })[]
  porDia: (Acum & { dia: string })[]
  topProductos: { descripcion: string; tipo: string; cantidad: number; importe: number }[]
  stockBajo: { id: number; sedeId: string; sede: string; nombre: string; icono: string; stock: number; stockMinimo: number }[]
}

/* ---------- Admin ---------- */

/* ---------- Fase 3: coaches y entrenamiento ---------- */

export type GrupoMuscular =
  | 'pecho' | 'espalda' | 'hombro' | 'bicep' | 'tricep' | 'antebrazo' | 'pierna' | 'gluteo' | 'pantorrilla' | 'abdomen' | 'cardio' | 'cuerpo_completo'
export type Equipo = 'maquina' | 'mancuernas' | 'barra' | 'ligas' | 'kettlebell' | 'polea' | 'peso_corporal' | 'otro'
export type Objetivo = 'deficit' | 'volumen' | 'recomposicion' | 'condicion' | 'fuerza' | 'salud'

export interface Racha {
  semana: number
  diasSemana: string[]
  consecutiva: number
  ultimaVisita: string | null
}

export interface Coach {
  id: string
  nombre: string | null
  email: string
  fotoUrl: string | null
  rutinasActivas: number
}

export interface SocioCoach {
  id: string
  nombre: string | null
  fotoUrl: string | null
  edad: number | null
  objetivo: Objetivo | null
  racha: Racha
  tieneRutina: boolean
}

export interface Maquina {
  id: number
  nombre: string
  categoria: GrupoMuscular
  activa: boolean
}

export interface Ejercicio {
  id: number
  nombre: string
  categoria: GrupoMuscular
  equipo: Equipo
  maquinaId: number | null
  maquina: string | null
  series: number
  repeticiones: string
  indicaciones: string | null
  activo: boolean
}

export interface RutinaEjercicio {
  ejercicioId: number
  nombre: string
  categoria: string
  equipo: string
  maquina: string | null
  series: number
  repeticiones: string
  descansoSeg: number | null
  indicaciones: string | null
  indicacionesEjercicio: string | null
}

export interface Rutina {
  id: number
  nombre: string
  notas: string | null
  coach: string | null
  /** la generó el propio socio desde su app */
  propia?: boolean
  actualizada: string
  dias: { diaSemana: number; categorias: GrupoMuscular[]; notas: string | null; ejercicios: RutinaEjercicio[] }[]
}

export interface RutinaInput {
  nombre: string
  notas?: string | null
  dias: {
    diaSemana: number
    categorias: GrupoMuscular[]
    notas?: string | null
    ejercicios: { ejercicioId: number; series: number; repeticiones: string; descansoSeg?: number | null; indicaciones?: string | null }[]
  }[]
}

export type Sexo = 'mujer' | 'hombre'

export interface Nutricion {
  faltan: string[]
  calorias: number | null
  proteinaG: number | null
  grasaG: number | null
  carbohidratosG: number | null
  aguaL: number | null
  actividad: string
  enfoque: string
  comidas: { momento: string; opciones: string[] }[]
  consejos: string[]
  avisos: string[]
  alergenosEvitados: string[]
}

export interface FichaEntrenamiento {
  id: string
  nombre: string | null
  fotoUrl: string | null
  edad: number | null
  alturaCm: number | null
  objetivo: Objetivo | null
  sexo: Sexo | null
  pesoKg: number | null
  mediciones: { id: number; fecha: string; pesoKg: number; notas: string | null }[]
  /** null si quien la ve no es coach de la sede (los datos de salud son privados) */
  salud: { condiciones: string | null; alergias: string | null } | null
  racha: Racha
  rutina: Rutina | null
}

/* ---------- Checador facial ---------- */

export type EstadoRostroChecador = 'listo' | 'pendiente' | 'rechazado' | 'sin_membresia' | 'sin_rostro' | 'quitado_cuenta' | 'quitado_rostro'

export interface EstadoRostro {
  pin: string | null
  tieneRostro: boolean
  rostroEn: string | null
  vigente: boolean
  checadores: { sn: string; nombre: string; enLinea?: boolean; estado: EstadoRostroChecador; codigo?: number | null; quitadoEn?: string | null }[]
}

export interface Checador {
  sn: string
  sedeId: string
  nombre: string
  activo: boolean
  pinsProtegidos: string
  ipPermitida: string | null
  enLinea: boolean
  ultimaConexion: string | null
  ip: string | null
  firmware: string | null
  usuariosEquipo: number | null
  rostrosEquipo: number | null
  sociosSincronizados: number
  comandosPendientes: number
  erroresHoy: number
}

export interface ChecadorRecepcion {
  sn: string
  nombre: string
  enLinea: boolean
}

/** Alguien acaba de pasar por el checador (aviso en recepción). */
export interface AccesoReciente {
  id: number
  hora: string
  verificacion: number | null
  checador: string
  tipo: 'socio' | 'ajeno' | 'admin_equipo'
  pin: string
  perfil: { id: string; nombre: string; foto: string | null } | null
  membresia: { plan: string; fin: string } | null
  /** pasó la cara otra vez hace estos segundos (menos de 2 min): no cuenta como otra entrada */
  repetidoHaceSeg: number | null
  /** cuántas veces ha entrado hoy, contando esta */
  entradaDelDia: number
}

export type MotivoApertura = 'visita' | 'socio' | 'proveedor' | 'personal' | 'emergencia' | 'otro'

export interface PuertaRecepcion {
  checadores: ChecadorRecepcion[]
  pases: { id: number; perfilId: string; nombre: string; venceEn: string }[]
  esperaHasta: string | null
  /** recepción confirma cada apertura a mano con el PIN de quien tiene el turno */
  pidePin: boolean
  responsable: string | null
}

export interface AperturaPuerta {
  id: number
  hora: string
  motivo: MotivoApertura
  detalle: string | null
  resultado: 'pendiente' | 'ok' | 'error'
  sospechosa: boolean
  razones: string | null
  para: string | null
  recepcionista: string | null
  cuenta: string | null
}

export interface AccesoChecador {
  id: number
  sn: string
  pin: string
  hora: string
  verificacion: number | null
  contado: boolean
  alerta: 'ajeno' | 'sin_membresia' | null
  repetido: boolean
  entradaDelDia: number | null
  perfilId: string | null
  nombre: string | null
}

export const api = {
  /* tienda (admin/encargado; recepción solo ve y registra entradas) */
  productos: (id: string, todos = false) => authed<Producto[]>('GET', `/sedes/${id}/productos${todos ? '?todos=1' : ''}`),
  crearProducto: (id: string, data: { nombre: string; categoria: Categoria; icono: string; precio: number; stockInicial: number; stockMinimo: number; esServicio?: boolean }) =>
    authed<Producto>('POST', `/sedes/${id}/productos`, data),
  eliminarProducto: (id: string, pid: number) => authed<void>('DELETE', `/sedes/${id}/productos/${pid}`),
  editarProducto: (id: string, pid: number, data: Partial<Pick<Producto, 'nombre' | 'categoria' | 'icono' | 'precio' | 'stockMinimo' | 'activo' | 'destacado' | 'esServicio'>>) =>
    authed<Producto>('PATCH', `/sedes/${id}/productos/${pid}`, data),
  inventario: (id: string, pid: number, mov: { tipo: 'entrada'; cantidad: number; motivo?: string } | { tipo: 'ajuste'; stockContado: number; motivo: string }) =>
    authed<{ stock: number }>('POST', `/sedes/${id}/productos/${pid}/inventario`, mov),
  movimientos: (id: string, pid: number) => authed<Movimiento[]>('GET', `/sedes/${id}/productos/${pid}/movimientos`),
  promociones: (id: string) => authed<Promocion[]>('GET', `/sedes/${id}/promociones`),
  crearPromo: (id: string, data: { nombre: string; descripcion?: string; precio: number; diasSemana: number[]; desde?: string; hasta?: string; productos: { productoId: number; cantidad: number }[]; imagenPath?: string }) =>
    authed<Promocion>('POST', `/sedes/${id}/promociones`, data),
  editarPromo: (id: string, pid: number, data: Record<string, unknown>) => authed<Promocion>('PATCH', `/sedes/${id}/promociones/${pid}`, data),
  firmaImagenPromo: (id: string, tipo: string) => authed<{ path: string; token: string }>('POST', `/sedes/${id}/promociones/imagen`, { tipo }),
  vender: (s: string, items: ItemVenta[], metodo: 'efectivo' | 'terminal', perfilId?: string) =>
    authed<{ pagoId: number; total: number; pasesVisita: number }>('POST', `/recepcion/${s}/ventas`, { items, metodo, ...(perfilId ? { perfilId } : {}) }),
  catalogo: () => authed<Catalogo>('GET', '/yo/tienda'),
  resumen: (desde: string, hasta: string, sedeId?: string) =>
    authed<Resumen>('GET', `/reportes/resumen?desde=${desde}&hasta=${hasta}${sedeId ? `&sedeId=${sedeId}` : ''}`),

  sedes: () => authed<Sede[]>('GET', '/sedes'),
  crearSede: (data: Omit<Sede, 'mapsUrl' | 'diasSinServicio' | 'antipassbackMin' | 'activa'> & { mapsUrl?: string }) => authed<Sede>('POST', '/sedes', data),
  editarSede: (id: string, data: Partial<Omit<Sede, 'id' | 'diasSinServicio'>> & { diasSinServicio?: number[] }) =>
    authed<Sede>('PATCH', `/sedes/${id}`, data),
  diasCerrados: (id: string) => authed<DiaCerrado[]>('GET', `/sedes/${id}/dias-cerrados`),
  agregarDia: (id: string, fecha: string, motivo: string) => authed<DiaCerrado>('POST', `/sedes/${id}/dias-cerrados`, { fecha, motivo }),
  quitarDia: (id: string, diaId: number) => authed<void>('DELETE', `/sedes/${id}/dias-cerrados/${diaId}`),
  cuentaRecepcion: (id: string) => authed<{ usuario: string; contrasena: string; nueva: boolean }>('POST', `/sedes/${id}/cuenta-recepcion`),
  recepcionistas: (id: string) => authed<Recepcionista[]>('GET', `/sedes/${id}/recepcionistas`),
  crearRecepcionista: (id: string, nombre: string, pin: string) => authed<Recepcionista>('POST', `/sedes/${id}/recepcionistas`, { nombre, pin }),
  editarRecepcionista: (id: string, rid: number, data: { nombre?: string; pin?: string; activo?: boolean }) =>
    authed<Recepcionista>('PATCH', `/sedes/${id}/recepcionistas/${rid}`, data),
  planes: (id: string, todos = false) => authed<Plan[]>('GET', `/sedes/${id}/planes${todos ? '?todos=1' : ''}`),
  crearPlan: (id: string, data: Omit<Plan, 'id' | 'sedeId' | 'activo' | 'descripcion'> & { descripcion?: string }) =>
    authed<Plan>('POST', `/sedes/${id}/planes`, data),
  editarPlan: (id: string, pid: number, data: Partial<Omit<Plan, 'id' | 'sedeId'>>) => authed<Plan>('PATCH', `/sedes/${id}/planes/${pid}`, data),
  bitacora: (id: string, tipo?: 'ventas' | 'incidencias' | 'otros') => authed<EntradaBitacora[]>('GET', `/sedes/${id}/bitacora${tipo ? `?tipo=${tipo}` : ''}`),

  /* ---------- Recepción ---------- */
  estado: (s: string) => authed<EstadoRecepcion>('GET', `/recepcion/${s}/estado`),
  abrirTurno: (s: string, recepcionistaId: number, pin: string, efectivoInicial: number) =>
    authed<unknown>('POST', `/recepcion/${s}/turno/abrir`, { recepcionistaId, pin, efectivoInicial }),
  cerrarTurno: (s: string, pin: string, efectivoContado: number, notas?: string) =>
    authed<Turno>('POST', `/recepcion/${s}/turno/cerrar`, { pin, efectivoContado, notas }),
  turnos: (s: string) => authed<Turno[]>('GET', `/recepcion/${s}/turnos`),
  solicitudes: (s: string) => authed<SolicitudRecepcion[]>('GET', `/recepcion/${s}/solicitudes`),
  buscar: (s: string, q: string) => authed<SocioBusqueda[]>('GET', `/recepcion/${s}/socios?q=${encodeURIComponent(q)}`),
  ficha: (s: string, perfilId: string) => authed<Ficha>('GET', `/recepcion/${s}/socios/${perfilId}`),
  alta: (s: string, data: { nombre: string; email: string; fechaNacimiento?: string; alturaCm?: number; pesoKg?: number; objetivo?: Objetivo }) =>
    authed<{ id: string; nombre: string; email: string; correoEnviado: boolean }>('POST', `/recepcion/${s}/socios`, data),
  cobrar: (s: string, data: { perfilId: string; planId: number; metodo: 'efectivo' | 'terminal'; solicitudId?: number; credencialValidada?: boolean }) =>
    authed<{ pagoId: number; total: number; inicio: string; fin: string }>('POST', `/recepcion/${s}/cobros`, data),

  /* ---------- Socio ---------- */
  miMembresia: () => authed<MiMembresia>('GET', '/yo/membresia'),
  solicitar: (planId: number, metodo: 'mostrador' | 'tarjeta') => authed<{ id: number; estado: string; venceEn: string }>('POST', '/yo/solicitudes', { planId, metodo }),
  miEntrenamiento: () => authed<FichaEntrenamiento>('GET', '/yo/entrenamiento'),
  miFisico: (data: { alturaCm?: number | null; objetivo?: Objetivo | null; sexo?: Sexo | null }) => authed<{ ok: true }>('PATCH', '/yo/fisico', data),
  miSalud: (data: { condiciones: string | null; alergias: string | null }) => authed<{ condiciones: string | null; alergias: string | null }>('PUT', '/yo/salud', data),
  miNutricion: () => authed<Nutricion>('GET', '/yo/nutricion'),
  miComunidad: () => authed<Comunidad>('GET', '/yo/comunidad'),
  miMuro: (antesDe?: number) => authed<PaginaMuro>('GET', `/yo/muro${antesDe ? `?antesDe=${antesDe}` : ''}`),
  perfilSocial: (id: string) => authed<PerfilPublico>('GET', `/yo/perfiles/${id}`),
  publicacionesDe: (id: string, antesDe?: number) => authed<PaginaMuro>('GET', `/yo/perfiles/${id}/publicaciones${antesDe ? `?antesDe=${antesDe}` : ''}`),
  seguidores: (id: string) => authed<PersonaSocial[]>('GET', `/yo/perfiles/${id}/seguidores`),
  siguiendo: (id: string) => authed<PersonaSocial[]>('GET', `/yo/perfiles/${id}/siguiendo`),
  seguir: (id: string, si: boolean) => authed<PerfilPublico>('PUT', `/yo/perfiles/${id}/seguir`, { si }),
  notificaciones: () => authed<Notificacion[]>('GET', '/yo/notificaciones'),
  notificacionesPendientes: () => authed<{ n: number }>('GET', '/yo/notificaciones/pendientes'),
  marcarNotificaciones: () => authed<void>('POST', '/yo/notificaciones/leidas'),
  fotoMuro: () => authed<{ path: string; token: string }>('POST', '/yo/muro/foto'),
  publicar: (data: PublicacionInput) => authed<Publicacion>('POST', '/yo/muro', data),
  borrarPublicacion: (id: number) => authed<void>('DELETE', `/yo/muro/${id}`),
  animar: (id: number, si: boolean) => authed<{ animos: number; meAnima: boolean }>('PUT', `/yo/muro/${id}/animo`, { si }),
  comentariosMuro: (id: number) => authed<ComentarioMuro[]>('GET', `/yo/muro/${id}/comentarios`),
  comentar: (id: number, texto: string) => authed<ComentarioMuro[]>('POST', `/yo/muro/${id}/comentarios`, { texto }),
  borrarComentario: (id: number, cid: number) => authed<void>('DELETE', `/yo/muro/${id}/comentarios/${cid}`),
  reportar: (id: number, motivo: string | null) => authed<{ oculta: boolean }>('POST', `/yo/muro/${id}/reporte`, { motivo }),
  muroAdmin: (s: string, antesDe?: number) => authed<PaginaMuro>('GET', `/sedes/${s}/muro${antesDe ? `?antesDe=${antesDe}` : ''}`),
  muroReportadas: (s: string) => authed<Publicacion[]>('GET', `/sedes/${s}/muro/reportadas`),
  comentariosAdmin: (s: string, id: number) => authed<ComentarioMuro[]>('GET', `/sedes/${s}/muro/${id}/comentarios`),
  moderar: (s: string, id: number, oculta: boolean) => authed<void>('PATCH', `/sedes/${s}/muro/${id}`, { oculta }),
  borrarPublicacionAdmin: (s: string, id: number) => authed<void>('DELETE', `/sedes/${s}/muro/${id}`),
  borrarComentarioAdmin: (s: string, id: number, cid: number) => authed<void>('DELETE', `/sedes/${s}/muro/${id}/comentarios/${cid}`),
  miRanking: (participar: boolean) => authed<void>('PUT', '/yo/ranking', { participar }),
  inscribirReto: (id: number) => authed<void>('POST', `/yo/retos/${id}`),
  salirReto: (id: number) => authed<void>('DELETE', `/yo/retos/${id}`),
  misMensajes: () => authed<Mensaje[]>('GET', '/yo/mensajes'),
  misSinLeer: () => authed<{ n: number }>('GET', '/yo/mensajes/sin-leer'),
  escribirCoach: (texto: string) => authed<Mensaje>('POST', '/yo/mensajes', { texto }),
  bandejaCoach: (s: string) => authed<Conversacion[]>('GET', `/coach/${s}/mensajes`),
  conversacionCoach: (s: string, perfilId: string) => authed<Mensaje[]>('GET', `/coach/${s}/socios/${perfilId}/mensajes`),
  contestarSocio: (s: string, perfilId: string, texto: string) => authed<Mensaje>('POST', `/coach/${s}/socios/${perfilId}/mensajes`, { texto }),
  retos: (s: string) => authed<RetoAdmin[]>('GET', `/sedes/${s}/retos`),
  crearReto: (s: string, data: RetoInput) => authed<{ id: number }>('POST', `/sedes/${s}/retos`, data),
  editarReto: (s: string, id: number, data: Partial<RetoInput> & { activo?: boolean }) => authed<void>('PATCH', `/sedes/${s}/retos/${id}`, data),
  miPeso: (pesoKg: number) => authed<{ id: number; fecha: string; pesoKg: number }>('POST', '/yo/mediciones', { pesoKg }),

  /* ---------- Coaches (admin / encargado) ---------- */
  coaches: (id: string) => authed<Coach[]>('GET', `/sedes/${id}/coaches`),
  crearCoach: (id: string, nombre: string, email: string) => authed<{ id: string; nombre: string; email: string; correoEnviado: boolean }>('POST', `/sedes/${id}/coaches`, { nombre, email }),
  quitarCoach: (id: string, perfilId: string) => authed<void>('DELETE', `/sedes/${id}/coaches/${perfilId}`),

  /* ---------- Panel del coach ---------- */
  sociosCoach: (s: string, q = '') => authed<SocioCoach[]>('GET', `/coach/${s}/socios?q=${encodeURIComponent(q)}`),
  fichaCoach: (s: string, perfilId: string) => authed<FichaEntrenamiento>('GET', `/coach/${s}/socios/${perfilId}`),
  fisicoCoach: (s: string, perfilId: string, data: { alturaCm?: number | null; objetivo?: Objetivo | null }) => authed<{ ok: true }>('PATCH', `/coach/${s}/socios/${perfilId}`, data),
  saludCoach: (s: string, perfilId: string, data: { condiciones: string | null; alergias: string | null }) => authed<{ condiciones: string | null; alergias: string | null }>('PUT', `/coach/${s}/socios/${perfilId}/salud`, data),
  pesoCoach: (s: string, perfilId: string, pesoKg: number) => authed<{ id: number; fecha: string; pesoKg: number }>('POST', `/coach/${s}/socios/${perfilId}/mediciones`, { pesoKg }),
  generarRutina: (s: string, perfilId: string, dias?: number) =>
    authed<{ rutina: RutinaInput; razones: string[]; objetivo: Objetivo | null }>('POST', `/coach/${s}/socios/${perfilId}/rutina/generar`, dias ? { dias } : {}),
  guardarRutina: (s: string, perfilId: string, data: RutinaInput) => authed<Rutina>('PUT', `/coach/${s}/socios/${perfilId}/rutina`, data),
  quitarRutina: (s: string, perfilId: string) => authed<void>('DELETE', `/coach/${s}/socios/${perfilId}/rutina`),
  catalogoEntrenamiento: (s: string) => authed<{ maquinas: Maquina[]; ejercicios: Ejercicio[] }>('GET', `/coach/${s}/catalogo`),
  crearMaquina: (s: string, data: { nombre: string; categoria: GrupoMuscular }) => authed<Maquina>('POST', `/coach/${s}/maquinas`, data),
  editarMaquina: (s: string, id: number, data: Partial<Pick<Maquina, 'nombre' | 'categoria' | 'activa'>>) => authed<Maquina>('PATCH', `/coach/${s}/maquinas/${id}`, data),
  crearEjercicio: (s: string, data: Omit<Ejercicio, 'id' | 'maquina' | 'activo'>) => authed<Ejercicio>('POST', `/coach/${s}/ejercicios`, data),
  editarEjercicio: (s: string, id: number, data: Partial<Omit<Ejercicio, 'id' | 'maquina'>>) => authed<Ejercicio>('PATCH', `/coach/${s}/ejercicios/${id}`, data),
  /* checador facial */
  estadoRostro: (s: string, perfilId: string) => authed<EstadoRostro>('GET', `/recepcion/${s}/socios/${perfilId}/rostro`),
  firmaRostro: (s: string, perfilId: string) => authed<{ path: string; token: string }>('POST', `/recepcion/${s}/socios/${perfilId}/rostro/subida`),
  guardarRostro: (s: string, perfilId: string, path: string) => authed<EstadoRostro>('POST', `/recepcion/${s}/socios/${perfilId}/rostro`, { path }),
  generarMiRutina: (dias?: number) =>
    authed<{ rutina: RutinaInput; vista: Rutina; razones: string[] }>('POST', '/yo/rutina/generar', dias ? { dias } : {}),
  guardarMiRutina: (data: RutinaInput) => authed<Rutina>('PUT', '/yo/rutina', data),
  miRostro: () => authed<EstadoRostro & { puedeRegistrar: boolean }>('GET', '/yo/rostro'),
  firmaMiRostro: () => authed<{ path: string; token: string }>('POST', '/yo/rostro/subida'),
  guardarMiRostro: (path: string) => authed<EstadoRostro & { puedeRegistrar: boolean }>('POST', '/yo/rostro', { path }),
  reponerRostro: (s: string, perfilId: string) => authed<EstadoRostro>('POST', `/recepcion/${s}/socios/${perfilId}/rostro/reponer`),
  puertaRecepcion: (s: string) => authed<PuertaRecepcion>('GET', `/recepcion/${s}/checador`),
  abrirPuerta: (s: string, data: { sn?: string; motivo: MotivoApertura; detalle?: string; perfilId?: string; paseId?: number; pin?: string }) =>
    authed<{ id: number; sn: string; nombre: string; sospechosa: boolean }>('POST', `/recepcion/${s}/checador/abrir`, data),
  aperturas: (sedeId: string) => authed<AperturaPuerta[]>('GET', `/checadores/aperturas/${sedeId}`),
  estadoAbrir: (s: string, id: number) => authed<{ id: number; estado: 'pendiente' | 'enviado' | 'ok' | 'error'; codigo: number | null }>('GET', `/recepcion/${s}/checador/abrir/${id}`),
  accesosRecientes: (s: string, despues: number | null) =>
    authed<{ ultimo: number; accesos: AccesoReciente[] }>('GET', `/recepcion/${s}/checador/accesos${despues === null ? '' : `?despues=${despues}`}`),
  checadores: (sedeId: string) => authed<Checador[]>('GET', `/checadores?sedeId=${encodeURIComponent(sedeId)}`),
  registrarChecador: (data: { sn: string; sedeId: string; nombre: string; pinsProtegidos: string; ipPermitida?: string }) => authed<Checador>('POST', '/checadores', data),
  editarChecador: (sn: string, data: Partial<Pick<Checador, 'nombre' | 'activo' | 'pinsProtegidos' | 'ipPermitida'>>) => authed<Checador>('PATCH', `/checadores/${sn}`, data),
  accesos: (sedeId: string) => authed<AccesoChecador[]>('GET', `/checadores/accesos/${sedeId}`),
}
