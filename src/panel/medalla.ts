/**
 * Imagen para compartir una medalla (logro o reto) en redes sociales. Se dibuja en el navegador
 * (canvas, 1080×1350: sirve para publicación y para historia) y se comparte con el menú nativo del
 * teléfono (Instagram, WhatsApp, Facebook…). Donde no hay menú nativo se descarga la imagen.
 */

const TROFEO = 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4'
const BANDERA = 'M5 21V4M5 4h11l-2 4 2 4H5'

export interface DatosMedalla {
  titulo: string
  descripcion: string
  nombre: string
  sede: string
  /** reto cumplido (bandera) o logro (trofeo) */
  tipo: 'logro' | 'reto'
}

const cargarImagen = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = src
  })

/** Corta el texto en renglones que quepan en `ancho`. */
function renglones(ctx: CanvasRenderingContext2D, texto: string, ancho: number, max: number) {
  const palabras = texto.split(/\s+/)
  const out: string[] = []
  let linea = ''
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p
    if (ctx.measureText(prueba).width > ancho && linea) {
      out.push(linea)
      linea = p
    } else linea = prueba
  }
  if (linea) out.push(linea)
  if (out.length > max) {
    out.length = max
    out[max - 1] = out[max - 1].replace(/\s*\S*$/, '…')
  }
  return out
}

export async function dibujarMedalla(d: DatosMedalla): Promise<Blob> {
  const W = 1080
  const H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  await document.fonts?.ready

  // Fondo: negro con resplandor rojo.
  ctx.fillStyle = '#0a0a0b'
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 700)
  glow.addColorStop(0, 'rgba(225, 6, 0, 0.55)')
  glow.addColorStop(1, 'rgba(225, 6, 0, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  const logo = await cargarImagen('/images/logos/logo-blanco.png')
  if (logo) {
    const lw = 360
    const lh = (logo.height / logo.width) * lw
    ctx.drawImage(logo, (W - lw) / 2, 90, lw, lh)
  }

  // Medalla: listón + disco dorado con el ícono.
  const cx = W / 2
  const cy = 560
  ctx.fillStyle = '#e10600'
  ctx.beginPath()
  ctx.moveTo(cx - 150, 300)
  ctx.lineTo(cx - 40, 300)
  ctx.lineTo(cx + 30, 470)
  ctx.lineTo(cx - 80, 470)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#a80400'
  ctx.beginPath()
  ctx.moveTo(cx + 150, 300)
  ctx.lineTo(cx + 40, 300)
  ctx.lineTo(cx - 30, 470)
  ctx.lineTo(cx + 80, 470)
  ctx.closePath()
  ctx.fill()
  const oro = ctx.createLinearGradient(cx - 200, cy - 200, cx + 200, cy + 200)
  oro.addColorStop(0, '#f6dc7b')
  oro.addColorStop(0.5, '#c9a227')
  oro.addColorStop(1, '#8a6d12')
  ctx.fillStyle = oro
  ctx.beginPath()
  ctx.arc(cx, cy, 190, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.arc(cx, cy, 160, 0, Math.PI * 2)
  ctx.stroke()
  ctx.save()
  const escala = 9
  ctx.translate(cx - 12 * escala, cy - 12.5 * escala)
  ctx.scale(escala, escala)
  ctx.strokeStyle = '#0a0a0b'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(d.tipo === 'reto' ? BANDERA : TROFEO))
  ctx.restore()

  // Textos.
  ctx.textAlign = 'center'
  ctx.fillStyle = '#c9cacd'
  ctx.font = '800 34px Chivo, system-ui, sans-serif'
  ctx.fillText(d.tipo === 'reto' ? 'RETO CUMPLIDO' : 'MEDALLA DESBLOQUEADA', cx, 840)
  ctx.fillStyle = '#f4f4f2'
  ctx.font = '900 92px Chivo, system-ui, sans-serif'
  let y = 945
  for (const l of renglones(ctx, d.titulo.toUpperCase(), W - 160, 2)) {
    ctx.fillText(l, cx, y)
    y += 96
  }
  ctx.fillStyle = '#c9cacd'
  ctx.font = '400 40px Chivo, system-ui, sans-serif'
  for (const l of renglones(ctx, d.descripcion, W - 200, 2)) {
    ctx.fillText(l, cx, y + 10)
    y += 52
  }

  // Pie: quién y dónde.
  ctx.fillStyle = '#e10600'
  ctx.fillRect(0, H - 150, W, 150)
  ctx.fillStyle = '#f4f4f2'
  ctx.font = '900 46px Chivo, system-ui, sans-serif'
  ctx.fillText(d.nombre, cx, H - 85)
  ctx.font = '400 32px Chivo, system-ui, sans-serif'
  ctx.fillText(`Spartacus Fitness Center · ${d.sede}`, cx, H - 38)

  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo crear la imagen.'))), 'image/png'))
}

/**
 * Abre el menú de compartir del teléfono con la imagen. Devuelve false si el navegador no puede
 * compartir archivos (entonces la interfaz ofrece descargarla y los enlaces de cada red).
 */
export async function compartirImagen(blob: Blob, nombreArchivo: string, texto: string): Promise<boolean> {
  const archivo = new File([blob], nombreArchivo, { type: blob.type })
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: texto })
    } catch (e) {
      // Cancelar el menú no es error.
      if ((e as DOMException)?.name !== 'AbortError') throw e
    }
    return true
  }
  return false
}

export function descargar(blob: Blob, nombreArchivo: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/** Reduce una foto a JPEG de máximo 1280 px por lado (para el muro). */
export async function comprimirFoto(f: File): Promise<Blob> {
  const url = URL.createObjectURL(f)
  try {
    const img = await cargarImagen(url)
    if (!img) throw new Error('No pudimos leer esa imagen. Prueba con otra (JPG, PNG o WEBP).')
    const k = Math.min(1, 1280 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo preparar la foto.'))), 'image/jpeg', 0.85))
  } finally {
    URL.revokeObjectURL(url)
  }
}
