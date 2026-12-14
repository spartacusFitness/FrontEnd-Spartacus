// Revisión de la foto de rostro ANTES de mandarla al checador. Todo ocurre en el navegador: la
// foto no sale de la computadora para validarse. El detector (MediaPipe, ~15 MB) se descarga solo
// la primera vez que se abre la cámara o el modal, y después queda en la caché del navegador.
import type { FaceDetector } from '@mediapipe/tasks-vision'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'

/** Foto final que recibe el checador: vertical 3:4. */
export const FOTO_W = 480
export const FOTO_H = 640
/** Lo que mide la cara respecto al ancho de la foto final (el checador la quiere grande y centrada). */
const CARA_EN_FOTO = 0.5
/** Ancho mínimo de la cara en la foto original, en pixeles: menos que esto ya no tiene detalle. */
const CARA_MIN_PX = 110
export const ARCHIVO_MAX_MB = 15

export interface Revision {
  clave: 'archivo' | 'rostro' | 'tamano' | 'frente' | 'luz' | 'nitidez'
  texto: string
  ok: boolean
}

export interface Analisis {
  revisiones: Revision[]
  /** Foto recortada lista para enviar (aunque no pase, para mostrarla) */
  foto: Blob | null
  valida: boolean
}

let detector: Promise<FaceDetector> | null = null

/** Carga (una sola vez) el detector de rostros. */
export function cargarDetector() {
  detector ??= (async () => {
    const { FaceDetector } = await import('@mediapipe/tasks-vision')
    return FaceDetector.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: '/modelos/blaze_face_short_range.tflite', delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.5,
      },
    )
  })()
  detector.catch(() => (detector = null))
  return detector
}

/** Revisa formato y tamaño del archivo antes de abrirlo. */
export function revisarArchivo(f: File): string | null {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) {
    return /heic|heif/i.test(f.type + f.name)
      ? 'Las fotos HEIC del iPhone no se pueden leer aquí. Mándala como JPG (o toma captura de pantalla) e inténtalo de nuevo.'
      : 'El archivo debe ser una foto JPG, PNG o WEBP.'
  }
  if (f.size > ARCHIVO_MAX_MB * 1024 * 1024) return `La foto pesa más de ${ARCHIVO_MAX_MB} MB. Usa una más ligera.`
  return null
}

const lienzo = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** Luminancia (0–255) de cada pixel de una región. */
function grises(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const { data } = ctx.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const g = new Float32Array(data.length / 4)
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!
  return g
}

const promedio = (xs: Float32Array) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)

/** Varianza del laplaciano: mientras más baja, más borrosa. */
function nitidez(g: Float32Array, w: number, h: number) {
  const vals: number[] = []
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      vals.push(4 * g[i]! - g[i - 1]! - g[i + 1]! - g[i - w]! - g[i + w]!)
    }
  }
  const m = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)
  return vals.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, vals.length)
}

/**
 * Analiza una imagen (foto subida o cuadro de la cámara): un solo rostro, de frente, con tamaño,
 * luz y nitidez suficientes. Devuelve la foto recortada alrededor de la cara (480×640, JPEG).
 */
export async function analizar(fuente: CanvasImageSource, ancho: number, alto: number): Promise<Analisis> {
  const det = await cargarDetector()

  // 1) Detectar sobre una copia de hasta 1280 px (más rápido y suficiente).
  const k = Math.min(1, 1280 / Math.max(ancho, alto))
  const base = lienzo(ancho * k, alto * k)
  base.getContext('2d')!.drawImage(fuente, 0, 0, base.width, base.height)
  const caras = det.detect(base).detections.filter((d) => (d.categories[0]?.score ?? 0) >= 0.6 && d.boundingBox)

  const revisiones: Revision[] = []
  if (caras.length !== 1) {
    revisiones.push({
      clave: 'rostro',
      ok: false,
      texto: caras.length === 0 ? 'No encontramos un rostro. La cara debe verse completa, de frente y sin taparse.' : `Hay ${caras.length} personas en la foto. Debe salir solo el socio.`,
    })
    return { revisiones, foto: null, valida: false }
  }
  revisiones.push({ clave: 'rostro', ok: true, texto: 'Se ve un solo rostro' })

  const cara = caras[0]!
  const bb = cara.boundingBox!

  // 2) Tamaño de la cara en la foto ORIGINAL.
  const anchoCaraOriginal = bb.width / k
  const tamanoOk = anchoCaraOriginal >= CARA_MIN_PX
  revisiones.push({
    clave: 'tamano',
    ok: tamanoOk,
    texto: tamanoOk ? 'La cara tiene buen tamaño' : 'La cara sale muy pequeña: acércate a la cámara o usa una foto de más calidad.',
  })

  // 3) De frente: ojos a la misma altura y nariz al centro entre los ojos.
  const [ojoA, ojoB, nariz] = cara.keypoints
  let frenteOk = true
  if (ojoA && ojoB && nariz) {
    const dx = (ojoB.x - ojoA.x) * base.width
    const dy = (ojoB.y - ojoA.y) * base.height
    const inclinacion = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI)
    const roll = Math.min(inclinacion, 180 - inclinacion)
    const distOjos = Math.hypot(dx, dy)
    const giro = Math.abs((nariz.x - (ojoA.x + ojoB.x) / 2) * base.width) / Math.max(1, distOjos)
    frenteOk = roll <= 15 && giro <= 0.3
  }
  revisiones.push({
    clave: 'frente',
    ok: frenteOk,
    texto: frenteOk ? 'Mira de frente' : 'La cabeza está girada o inclinada: debe mirar de frente a la cámara, derecho.',
  })

  // 4) Recorte 3:4 centrado en la cara (la cara ocupa ~50% del ancho), sin salirse de la imagen.
  let cw = bb.width / CARA_EN_FOTO
  let ch = (cw * FOTO_H) / FOTO_W
  if (cw > base.width) { cw = base.width; ch = (cw * FOTO_H) / FOTO_W }
  if (ch > base.height) { ch = base.height; cw = (ch * FOTO_W) / FOTO_H }
  const cx = bb.originX + bb.width / 2
  const cy = bb.originY + bb.height * 0.45 // la cara un poco arriba del centro, como foto de credencial
  const x0 = Math.min(Math.max(0, cx - cw / 2), base.width - cw)
  const y0 = Math.min(Math.max(0, cy - ch / 2), base.height - ch)

  // Se recorta de la imagen ORIGINAL (no de la copia reducida) para no perder calidad.
  const out = lienzo(FOTO_W, FOTO_H)
  const octx = out.getContext('2d', { willReadFrequently: true })!
  octx.drawImage(fuente, x0 / k, y0 / k, cw / k, ch / k, 0, 0, FOTO_W, FOTO_H)

  // Región de la cara dentro de la foto final.
  const e = FOTO_W / cw
  const fx = (bb.originX - x0) * e
  const fy = (bb.originY - y0) * e
  const fw = bb.width * e
  const fh = bb.height * e

  // 5) Luz: cara ni oscura ni quemada, y sin contraluz fuerte.
  const gCara = grises(octx, fx, fy, fw, fh)
  const luzCara = promedio(gCara)
  const luzFondo = promedio(grises(octx, 0, 0, FOTO_W, Math.max(1, fy)))
  const luzTexto =
    luzCara < 65 ? 'La cara está muy oscura: busca más luz de frente (no detrás de la persona).'
      : luzCara > 215 ? 'La cara está demasiado iluminada (flash o sol directo): baja la luz.'
        : luzFondo - luzCara > 70 ? 'Hay contraluz: la luz está detrás de la persona. Ponla de frente a la luz.'
          : null
  revisiones.push({ clave: 'luz', ok: !luzTexto, texto: luzTexto ?? 'Buena luz en la cara' })

  // 6) Nitidez de la cara (reducida a 128 px para que el criterio no dependa de la resolución).
  const nw = 128
  const nh = Math.max(8, Math.round((fh / fw) * nw))
  const nc = lienzo(nw, nh)
  const nctx = nc.getContext('2d', { willReadFrequently: true })!
  nctx.drawImage(out, fx, fy, fw, fh, 0, 0, nw, nh)
  const nitida = nitidez(grises(nctx, 0, 0, nw, nh), nw, nh) >= 25
  revisiones.push({ clave: 'nitidez', ok: nitida, texto: nitida ? 'La foto está nítida' : 'La foto está borrosa o movida: tómala de nuevo sin moverse.' })

  const foto = await new Promise<Blob | null>((ok) => out.toBlob(ok, 'image/jpeg', 0.9))
  return { revisiones, foto, valida: !!foto && revisiones.every((r) => r.ok) }
}

/** Abre un archivo de imagen y lo analiza. */
export async function analizarArchivo(f: File): Promise<Analisis> {
  const problema = revisarArchivo(f)
  if (problema) return { revisiones: [{ clave: 'archivo', ok: false, texto: problema }], foto: null, valida: false }
  let img: ImageBitmap
  try {
    img = await createImageBitmap(f, { imageOrientation: 'from-image' })
  } catch {
    return { revisiones: [{ clave: 'archivo', ok: false, texto: 'No pudimos abrir esa imagen. Prueba con otra foto JPG o PNG.' }], foto: null, valida: false }
  }
  try {
    const minimo = Math.min(img.width, img.height)
    if (minimo < 320) return { revisiones: [{ clave: 'archivo', ok: false, texto: `La foto es muy chica (${img.width}×${img.height}). Usa una de al menos 480 px.` }], foto: null, valida: false }
    return await analizar(img, img.width, img.height)
  } finally {
    img.close()
  }
}
