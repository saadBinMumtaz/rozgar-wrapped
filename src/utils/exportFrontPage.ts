import { L, PAGE_W, type TimesModel } from '../components/times/layout'

const FONT_STYLESHEET_URLS = [
  'https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&display=swap',
  'https://fonts.googleapis.com/css2?family=Old+Standard+TT:wght@400;700&display=swap',
  'https://fonts.googleapis.com/css2?family=Reenie+Beanie&display=swap',
] as const

const EXPORT_WIDTH = 2480

let cachedEmbeddedFontCss: string | null = null

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function fetchAndInlineFontSheet(sheetUrl: string): Promise<string> {
  const res = await fetch(sheetUrl)
  if (!res.ok) throw new Error(`Font stylesheet fetch failed: ${sheetUrl}`)
  let css = await res.text()

  const urlRegex = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g
  const matches = Array.from(css.matchAll(urlRegex))
  const uniqueUrls = Array.from(new Set(matches.map((m) => m[1])))
  if (uniqueUrls.length === 0) {
    throw new Error(`No font URLs found in stylesheet: ${sheetUrl}`)
  }

  const replacements = await Promise.all(
    uniqueUrls.map(async (fontUrl) => {
      const fontRes = await fetch(fontUrl)
      if (!fontRes.ok) throw new Error(`Font fetch failed: ${fontUrl}`)
      const buf = await fontRes.arrayBuffer()
      const b64 = arrayBufferToBase64(buf)
      const mime = fontUrl.endsWith('.woff2')
        ? 'font/woff2'
        : fontUrl.endsWith('.woff')
          ? 'font/woff'
          : 'font/ttf'
      return [fontUrl, `data:${mime};base64,${b64}`] as const
    }),
  )

  for (const [remoteUrl, dataUri] of replacements) {
    css = css.split(remoteUrl).join(dataUri)
  }

  return css
}

async function getEmbeddedFontCss(): Promise<{
  css: string
  usedFallback: boolean
}> {
  if (cachedEmbeddedFontCss !== null) {
    return { css: cachedEmbeddedFontCss, usedFallback: false }
  }

  try {
    const sheets = await Promise.all(
      FONT_STYLESHEET_URLS.map((u) => fetchAndInlineFontSheet(u)),
    )
    const combined = sheets.join('\n')
    cachedEmbeddedFontCss = combined
    return { css: combined, usedFallback: false }
  } catch {
    return { css: '', usedFallback: true }
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildFinalAnnotationsMarkup(
  model: TimesModel,
  qrDataUrl?: string,
): string {
  const parts: string[] = []

  // Headline double underline
  parts.push(
    `<path d="M140 345Q600 362 1060 338" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>`,
  )

  // Market Report ink line (only when real/sample monthly data exists)
  if (model.monthly) {
    const mq = Math.max(1, ...model.monthly.map((d) => d[1]))
    const lineD = model.monthly
      .map(
        (pair, n) =>
          `${n ? 'L' : 'M'}${100 + n * 91} ${L.chartBase - (pair[1] / mq) * L.chartH}`,
      )
      .join('')
    parts.push(
      `<path d="${lineD}" fill="none" stroke="#0a0a0a" stroke-width="4.5" stroke-linecap="round"/>`,
    )
  }

  // Handwritten classified lines inside dashed box using exact Reenie Beanie weight 400
  const isHired = model.entry.offers > 0
  const handStyle = `font-family:'Reenie Beanie',cursive;font-weight:400;fill:#0a0a0a;`
  const line1 = isHired ? 'OFFER SECURED IN 2026' : 'WANTED: an employer'
  const line2 = isHired ? 'Persistence paid off.' : 'ready to take a chance.'
  const line3 = isHired
    ? `Onward, ${model.firstName}.`
    : `Apply to ${model.firstName}.`
  const stampText = isHired ? 'OFFER LANDED' : 'AVAILABLE FOR HIRE'

  parts.push(
    `<text x="${L.adBox.x + 36}" y="${L.adBox.y + 68}" font-size="50" font-family="'Reenie Beanie', cursive" font-weight="400" fill="#0a0a0a" style="${handStyle}">${escapeXml(line1)}</text>`,
    `<text x="${L.adBox.x + 36}" y="${L.adBox.y + 132}" font-size="50" font-family="'Reenie Beanie', cursive" font-weight="400" fill="#0a0a0a" style="${handStyle}">${escapeXml(line2)}</text>`,
    `<text x="${L.adBox.x + 80}" y="${L.adBox.y + 194}" font-size="50" font-family="'Reenie Beanie', cursive" font-weight="400" fill="#0a0a0a" style="${handStyle}">${escapeXml(line3)}</text>`,
  )

  // Red stamp offset to lower-right of classified box so handwriting stays unobstructed
  const stampX = L.adBox.x + L.adBox.w - 70
  const stampY = L.adBox.y + L.adBox.h - 24
  parts.push(
    `<g transform="translate(${stampX} ${stampY}) rotate(-11) scale(0.54)" opacity="0.88">` +
      `<g fill="none" stroke="#c4161c">` +
      `<rect x="-390" y="-82" width="780" height="164" stroke-width="14" stroke-dasharray="260 5 180 4 210 5 140 4"/>` +
      `<rect x="-368" y="-60" width="736" height="120" stroke-width="4" stroke-dasharray="190 4 240 3 170 4"/>` +
      `</g>` +
      `<text y="24" text-anchor="middle" font-size="66" font-weight="700" font-family="'Old Standard TT', Georgia, serif" fill="#c4161c" style="fill:#c4161c;font-family:'Old Standard TT',Georgia,serif;font-weight:700;">${escapeXml(stampText)}</text>` +
      `</g>`,
  )

  // Corner QR code clear of WANTED box (adBox ends at x=910)
  if (qrDataUrl) {
    const qx = 974
    const qy = L.pageBottom - 208
    parts.push(
      `<g>` +
        `<rect x="${qx - 10}" y="${qy - 10}" width="166" height="186" fill="#ffffff" stroke="#151515" stroke-width="2"/>` +
        `<image href="${qrDataUrl}" x="${qx}" y="${qy}" width="146" height="146"/>` +
        `<text x="${qx + 73}" y="${qy + 166}" text-anchor="middle" font-size="13" font-weight="700" fill="#151515" style="fill:#151515;">SCAN EDITION</text>` +
        `</g>`,
    )
  }

  return parts.join('')
}

function generateQrDataUrl(text: string): string {
  type QRCtor = new (
    el: HTMLElement,
    opts: { text: string; width: number; height: number },
  ) => unknown
  const QRCode = (window as unknown as { QRCode?: QRCtor }).QRCode
  if (!QRCode) return ''
  try {
    const host = document.createElement('div')
    host.style.position = 'fixed'
    host.style.left = '-10000px'
    document.body.appendChild(host)
    new QRCode(host, { text, width: 160, height: 160 })
    const canvas = host.querySelector('canvas')
    const img = host.querySelector('img')
    const dataUrl = canvas
      ? canvas.toDataURL('image/png')
      : img?.src || ''
    document.body.removeChild(host)
    return dataUrl
  } catch {
    return ''
  }
}

export async function exportFrontPagePng(
  svgElement: SVGSVGElement | null,
  model: TimesModel,
  qrTargetUrl?: string,
): Promise<{ usedFallbackFonts: boolean }> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => undefined)
  }

  const pageGroup = svgElement?.querySelector('#times-page')
  if (!pageGroup) {
    throw new Error('Front page is not ready to export.')
  }

  const { css: embeddedCss, usedFallback } = await getEmbeddedFontCss()
  const serializedPage = new XMLSerializer().serializeToString(pageGroup)
  const qrDataUrl = qrTargetUrl ? generateQrDataUrl(qrTargetUrl) : ''
  const annotations = buildFinalAnnotationsMarkup(model, qrDataUrl)

  const targetW = EXPORT_WIDTH
  const targetH = Math.round((EXPORT_WIDTH * model.pageHeight) / PAGE_W)

  // Set default font-family & fill on root <svg> (inherited, NEVER overriding child presentation attributes)
  const standaloneSvg =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${targetW}" height="${targetH}" viewBox="0 ${model.pageTop} ${PAGE_W} ${model.pageHeight}" ` +
    `font-family="'Old Standard TT', Georgia, serif" fill="#151515">` +
    `<style>${embeddedCss}</style>` +
    serializedPage +
    `<g>${annotations}</g>` +
    `</svg>`

  const blob = new Blob([standaloneSvg], {
    type: 'image/svg+xml;charset=utf-8',
  })
  const blobUrl = URL.createObjectURL(blob)

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not rasterize front page.'))
      el.src = blobUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas is unavailable.')
    }
    ctx.fillStyle = '#e6e4df'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const pngDataUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.download = `rozgar-times-${model.slug}.png`
    link.href = pngDataUrl
    link.click()

    return { usedFallbackFonts: usedFallback }
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}
